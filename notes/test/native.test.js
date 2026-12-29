// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import * as N3 from 'n3';
import {nativeNotes} from '../native.js';
import {createBackends} from '../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);
const SOLID = 'http://www.w3.org/ns/solid/terms#';
const PROPERTY = 'https://atomicdata.dev/properties/';

const backends = {
  solid: (files) => { const server = solidServer(files); return {server, connection: {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}}; },
  lws: () => { const server = lwsServer(); return {server, connection: {backend: 'lws', fetch: server.fetch, root: server.root}}; },
  nextgraph: () => { const server = nextgraphEngine(); return {server, connection: {backend: 'nextgraph', ng: server.ng, session: server.session}}; },
  atomic: () => { const server = atomicStore(); return {server, connection: {backend: 'atomic', store: server.store, parent: 'did:ad:drive'}}; }
};
const open = made => nativeNotes(made.connection, {N3});

for (const [backend, make] of Object.entries(backends)) {
  test('notes can be made, listed, changed and deleted in the own format of ' + backend, async () => {
    const notes = open(make());
    const content = '# "Shopping" \\ list\n\nMilk — é';
    const id = await notes.create({content, mimeType: 'text/markdown'}), other = await notes.create({content: ''});
    const all = await notes.getAll();
    assert.deepEqual(Object.keys(all).sort(), [id, other].sort());
    assert.equal(all[id].content, content);
    assert.equal(all[id].title, '# "Shopping" \\ list');
    assert.equal(all[id].mimeType, 'text/markdown');
    const changed = await notes.update(id, {content: 'Groceries\nBread'});
    assert.equal(changed.title, 'Groceries');
    assert.deepEqual(await notes.get(id), changed);
    await notes.delete(id);
    assert.deepEqual(Object.keys(await notes.getAll()), [other]);
  });
}

test('dates are kept, and a new title apart from the text is stored', async () => {
  const notes = open(backends.solid());
  const id = await notes.create({content: 'Milk', created: '2026-01-02T03:04:05.000Z', lastEdited: 1767400000000});
  assert.deepEqual(await notes.get(id),
    {content: 'Milk', title: 'Milk', created: '2026-01-02T03:04:05.000Z', lastEdited: 1767400000000});
  await notes.update(id, {title: 'Shopping'});
  assert.equal((await notes.get(id)).lastEdited, 1767400000000);
  const changed = await notes.update(id, {content: 'Bread'});
  assert.equal(changed.title, 'Shopping');
  assert.equal(changed.created, '2026-01-02T03:04:05.000Z');
  assert.ok(changed.lastEdited > 1767400000000);
});

test('Notepod: several notes in one registered document, edited in place', async () => {
  const made = backends.solid({
    'settings/index.ttl': `<#n> <${SOLID}forClass> <http://schema.org/TextDigitalDocument> ; <${SOLID}instance> <${POD}notepod.ttl> .`,
    'notepod.ttl': `@prefix s: <http://schema.org/> . @prefix x: <http://www.w3.org/2001/XMLSchema#> .
      <#a> a s:TextDigitalDocument ; s:text "First" ; s:dateCreated "2026-01-02T03:04:05Z"^^x:dateTime ; s:author <#me> .
      <#b> a s:TextDigitalDocument ; s:text "Second" .
      <#file> a s:TextDigitalDocument ; s:name "report.pdf" .`
  });
  const notes = open(made), a = POD + 'notepod.ttl#a', b = POD + 'notepod.ttl#b';
  const all = await notes.getAll();
  assert.deepEqual(Object.keys(all), [a, b], 'a file without text is not a note');
  assert.equal(all[a].lastEdited, Date.parse('2026-01-02T03:04:05Z'));
  await notes.update(a, {content: 'First, changed'});
  const {body} = made.server.files.get(POD + 'notepod.ttl');
  assert.match(body, /<http:\/\/schema\.org\/text> "First, changed"/);
  assert.match(body, /<http:\/\/schema\.org\/dateModified> "[^"]+"\^\^<http:\/\/www\.w3\.org\/2001\/XMLSchema#dateTime>/);
  assert.match(body, /"2026-01-02T03:04:05Z"/, 'the date is not rewritten');
  assert.match(body, /author/);
  assert.match(body, /report\.pdf/);
  assert.doesNotMatch(body, /headline/, 'Notepod would not keep a title up to date');
  assert.equal((await notes.get(b)).content, 'Second');
  await notes.delete(a);
  const rest = made.server.files.get(POD + 'notepod.ttl').body;
  assert.doesNotMatch(rest, /First|author/);
  assert.match(rest, /Second/);
  assert.match(rest, /report\.pdf/);
});

