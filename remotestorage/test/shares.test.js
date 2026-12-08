import test from 'node:test';
import assert from 'node:assert/strict';
import { Shares } from '../src/shares.js';
function fixture(){
  const files=new Map([['261208-1200-old.txt','old'],['thumbnails/','directory']]);
  const events=[];
  const client={
    async getListing(){return Object.fromEntries(files);},
    async storeFile(type,path,data){events.push(['put',path]);files.set(path,data);},
    async getItemURL(path){events.push(['url',path]);return 'https://storage.example/public/shares/'+path;},
    async remove(path){events.push(['remove',path]);return {statusCode:files.delete(path)?204:404};}
  };
  return {api:Shares.builder(null,client).exports,files,events,client};
}
test('legacy history, asynchronous public URL, deletion',async()=>{
  const {api,files,events}=fixture();
  assert.deepEqual(await api.list(),{'261208-1200-old.txt':'old'});
  const url=await api.storeFile('text/plain','new.txt','bytes');
  const path=url.split('/').pop();
  assert.match(path,/^\d{6}-\d{4}-new\.txt$/);
  assert.equal(files.get(path),'bytes');
  assert.deepEqual(events.slice(0,2),[['put',path],['url',path]]);
  await api.remove(path);
  assert.equal(files.has(path),false);
  assert.equal(files.has('261208-1200-old.txt'),true);
});
test('failed link resolution cleans up the public copy',async()=>{
  const {api,client,files}=fixture();
  client.getItemURL=async()=>undefined;
  await assert.rejects(api.storeFile('text/plain','new.txt','bytes'),/public HTTP URL/);
  assert.equal(files.size,2);
});
test('refused removal is surfaced',async()=>{
  const {api,client}=fixture();
  client.remove=async()=>({statusCode:403});
  await assert.rejects(api.remove('261208-1200-old.txt'),/not confirmed/);
});
test('rejects path traversal',async()=>{
  const {api}=fixture();
  await assert.rejects(api.storeFile('text/plain','../private','bytes'),/Invalid/);
});
