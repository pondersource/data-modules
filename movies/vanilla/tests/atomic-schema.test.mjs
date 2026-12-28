import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => JSON.parse(readFileSync(new URL('../schemas/'+name, import.meta.url), 'utf8'));
const schema = read('atomic.json');
const mapping = read('atomic-rdf-mapping.json');
const a = 'https://atomicdata.dev/';
const p = a+'properties/';
const n = 'https://pondersource.com/ns/movies/';
const byId = new Map(schema.map(r => [r['@id'],r]));
test('Atomic schema has unique ids and declared class properties', () => {
  assert.equal(byId.size, schema.length);
  for (const id of ['Movie','WatchAction']) {
    const cls = byId.get(n+id);
    assert.deepEqual(cls[p+'isA'], [a+'classes/Class']);
    for (const prop of [...cls[p+'requires'], ...cls[p+'recommends']]) {
      if (!prop.startsWith(p)) assert.deepEqual(byId.get(prop)?.[p+'isA'], [a+'classes/Property']);
    }
  }
});
test('Movie fields and WatchAction link preserve RDF mapping', () => {
  assert.equal(mapping.classes[n+'Movie'], 'https://schema.org/Movie');
  assert.equal(mapping.classes[n+'WatchAction'], 'https://schema.org/WatchAction');
  assert.equal(mapping.properties[n+'movie'], 'https://schema.org/object');
  assert.equal(byId.get(n+'movie')[p+'datatype'], a+'datatypes/resource');
  assert.equal(byId.get(n+'releaseYear')[p+'datatype'], a+'datatypes/integer');
  for (const key of Object.keys(mapping.properties)) assert.ok(key.startsWith(p) || byId.has(key));
});
