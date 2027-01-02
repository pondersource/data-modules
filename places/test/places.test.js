// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import * as N3 from 'n3';
import {DOMParser} from '@xmldom/xmldom';
import {Places, createNativePlaces, createNativeRoutes, distance, fromGPX, placeRdfCodec, routeLength, routeRdfCodec, toGPX} from '../src/index.js';
import {createBackends} from '../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, POD, WEB_ID} = createBackends(N3);
const VIADE = 'http://arquisoft.github.io/viadeSpec/', SOLID = 'http://www.w3.org/ns/solid/terms#';
const cafe = {name: 'Café "De Brug"', description: 'Line one\nLine two', latitude: 52.0907374, longitude: -0.00000012, elevation: -1.5, address: 'Oudegracht 1', tags: ['coffee', '日本']};
const walk = {name: 'Walk', description: 'Nice', points: [
  {latitude: 52, longitude: 5, elevation: 3.25, time: '2026-05-01T10:00:00.000Z'}, {latitude: 52.001, longitude: 5.001}, {latitude: 52, longitude: 5, elevation: 0}]};
const without = (record, ...names) => Object.fromEntries(Object.entries(record).filter(([name]) => !names.includes(name)));
const plain = record => { const copy = without(record, 'createdAt', 'updatedAt'); if (copy.tags) copy.tags = [...copy.tags].sort(); return copy; };

const backends = {
  solid: () => { const server = solidServer(); return {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}; },
  lws: () => { const server = lwsServer(); return {backend: 'lws', fetch: server.fetch, root: server.root}; },
  nextgraph: () => { const server = nextgraphEngine(); return {backend: 'nextgraph', ng: server.ng, session: server.session}; }
};
for (const [backend, make] of Object.entries(backends)) {
  test('places in the own format of ' + backend, async () => {
    const places = createNativePlaces(N3)(make());
    const id = await places.create(cafe);
    // Nine decimals of a degree are a tenth of a millimeter.
    assert.deepEqual(plain(await places.get(id)), {...cafe, tags: [...cafe.tags].sort()});
    const changed = await places.update(id, {name: 'New', latitude: 10, address: undefined, tags: []});
    assert.equal(changed.latitude, 10);
    assert.equal(changed.address, undefined);
    assert.equal(changed.longitude, cafe.longitude);
    await assert.rejects(places.update(id, {latitude: 91}), /latitude/);
    await assert.rejects(places.create({name: 'x', latitude: NaN, longitude: 1}), /latitude/);
    await places.delete(id);
    assert.deepEqual(await places.getAll(), {});
  });

  if (backend !== 'nextgraph') test('routes in the own format of ' + backend, async () => {
    const routes = createNativeRoutes(N3)(make());
    const id = await routes.create(walk), other = await routes.create({name: 'Other', points: walk.points.slice(0, 2)});
    assert.deepEqual(plain((await routes.getAll())[id]), walk);
    assert.deepEqual(plain(await routes.update(id, {name: 'Renamed', description: undefined})), without({...walk, name: 'Renamed'}, 'description'));
    const points = [...walk.points].reverse();
    await routes.update(id, {points});
    await routes.update(id, {name: 'Twice'});
    assert.deepEqual((await routes.get(id)).points, points);
    await routes.delete(id);
    assert.deepEqual(Object.keys(await routes.getAll()), [other]);
  });
}

test('storages without a format for these', () => {
  assert.throws(() => createNativePlaces(N3)({backend: 'atomic', store: {}}), /no published type/);
  assert.throws(() => createNativeRoutes(N3)(backends.nextgraph()), /not saved in the own format/);
});

test('a route of thousands of points stays small and quick', () => {
  const codec = routeRdfCodec(N3), id = 'https://pod.example/r.ttl#it';
  const points = Array.from({length: 10000}, (_, index) => ({latitude: (5e6 + index) / 1e5, longitude: 5.1234567, elevation: index / 10, time: new Date(index * 1000).toISOString()}));
  const started = Date.now();
  let text = codec.write({name: 'Long', points}, {id, text: undefined});
  text = codec.write({name: 'Longer', points}, {id, text});
  assert.deepEqual(codec.read(text, {baseIRI: 'https://pod.example/r.ttl'})[0].record.points, points);
  assert.ok(text.length < 1300000, text.length + ' characters');
  assert.ok(Date.now() - started < 10000, (Date.now() - started) + ' ms');
});

test('routes of VIADE apps, with what they keep besides the points', () => {
  const codec = routeRdfCodec(N3), baseIRI = 'https://pod.example/route.ttl', id = baseIRI + '#it';
  const text = `@prefix v: <${VIADE}>. @prefix s: <http://schema.org/>.
<#it> a v:Route ; s:name "Picos" ; s:description "Steep" ; v:hasComments <https://pod.example/comments.ttl> ;
  v:points ( [ s:latitude 43.1 ; s:longitude -5.2 ; s:elevation 900 ] [ s:latitude 43.2 ; s:longitude -5.3 ; s:elevation 950.5 ] ).`;
  const [{record}] = codec.read(text, {baseIRI});
  assert.deepEqual(record, {name: 'Picos', description: 'Steep', points: [
    {latitude: 43.1, longitude: -5.2, elevation: 900}, {latitude: 43.2, longitude: -5.3, elevation: 950.5}]});
  const saved = codec.write({...record, points: record.points.slice().reverse()}, {id, text});
  assert.match(saved, /hasComments> <https:\/\/pod\.example\/comments\.ttl>/);
  assert.equal(codec.read(saved, {baseIRI})[0].record.points[0].latitude, 43.2);
  // A name on a point has no place here, so the points are left alone.
  const named = text.replace('s:elevation 900', 's:elevation 900 ; s:name "Start"');
  assert.match(codec.write({...record, name: 'New'}, {id, text: named}), /"Start"/);
  assert.throws(() => codec.write({...record, points: record.points.slice().reverse()}, {id, text: named}), /keeps more/);
  const broken = `<#it> a <${VIADE}Route> ; <${VIADE}points> _:a . _:a <http://www.w3.org/1999/02/22-rdf-syntax-ns#rest> _:a .`;
  assert.match(codec.read(broken, {baseIRI})[0].error.message, /not complete/);
});

