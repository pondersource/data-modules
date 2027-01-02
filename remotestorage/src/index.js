// SPDX-License-Identifier: MIT
import {Parser} from 'n3';
import {nativeSolidView} from './native-solid.js';
import { publicResources } from './public-resources.js';
import LegacyFlashcards from './flashcards-legacy.js';
import {flashcardsDomain} from './flashcards.js';
import { importSolid } from './solid-import.js';
import { createResourceStore } from './resource-store.js';
import { createLocalPod } from './resource-pod.ts';
import { parseRecipes } from './recipes.js';
import { parseMovies } from './movies.ts';
import {calendarModule,calendarRDF,nativeCalendar} from './calendar.js';
import * as N3 from 'n3';
import {createNativeRecipes} from '../../recipes/native.js';
import {createNativeMovies} from '../../movies/native.js';
import {createNativeFlashcards} from '../../flashcards/native/src/index.js';
export { parseRecipes,parseMovies };
/** Canonical JSON events plus lossless explicit RDF, Atomic and iCalendar codecs. */
export const Calendar = {name:'calendar',builder(client){
  const api=calendarModule(client);
  const permission=mode=>client.storage?.access?client.storage.access.checkPermission('calendar',mode):true;
  api.nativeSolid=context=>nativeSolidView(context,api,calendarRDF,permission);
  // Events in the backend's own format, so that other apps there can use them too.
  api.native=(connection,options)=>nativeCalendar(connection,{...options,permission});
  return {exports:api};
}};
const FOR_CLASS='http://www.w3.org/ns/solid/terms#forClass';
/** Whether a stored type index registers anything. An app may keep more than the module knows, such as TV shows next to movies. */
function registers(resource) {
  return new Parser().parse((resource?.triples||[]).join('\n')).some(({predicate})=>predicate.value===FOR_CLASS);
}
/** The module owns the storage API; apps receive only its domain and RDF interfaces. */
export function dataModule(name, classes, helpers={}, domain=()=>({})) {
  return {name,builder(privateClient,publicClient) {
    const store=createResourceStore(privateClient,name);
    const root='https://'+name+'.storage.pondersource.invalid/';
    const fetch=createLocalPod({root,store,newEtag:()=> '"'+crypto.randomUUID()+'"'});
    privateClient.declareType('migration',{type:'object',properties:{complete:{type:'boolean'}},required:['complete']});
    const api={...helpers,
      nativeSolid:context=>nativeSolidView({...context,adapter:api},helpers,domain,mode=>privateClient.storage?.access ? privateClient.storage.access.checkPermission(name,mode) : true),...publicResources({privateClient,publicClient,store,root}),
      async migrateSolid(fetcher,webId,excludePrefix) {
        if ((await privateClient.getObject('_rs/migration'))?.complete) return;
        await importSolid({fetcher,webId,classes,root,store,fetch,excludePrefix});
        await privateClient.storeObject('migration','_rs/migration',{complete:true});
      },
      importSolid:(fetcher,webId)=>importSolid({fetcher,webId,classes,root,store,fetch}),
      /** Whether the module's own records include a registered collection. */
      async hasCollection() {
        const url=root+'settings/privateTypeIndex';
        // Local records first, so an unsent one counts; then the server's own answer, which rs.js retries until there is one.
        for(const maxAge of [false,0])if(registers(await store.peek(url,maxAge)))return true;
        return false;
      },
      root,webId:root+'profile/card#me',classes,fetch,
      // Solid Memo's existing RDF adapters can use the exact resource-store contract.
      resources:store,
      onChange(callback) {
        if (!privateClient.on) throw Error('This client does not provide change events');
        privateClient.on('change',callback);
        return ()=>privateClient.removeEventListener('change',callback);
      },
      async initialize() {
        const profile=root+'profile/card';
        if (await store.get(profile)) return;
        await fetch(root+'settings/privateTypeIndex',{method:'PUT',headers:{'Content-Type':'text/turtle'},body:'<> a <http://www.w3.org/ns/solid/terms#TypeIndex>, <http://www.w3.org/ns/solid/terms#UnlistedDocument>.'});
        await fetch(root+'settings/preferences',{method:'PUT',headers:{'Content-Type':'text/turtle'},body:`<${root}profile/card#me> <http://www.w3.org/ns/solid/terms#privateTypeIndex> <${root}settings/privateTypeIndex>.`});
        await fetch(profile,{method:'PUT',headers:{'Content-Type':'text/turtle','If-None-Match':'*'},body:
          `<#me> a <http://xmlns.com/foaf/0.1/Person>; <http://xmlns.com/foaf/0.1/name> "My storage"; <http://www.w3.org/ns/pim/space#storage> <${root}>; <http://www.w3.org/ns/pim/space#preferencesFile> <${root}settings/preferences>; <http://www.w3.org/ns/solid/terms#privateTypeIndex> <${root}settings/privateTypeIndex>.`});
      }
    };
    return {exports:Object.assign(api,domain(api))};
  }};
}
const RecipesRdf = dataModule('recipes',['https://schema.org/Recipe'],{parseRecipes});
/** Adds records in the backend's own format, so that other apps there can use them too. */
export const withNative=({name,builder},open)=>({name,builder(client,publicClient){
  const {exports}=builder(client,publicClient);
  const permission=mode=>client.storage?.access?client.storage.access.checkPermission(name,mode):true;
  exports.native=connection=>open(connection,{permission});
  const {nativeSolid}=exports;
  // An app that opened the original documents of a Pod gets this view instead of the module.
  exports.nativeSolid=context=>Object.assign(nativeSolid(context),{native:exports.native});
  return {exports};
}});
export const Recipes = withNative(RecipesRdf,createNativeRecipes(N3));
export const Movies = withNative(dataModule('movies',['https://schema.org/Movie','https://schema.org/WatchAction'],{parseMovies}),createNativeMovies(N3));
const FlashcardsRdf = withNative(dataModule('flashcards',['https://solid-memo.com/ns/vocab/v1.ttl#Instance'],{},flashcardsDomain),createNativeFlashcards(N3));
export const Flashcards = {name:'flashcards',builder(client,publicClient){
  const legacy=LegacyFlashcards.builder(client).exports;
  const api=FlashcardsRdf.builder(client,publicClient).exports;
  for(const [key,value] of Object.entries(legacy))if(!(key in api))api[key]=value;
  api.listGroups=async()=>{const groups=await client.getListing();return Object.fromEntries(Object.entries(groups||{}).filter(([key])=>key.endsWith('/')&&key!=='_rs/'));};
  return {exports:api};
}};

import {createPlaces} from '../../places/src/module.js';
export const Places=createPlaces(N3);
export {connectApp} from './connection.js';
export {nativeSession} from '../../native/src/index.js';