test('solid-apps: TextDocument keeps its own title, language and date', async () => {
  const made = backends.solid({'notes/1.ttl': `@prefix s: <https://schema.org/> .
    <#this> a s:TextDocument ; s:headline "Boodschappen"@nl ; s:text "Melk"@nl ; s:datePublished "2026-01-02T03:04:05.000Z" .`});
  const notes = open(made), id = POD + 'notes/1.ttl#this';
  assert.deepEqual(await notes.get(id),
    {title: 'Boodschappen', content: 'Melk', lastEdited: Date.parse('2026-01-02T03:04:05Z')});
  await notes.update(id, {content: 'Brood'});
  const {body} = made.server.files.get(POD + 'notes/1.ttl');
  assert.match(body, /"Boodschappen"@nl/);
  assert.match(body, /"Brood"@nl/);
  assert.doesNotMatch(body, /2026-01-02|dateModified/);
  assert.equal(body.match(/datePublished/g).length, 1);
});

test('NextGraph gets only the statements that changed', async () => {
  const made = backends.nextgraph(), notes = open(made);
  const id = await notes.create({content: 'Milk', mimeType: 'text/plain'});
  await notes.update(id, {content: 'Bread'});
  assert.doesNotMatch(made.server.updates.at(-1), /encodingFormat|dateCreated|#type/);
});

test('Atomic: an article keeps its own title and other properties, and HTML is refused', async () => {
  const made = backends.atomic(), notes = open(made);
  const id = await notes.create({title: 'Trip', content: 'Pack *socks*'});
  const row = made.server.rows.get(id);
  assert.deepEqual(row[PROPERTY + 'isA'], ['https://atomicdata.dev/classes/Article']);
  row[PROPERTY + 'published-at'] = '2026-01-02';
  await notes.update(id, {content: 'Pack boots'});
  assert.equal(made.server.rows.get(id)[PROPERTY + 'name'], 'Trip');
  assert.equal(made.server.rows.get(id)[PROPERTY + 'description'], 'Pack boots');
  assert.equal(made.server.rows.get(id)[PROPERTY + 'published-at'], '2026-01-02');
  const old = await notes.create({content: 'Old', created: '2020-01-02T03:04:05.000Z'});
  assert.equal(made.server.rows.get(old)[PROPERTY + 'createdAt'], Date.parse('2020-01-02T03:04:05Z'));
  assert.equal((await notes.update(old, {content: 'Older'})).created, '2020-01-02T03:04:05.000Z');
  await notes.delete(old);
  await assert.rejects(notes.create({content: '<p>x</p>', mimeType: 'text/html'}), /not HTML/);
  assert.equal(made.server.rows.size, 2, 'one table and one note');
  const empty = await notes.create({content: ''});
  assert.equal((await notes.get(empty)).title, 'Untitled');
  assert.equal((await notes.update(empty, {content: 'Now with text'})).title, 'Now with text');
});

test('permission is asked before anything is stored', async () => {
  const made = backends.solid(), notes = nativeNotes(made.connection, {N3, permission: mode => mode === 'r'});
  assert.deepEqual(await notes.getAll(), {});
  await assert.rejects(notes.create({content: 'x'}), /no permission/);
});
