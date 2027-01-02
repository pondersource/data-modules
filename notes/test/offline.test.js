// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import * as N3 from 'n3';
import 'fake-indexeddb/auto';
import {nativeNotes} from '../native.js';
import {offlineRecords, memoryKeep, indexedDBKeep} from '../../native/src/offline.js';
import {nativeSession} from '../../native/src/session.js';
import {createBackends} from '../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);
const connections = {
  solid: () => { const {fetch} = solidServer(); return {backend: 'solid', fetch, root: POD, webId: WEB_ID}; },
  lws: () => { const {fetch, root} = lwsServer(); return {backend: 'lws', fetch, root}; },
  nextgraph: () => { const {ng, session} = nextgraphEngine(); return {backend: 'nextgraph', ng, session}; },
  atomic: () => ({backend: 'atomic', store: atomicStore().store, parent: 'did:ad:drive'})
};
let accounts = 0;
/** Two devices of one person, and what another app sees. `cut(method, when)` breaks the connection of a device. */
function setup(backend, keep = memoryKeep) {
  const connection = connections[backend](), other = nativeNotes(connection, {N3});
  const device = () => {
    const records = nativeNotes(connection, {N3}), broken = {}, events = [];
    const remote = Object.fromEntries(['get', 'getAll', 'create', 'update', 'delete'].map(method => [method, async (...parameters) => {
      if (broken[method] === 'before') throw new TypeError('Failed to fetch');
      const result = await records[method](...parameters);
      if (broken[method] === 'after') throw new TypeError('Failed to fetch');
      return result;
    }]));
    const notes = offlineRecords({records: remote, keep: keep('test ' + accounts++), identity: ['content'], onChange: event => events.push(event)});
    return Object.assign(notes, {events, broken, texts: async () => (await notes.list()).map(({record}) => record.content).sort()});
  };
  const texts = async () => Object.values(await other.getAll()).map(note => note.content).sort();
  return {one: device(), two: device(), other, texts};
}

for (const backend of Object.keys(connections)) for (const keep of [memoryKeep, indexedDBKeep]) {
  test(`${backend}, ${keep.name}: notes made and changed without a connection arrive later`, async () => {
    const {one, two, other, texts} = setup(backend, keep);
    const id = await one.create({content: 'Milk'}), gone = await one.create({content: 'Gone'});
    await one.update(id, {content: 'Milk\nBread'});
    await one.delete(gone);
    assert.deepEqual(await one.texts(), ['Milk\nBread']);
    assert.deepEqual(await texts(), []);
    await one.sync();
    assert.deepEqual(await texts(), ['Milk\nBread']);
    const [entry] = await one.list();
    assert.equal(entry.id, id);
    assert.equal(entry.unsent, false);
    await two.sync();
    const [received] = await two.list();
    assert.equal(received.id, entry.nativeId);
    await two.update(received.id, {content: 'Eggs'});
    await two.sync();
    await one.sync();
    assert.equal((await one.get(id)).content, 'Eggs');
    assert.deepEqual(one.events.at(-1), {id, record: await one.get(id), origin: 'storage'});
    await other.delete(entry.nativeId);
    await one.sync();
    assert.deepEqual(await one.list(), []);
  });
}

for (const backend of Object.keys(connections)) {
  test(backend + ': a note that changed in two places is kept twice', async () => {
    const {one, two, texts} = setup(backend);
    const id = await one.create({content: 'Start'});
    await one.sync(); await two.sync();
    const [{id: theirs}] = await two.list();
    await one.update(id, {content: 'From one'});
    await two.update(theirs, {content: 'From two'});
    await two.sync(); await one.sync();
    assert.deepEqual(await texts(), ['From one', 'From two']);
    assert.equal((await one.get(id)).content, 'From one', 'the note that is being edited does not change under the person');
    assert.deepEqual(await one.texts(), ['From one', 'From two']);
    await one.sync(); await two.sync(); await one.sync();
    assert.deepEqual(await two.texts(), ['From one', 'From two']);
    assert.deepEqual(await texts(), ['From one', 'From two']);
  });

  test(backend + ': a change wins over a delete, on either side', async () => {
    const {one, two, texts} = setup(backend);
    const a = await one.create({content: 'a'}), b = await one.create({content: 'b'});
    await one.sync(); await two.sync();
    const idOf = async content => (await two.list()).find(({record}) => record.content === content).id;
    await one.update(a, {content: 'a changed'});
    await two.delete(await idOf('a'));
    await one.delete(b);
    await two.update(await idOf('b'), {content: 'b changed'});
    await two.sync(); await one.sync();
    assert.deepEqual(await texts(), ['a changed', 'b changed']);
    assert.deepEqual(await one.texts(), ['a changed', 'b changed']);
  });

  test(backend + ': an answer that got lost does not make a second note', async () => {
    const {one, texts} = setup(backend);
    const id = await one.create({content: 'Once'});
    for (const [method, when] of [['create', 'after'], ['get', 'before'], ['update', 'after'], ['getAll', 'before']]) {
      one.broken[method] = when;
      await one.sync().catch(() => {});
      await one.sync().catch(() => {});
      delete one.broken[method];
      await one.sync();
      assert.deepEqual(await texts(), ['Once'], method);
      assert.deepEqual((await one.list()).map(entry => [entry.id, entry.unsent, entry.error]), [[id, false, undefined]]);
    }
  });

  test(backend + ': adopting an existing note checks what was stored', async () => {
    const {one, texts} = setup(backend);
    const note = {content: 'Old', title: 'Other title', cursorPos: 4};
    await assert.rejects(one.adopt(note), error => error.lost?.includes('cursorPos'));
    assert.deepEqual(await texts(), []);
    assert.deepEqual(await one.list(), []);
    const id = await one.adopt(note, {except: ['cursorPos']});
    assert.equal(await one.adopt(note, {except: ['cursorPos']}), id, 'a second attempt after an interruption');
    assert.deepEqual(await texts(), ['Old']);
    one.broken.create = 'before';
    await assert.rejects(one.adopt({content: 'Offline'}));
    assert.deepEqual(await one.texts(), ['Old']);
  });
}

