import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ATOMIC,PLACES,LEGACY_PREFIX,decodeLegacyPlace,encodeAtomicPlace,decodeAtomicPlace} from '../src/atomic.js';

const row = {'@id':'https://example.test/places/1',[ATOMIC+'name']:'Nijmegen',[ATOMIC+'description']:LEGACY_PREFIX+JSON.stringify({lat:51.84,lon:5.86,list:'Cities',notes:'Coffee',geohash:'u1h',extra:{keep:true}})};
test('legacy place converts to typed properties with list and source metadata preserved',()=>{
  const place=decodeLegacyPlace(row);
  const uri='https://example.test/lists/cities';
  const native=encodeAtomicPlace(place,{resolveList:id=>{assert.equal(id,'Cities');return uri;}});
  assert.equal(native[ATOMIC+'description'],'Coffee');
  assert.equal(native[PLACES+'latitude'],51.84);
  assert.equal(native[PLACES+'longitude'],5.86);
  assert.deepEqual(native[PLACES+'lists'],[uri]);
  const decoded=decodeAtomicPlace(native,{resolveList:id=>{assert.equal(id,uri);return 'Cities';}});
  assert.equal(decoded.id,row['@id']);
  assert.deepEqual(decoded.listIds,['Cities']);
  assert.deepEqual(decoded.extra,{keep:true});
  assert.equal(decoded.geohash,'u1h');
});
test('invalid coordinates and unresolved lists fail rather than losing data',()=>{
  assert.throws(()=>encodeAtomicPlace({title:'Invalid',lat:91,lon:0}),RangeError);
  assert.throws(()=>encodeAtomicPlace(decodeLegacyPlace(row)),/resource URI/);
  assert.equal(decodeLegacyPlace({[ATOMIC+'description']:'ordinary notes'}),undefined);
});
test('native properties are defined by the shared schema',()=>{
  const schema=JSON.parse(readFileSync(new URL('../schemas/atomic.json',import.meta.url)));
  const ids=new Set(schema.map(entry=>entry['@id']));
  const native=encodeAtomicPlace({title:'Test',lat:0,lon:0,osmId:42,osmType:'node',osmTags:{amenity:'cafe'},tags:['coffee'],geohash:'s000',extra:true});
  for(const key of Object.keys(native).filter(key=>key.startsWith(PLACES)))assert.ok(ids.has(key),key);
  assert.equal(native[PLACES+'osmId'],'42');
  assert.equal(decodeAtomicPlace(native).lat,0);
});
