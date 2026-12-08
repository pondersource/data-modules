// SPDX-License-Identifier: MIT
import {dataModule} from './data-module.js';
import LegacyFlashcards from './flashcards-legacy.js';
import {flashcardsDomain} from './flashcards.js';
const FlashcardsRdf = /* @__PURE__ */ dataModule('flashcards',['https://solid-memo.com/ns/vocab/v1.ttl#Instance'],{},flashcardsDomain);
export const Flashcards = {name:'flashcards',builder(client,publicClient){
  const legacy=LegacyFlashcards.builder(client).exports;
  const api=FlashcardsRdf.builder(client,publicClient).exports;
  for(const [key,value] of Object.entries(legacy))if(!(key in api))api[key]=value;
  api.listGroups=async()=>{const groups=await client.getListing();return Object.fromEntries(Object.entries(groups||{}).filter(([key])=>key.endsWith('/')&&key!=='_rs/'));};
  return {exports:api};
}};