test('text that is typed while a change is sent is sent too', async () => {
  const {one, texts} = setup('solid');
  const id = await one.create({content: 'a'});
  const first = one.sync();
  await one.update(id, {content: 'ab'});
  await first;
  await one.sync();
  const second = one.update(id, {content: 'abc'}).then(() => one.sync());
  await one.update(id, {content: 'abcd'});
  await second; await one.sync();
  assert.equal((await one.get(id)).content, 'abcd');
  assert.deepEqual(await texts(), ['abcd']);
});

test('what a storage refuses stays on the device and does not hold up the rest', async () => {
  const {one, texts} = setup('atomic');
  const html = await one.create({content: '<b>x</b>', mimeType: 'text/html'});
  await one.create({content: 'Fine'});
  await one.sync();
  assert.deepEqual(await texts(), ['Fine']);
  const entry = (await one.list()).find(({id}) => id === html);
  assert.match(entry.error, /Markdown, not HTML/);
  assert.equal(entry.unsent, true);
});

test('an edit after a lost answer is sent, and a note deleted after one does not come back', async () => {
  const {one, texts} = setup('solid');
  const id = await one.create({content: 'Same', title: 'First'}), gone = await one.create({content: 'Gone'});
  one.broken.create = 'after'; one.broken.getAll = 'before';
  await assert.rejects(one.sync());
  one.broken.create = one.broken.getAll = undefined;
  await one.update(id, {title: 'Second'});
  await one.delete(gone);
  assert.equal(await one.unsent(), 2);
  await one.sync();
  assert.deepEqual(await texts(), ['Same']);
  assert.equal((await one.get(id)).title, 'Second');
  assert.equal(await one.unsent(), 0);
});

test('without a connection nothing counts as refused, and a refused delete comes back', async () => {
  const {one} = setup('lws');
  const id = await one.create({content: 'Here'});
  one.broken.create = one.broken.getAll = 'before';
  await assert.rejects(one.send());
  assert.equal((await one.list())[0].error, undefined);
  one.broken.create = one.broken.getAll = undefined;
  await one.send();
  assert.equal((await one.list())[0].unsent, false);
  one.broken.delete = 'before';
  await one.delete(id);
  assert.deepEqual(await one.list(), []);
  await one.sync();
  assert.equal((await one.list())[0].error, 'Failed to fetch');
  await one.update(id, {content: 'Edited'});
  await one.revert(id);
  assert.equal((await one.get(id)).content, 'Here');
});

test('a note is not hidden because a list was incomplete', async () => {
  const connection = connections.solid();
  let listing = true;
  const records = nativeNotes({...connection, fetch: (address, init) => listing || !String(address).endsWith('/notes/') ?
    connection.fetch(address, init) : Promise.resolve(new Response('', {status: 403}))}, {N3});
  const notes = offlineRecords({records, keep: memoryKeep(), identity: ['content']});
  await notes.create({content: 'Here'});
  await notes.sync();
  listing = false;
  await notes.sync();
  assert.equal((await notes.list()).length, 1);
});

test('a session follows the storage that is connected, and remembers it', async () => {
  const connection = connections.lws(), listeners = {}, stored = new Map(), changes = [], keeps = new Map();
  const rs = {
    backend: undefined, connected: false, lws: {getNativeConnection: async () => connection},
    on: (event, listener) => { (listeners[event] ||= []).push(listener); },
    removeEventListener: (event, listener) => { listeners[event] = listeners[event].filter(item => item !== listener); },
    emit: event => Promise.all(listeners[event].map(listener => listener()))
  };
  const options = {
    name: 'notes', open: native => nativeNotes(native, {N3}), identity: ['content'], onChange: event => changes.push(event),
    keepFor: account => { if (!keeps.has(account)) keeps.set(account, memoryKeep()); return keeps.get(account); },
    storage: {getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)}
  };
  let session = nativeSession(rs, options);
  await session.ready;
  assert.equal(session.current, undefined);
  Object.assign(rs, {backend: 'dropbox', connected: true});
  await rs.emit('connected');
  assert.equal(session.current, undefined, 'Dropbox has no format of its own');
  rs.backend = 'lws';
  const without = nativeSession(rs, {...options, name: 'others', backends: ['solid'], open: () => assert.fail('There is no format for this storage')});
  await without.ready;
  assert.equal(without.current, undefined);
  without.close();
  await rs.emit('connected');
  assert.equal(session.backend, 'lws');
  await session.current.create({content: 'Hello'});
  await session.sync();
  assert.equal(Object.keys(await nativeNotes(connection, {N3}).getAll()).length, 1);
  session.close();
  // The page opens again, and the login is not there yet.
  rs.connected = false;
  session = nativeSession(rs, options);
  await session.ready;
  assert.equal((await session.current.list()).length, 1);
  await session.current.create({content: 'Offline'});
  rs.connected = true;
  await rs.emit('connected');
  assert.equal(Object.keys(await nativeNotes(connection, {N3}).getAll()).length, 2);
  rs.backend = undefined; rs.connected = false;
  await rs.emit('disconnected');
  assert.equal(session.current, undefined);
  assert.deepEqual(await [...keeps.values()][0].all(), [], 'a disconnect leaves nothing behind that is stored elsewhere');
  session.close();
});
