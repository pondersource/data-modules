// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import * as N3 from 'n3';
import {bookmarksSession} from '../src/session.js';
import {createNativeBookmarks} from '../src/index.js';
import {memoryKeep} from '../../../native/src/offline.js';
import {createBackends} from '../../../native/test/backends.js';

const bookmark = {url: 'https://example.com/', title: 'Example', tags: ['b', 'a'], createdAt: '2020-01-01T00:00:00.000Z'};

async function session(connection) {
  const remoteStorage = {backend: connection.backend, connected: true, on() {}, removeEventListener() {},
    [connection.backend]: {getNativeConnection: async () => connection}};
  const made = bookmarksSession(remoteStorage, {keepFor: memoryKeep, storage: undefined});
  await made.ready;
  return made;
}

test('an existing bookmark is moved with its tags and date', async () => {
  const {fetch, root} = createBackends(N3).lwsServer(), connection = {backend: 'lws', fetch, root};
  const made = await session(connection);
  const id = await made.current.adopt(bookmark);
  assert.equal(await made.current.adopt(bookmark), id);
  const [stored, ...more] = Object.values(await createNativeBookmarks(N3)(connection).getAll());
  assert.equal(more.length, 0);
  assert.deepEqual([...stored.tags].sort(), ['a', 'b']);
  assert.equal(Date.parse(stored.createdAt), Date.parse(bookmark.createdAt));
  made.close();
});

test('tags and a title that were changed on two devices are both kept', async () => {
  const {fetch, root} = createBackends(N3).lwsServer(), connection = {backend: 'lws', fetch, root};
  const one = await session(connection), two = await session(connection);
  const id = await one.current.create(bookmark);
  await one.sync(); await two.sync();
  const [{id: theirs}] = await two.current.list();
  await one.current.update(id, {tags: ['a', 'one']});
  await two.current.update(theirs, {title: 'Two'});
  await two.sync(); await one.sync();
  assert.deepEqual((await one.current.list()).map(({record}) => [record.title, [...record.tags].sort()]), [['Two', ['a', 'one']]]);
  one.close(); two.close();
});

test('Atomic has no place for the date, so an existing bookmark stays where it is', async () => {
  const {store, rows} = createBackends(N3).atomicStore();
  const made = await session({backend: 'atomic', store, parent: 'did:ad:drive'});
  await assert.rejects(made.current.adopt(bookmark), /no place for "createdAt"/);
  assert.equal([...rows.values()].filter(row => row['https://atomicdata.dev/properties/isA'].includes('https://atomicdata.dev/class/Bookmark')).length, 0);
  assert.deepEqual(await made.current.list(), []);
  made.close();
});