test('places that other apps and sites made', async () => {
  const server = solidServer({'places.ttl': `@prefix s: <http://schema.org/>. @prefix w: <http://www.w3.org/2003/01/geo/wgs84_pos#>.
<#flat> a s:Place ; s:name "Flat" ; s:latitude "1.5" ; s:longitude 2 .
<#geo> a s:Place ; s:name "Geo" ; s:geo [ a s:GeoCoordinates ; s:latitude 3 ; s:longitude 4 ] .
<#w> a <https://schema.org/Place> ; w:lat 5 ; w:long 6 .
<#venue> a s:Place ; s:name "Only a name" .`});
  server.put(POD + 'settings/index.ttl', `<#p> a <${SOLID}TypeRegistration> ; <${SOLID}forClass> <https://schema.org/Place> ; <${SOLID}instance> <${POD}places.ttl> .`);
  const places = createNativePlaces(N3)({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID});
  const at = name => POD + 'places.ttl#' + name;
  const all = await places.getAll();
  assert.deepEqual(all, {
    [at('flat')]: {name: 'Flat', latitude: 1.5, longitude: 2}, [at('geo')]: {name: 'Geo', latitude: 3, longitude: 4},
    [at('w')]: {name: 'Unnamed place', latitude: 5, longitude: 6}});
  assert.equal((await places.update(at('geo'), {name: 'Renamed'})).latitude, 3);
  await assert.rejects(places.update(at('geo'), {latitude: 9}), /keeps the position/);
  assert.equal((await places.update(at('flat'), {latitude: 9})).latitude, 9);
  assert.ok(placeRdfCodec(N3).types.includes('http://schema.org/Place'));
});

test('GPX files', () => {
  const read = text => fromGPX(text, {DOMParser});
  const near = 'lat="52.001" lon="5"', far = 'lat="53" lon="5"';
  const {places, routes, skipped} = read(`<?xml version="1.0"?><gpx version="1.0" xmlns="http://www.topografix.com/GPX/1/0">
    <wpt lat="52.1" lon="5.1"><ele>4</ele><name>A &amp; B</name><cmt>Comment</cmt></wpt><wpt lat="" lon="5"/>
    <rte><name>Plan</name><rtept lat="1" lon="2"/><rtept lat="1.1" lon="2"/></rte>
    <trk><name>Ride</name><trkseg><trkpt lat="52" lon="5"><time>2026-05-01T10:00:00+02:00</time></trkpt></trkseg>
      <trkseg><trkpt ${near}/></trkseg><trkseg><trkpt ${far}/><trkpt lat="53.001" lon="5"/></trkseg></trk>
    <trk><trkseg/></trk></gpx>`);
  assert.deepEqual(places, [{name: 'A & B', description: 'Comment', latitude: 52.1, longitude: 5.1, elevation: 4}]);
  assert.deepEqual(routes.map(({name, points}) => [name, points.length]), [['Plan', 2], ['Ride (1)', 2], ['Ride (2)', 2]]);
  assert.equal(routes[1].points[0].time, '2026-05-01T08:00:00.000Z');
  assert.equal(skipped, 2);
  const again = read(toGPX({places: [{...cafe, name: '<b>\u0001'}], routes: [walk]}));
  assert.deepEqual(without(again.routes[0], 'createdAt'), walk);
  assert.equal(again.places[0].name, '<b>');
  assert.equal(again.places[0].longitude, cafe.longitude);
  for (const text of ['', 'hello', '<kml/>']) assert.throws(() => read(text), /not a GPX file/);
});

test('distances', () => {
  assert.ok(Math.abs(distance({latitude: 52, longitude: 179.9}, {latitude: 52, longitude: -179.9}) - 13691) < 5);
  assert.equal(routeLength({points: [walk.points[0], walk.points[0]]}), 0);
});

test('one JSON document for each on any storage', async () => {
  const files = new Map(), types = [];
  const client = {
    declareType: name => types.push(name), on() {}, removeEventListener() {},
    getAll: async folder => Object.fromEntries([...files].filter(([path]) => path.startsWith(folder)).map(([path, value]) => [path.slice(folder.length), value])),
    getObject: async path => files.get(path), storeObject: async (type, path, value) => { files.set(path, {'@context': type, ...value}); },
    remove: async path => { files.delete(path); }
  };
  const {places, routes} = Places.builder(client).exports;
  const id = await places.create(cafe);
  assert.deepEqual([...files.keys()], ['places/' + id + '.json']);
  const changed = await places.update(id, {address: '', tags: undefined});
  assert.deepEqual(plain(changed), without(cafe, 'address', 'tags'));
  files.set('places/broken.json', {name: 'No position'});
  assert.deepEqual(Object.keys(await places.getAll()), [id]);
  const route = await routes.create(walk);
  assert.deepEqual(plain(await routes.get(route)), walk);
  await assert.rejects(routes.create({...walk, points: []}), /two points/);
  await assert.rejects(routes.update('gone', {}), /deleted/);
  await places.delete(id);
  assert.equal(await places.get(id), undefined);
});
