// SPDX-License-Identifier: MIT
// Another device's version arrives while this one is saving. rs.js then
// announces it with a `remote` change, just before its cache holds it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Movies} from '../src/index.js';

const name='https://schema.org/name', watched='https://schema.org/WatchAction';
const later=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));

function device() {
  const data=new Map(),listeners=new Set(),hooks={};
  const client={
    declareType(){},
    on(event,listener){listeners.add(listener);},
    removeEventListener(event,listener){listeners.delete(listener);},
    async getObject(path){const value=structuredClone(data.get(path));await hooks.read?.(path);return value;},
    async storeObject(type,path,value){await hooks.store?.(path);data.set(path,structuredClone(value));},
    async remove(path){await hooks.store?.(path);data.delete(path);},
    async getListing(prefix=''){return Object.fromEntries([...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>[key.slice(prefix.length),{}]));}
  };
  const arrive=async(path,newValue,delay=0)=>{
    const oldValue=structuredClone(data.get(path));
    for(const listener of listeners)listener({origin:'remote',path:'/movies/'+path,relativePath:path,oldValue,newValue:structuredClone(newValue)});
    if(delay)await later(delay);
    if(newValue)data.set(path,structuredClone(newValue));else data.delete(path);
  };
  return {data,hooks,listeners,arrive,api:Movies.builder(client).exports};
}

async function withJaws() {
  const here=device();
  await here.api.initialize();
  const url=here.api.root+'movies/jaws';
  await here.api.fetch(url,{method:'PUT',headers:{'Content-Type':'text/turtle'},body:`<#it> a <https://schema.org/Movie>; <${name}> "Jaws".`});
  const [path,record]=[...here.data].find(([,value])=>value.url===url);
  const renamed={...record,resource:{...record.resource,etag:'"elsewhere"',triples:record.resource.triples.map(line=>line.replace('"Jaws"','"Jaws restored"'))}};
  const watch=()=>here.api.fetch(url,{method:'PATCH',headers:{'Content-Type':'application/sparql-update'},body:`INSERT DATA { <#w> a <${watched}> . }`});
  /** Lets the other device's version arrive once: while the record is written, or
   * during the last read before that. An earlier version is simply the current one. */
  const during=(hook,value,delay)=>{let left=hook==='read'?2:1;here.hooks[hook]=async at=>{if(at!==path||--left)return;delete here.hooks[hook];await here.arrive(path,value,delay);};};
  const text=async()=>{const response=await here.api.fetch(url);return response.ok?response.text():response.status;};
  return {...here,url,path,record,renamed,watch,during,text};
}

for(const hook of ['read','store'])test(`a change is added to a version that arrives ${hook==='read'?'just before':'during'} the write`,async()=>{
  const {during,renamed,watch,text}=await withJaws();
  during(hook,renamed);
  assert.equal((await watch()).status,205);
  assert.match(await text(),/"Jaws restored"/);
  assert.match(await text(),/WatchAction/);
});

for(const hook of ['read','store'])test(`a document deleted elsewhere during the ${hook} stays deleted`,async()=>{
  const {during,watch,text}=await withJaws();
  during(hook,undefined);
  assert.equal((await watch()).status,412);
  assert.equal(await text(),404);
});

for(const method of ['PUT','DELETE'])for(const hook of ['read','store'])test(`a ${method} does not replace a version that arrives ${hook==='read'?'just before':'during'} the write`,async()=>{
  const {api,url,during,renamed,text}=await withJaws();
  during(hook,renamed);
  const response=await api.fetch(url,{method,headers:{'Content-Type':'text/turtle'},...(method==='PUT'?{body:`<#it> <${name}> "Mine".`}:{})});
  assert.equal(response.status,412);
  assert.match(await text(),/"Jaws restored"/);
});

test('a document that is created on both devices keeps the version of the other one',async()=>{
  const {api,hooks,arrive,data}=await withJaws();
  const url=api.root+'movies/alien';
  hooks.store=async path=>{
    if([...data.values()].some(value=>value.url===url)||[...data].some(([key])=>key===path))return;
    delete hooks.store;
    await arrive(path,{url,resource:{kind:'rdf',etag:'"elsewhere"',triples:[`<${url}#it> <${name}> "Theirs" .`]}});
  };
  assert.equal((await api.fetch(url,{method:'PUT',headers:{'Content-Type':'text/turtle'},body:`<#it> <${name}> "Mine".`})).status,412);
  assert.match(await (await api.fetch(url)).text(),/Theirs/);
});

test('a version that is announced but not yet readable is waited for',async()=>{
  const {arrive,path,renamed,watch,text}=await withJaws();
  const arriving=arrive(path,renamed,60);
  assert.match(await text(),/"Jaws restored"/);
  assert.equal((await watch()).status,205);
  await arriving;
  assert.match(await text(),/WatchAction/);
});

test('late news of a conflict does not undo a newer change of this device',async()=>{
  const {hooks,listeners,path,record,renamed,arrive,watch,text}=await withJaws();
  await arrive(path,renamed);
  await watch();
  hooks.store=async()=>{delete hooks.store;for(const listener of listeners)listener({origin:'conflict',relativePath:path,oldValue:record,newValue:renamed});};
  assert.equal((await watch()).status,205);
  assert.match(await text(),/WatchAction/);
});

test('changes of this device after a version from the other one are kept',async()=>{
  const {arrive,path,renamed,watch,text,api,url}=await withJaws();
  await arrive(path,renamed);
  assert.equal((await watch()).status,205);
  assert.equal((await api.fetch(url,{method:'PATCH',headers:{'Content-Type':'application/sparql-update'},body:`DELETE DATA { <#it> <${name}> "Jaws restored" . }; INSERT DATA { <#it> <${name}> "Jaws 2" . }`})).status,205);
  assert.match(await text(),/"Jaws 2"/);
  assert.match(await text(),/WatchAction/);
});
