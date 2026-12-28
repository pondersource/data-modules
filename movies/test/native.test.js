// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as N3 from 'n3';
import {createNativeMovies} from '../native.js';
import {createBackends} from '../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);
const nativeMovies = createNativeMovies(N3);
const metropolis = await readFile(new URL('./fixtures/metropolis.ttl', import.meta.url), 'utf8');
const evening = '2026-12-01T19:30:00.000Z', later = '2026-12-24T19:30:00.000Z';
const ran = {name: 'Ran', description: 'An old lord divides his land.', published: '1985-06-01',
  image: 'https://example.com/ran.jpg', sameAs: ['https://www.imdb.com/title/tt0089881']};

const connections = {
  solid: () => { const server = solidServer(); return {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}; },
  lws: () => { const server = lwsServer(); return {backend: 'lws', fetch: server.fetch, root: server.root}; },
  nextgraph: () => { const {ng, session} = nextgraphEngine(); return {backend: 'nextgraph', ng, session}; }
};

for (const [backend, connect] of Object.entries(connections)) {
  test('movies can be made, watched, changed and deleted in the own format of ' + backend, async () => {
    const movies = nativeMovies(connect()), id = await movies.create(ran);
    const {createdAt, updatedAt, ...rest} = (await movies.getAll())[id];
    assert.deepEqual(rest, {...ran, watched: []});
    assert.ok(createdAt && updatedAt);
    const {watched: [first]} = await movies.update(id, {watched: [{startTime: evening, endTime: evening}]});
    assert.deepEqual([first.startTime, first.endTime, first.createdAt], [evening, evening, evening]);
    const {watched} = await movies.update(id, {watched: [{endTime: later}, first]});
    assert.deepEqual(watched.map(item => item.endTime), [evening, later]);
    assert.deepEqual(watched[0], first, 'the first time stays as it is');
    const changed = await movies.update(id, {name: 'Ran (1985)', watched: [{...watched[1], endTime: evening}]});
    assert.deepEqual(changed.watched.map(item => [item.id, item.endTime]), [[watched[1].id, evening]]);
    assert.deepEqual((await movies.update(id, {watched: []})).watched, []);
    await movies.update(id, {watched: [{}]});
    assert.equal((await movies.get(id)).watched.length, 1, 'watched, without a known date');
    await movies.delete(id);
    assert.deepEqual(await movies.getAll(), {});
    await assert.rejects(movies.create({name: ' '}), /name/);
    await assert.rejects(movies.create({name: 'Ran', published: '1985'}), /release date/);
    await assert.rejects(movies.create({name: 'Ran', watched: [{endTime: 'yesterday'}]}), /endTime/);
    await assert.rejects(movies.create({name: 'Ran', watched: [{place: 'home'}]}), /no place for "place"/);
  });
}

function kraken(text) {
  const server = solidServer({'movies/metropolis-1927': text}), address = POD + 'movies/metropolis-1927';
  return {server, address, id: address + '#it', movies: nativeMovies({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID})};
}
const statements = (text, baseIRI) => new N3.Parser({baseIRI}).parse(text);

test('a movie of Media Kraken keeps what was not changed', async () => {
  const {server, address, id, movies} = kraken(metropolis);
  const movie = await movies.get(id);
  assert.equal(movie.published, '1927-02-06');
  assert.deepEqual(movie.sameAs, ['https://www.imdb.com/title/tt0017136', 'https://www.themoviedb.org/movie/19']);
  assert.deepEqual(movie.watched, [{id: address + '#first', endTime: '2021-09-03T20:00:00Z', startTime: '2021-09-03T20:00:00Z', createdAt: '2021-09-03T20:00:00Z'}]);
  await movies.update(id, {watched: [...movie.watched, {startTime: evening, endTime: evening}]});
  const after = new N3.Store(statements(server.files.get(address).body, address));
  const left = statements(metropolis, address).filter(quad => !after.has(quad));
  assert.deepEqual(left.map(quad => quad.predicate.value), ['http://purl.org/dc/terms/modified'], 'only the date of the change is replaced');
  await movies.update(id, {published: '1927-01-10'});
  assert.match(server.files.get(address).body, /"1927-01-10T00:00:00.000Z"\^\^<http:\/\/www.w3.org\/2001\/XMLSchema#dateTime>/, 'Media Kraken only reads a date with a time');
});

test('a movie goes with the times that it was watched, and only if the document holds nothing else', async () => {
  const {server, address, id, movies} = kraken(metropolis);
  await movies.delete(id);
  assert.ok(!server.files.has(address));
  const other = kraken(metropolis + '<#like> a schema:LikeAction ; schema:object <#it> .');
  await assert.rejects(other.movies.delete(other.id), /other data/);
});

test('a movie with an edit history is read, not changed', async () => {
  const {id, movies} = kraken(metropolis + '<#op> a <https://vocab.noeldemartin.com/crdt/SetPropertyOperation> ; <https://vocab.noeldemartin.com/crdt/resource> <#first> .');
  assert.equal((await movies.get(id)).watched.length, 1);
  await assert.rejects(movies.update(id, {name: 'Other'}), /edit history/);
});

test('Atomic says that it has no type for movies', () => {
  assert.throws(() => nativeMovies({backend: 'atomic', store: atomicStore().store}), /no published type/);
});
