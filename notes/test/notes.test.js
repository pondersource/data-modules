// SPDX-License-Identifier: MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import RemoteStorage from 'remotestoragejs';
import Documents from 'remotestorage-module-documents';
import {Notes, titleOf} from '../index.js';

// Written by Notes Together, see its src/RemoteNotes.js.
const fromNotesTogether = {
  '@context': 'http://remotestorage.io/spec/modules/documents/note',
  id: '6a1f0c0e-5f0b-4d0e-9d0a-0f6f5d7c1b11',
  mimeType: 'text/html;hint=SEMANTIC',
  title: 'Shopping',
  content: '<h1>Shopping</h1><p>Milk</p>',
  date: '2026-01-02T03:04:05.000Z',
  isLocked: true,
  lastEdited: 1767323045000
};

async function open(module) {
  const rs = new RemoteStorage({modules: [module], changeEvents: {window: true}});
  await new Promise(resolve => rs.on('ready', resolve));
  rs.access.claim('documents', 'rw');
  rs.caching.enable('/documents/');
  const folder = rs.scope('/documents/notes/');
  return {
    rs,
    write: (path, value) => folder.storeFile('application/json', path, JSON.stringify(value)),
    raw: path => folder.getObject(path, false)
  };
}

test('reads and keeps a note that the module of Litewrite wrote', async () => {
  const old = await open(Documents);
  await old.rs.documents.privateList('notes').set('note-1', {
    title: 'Hello', content: 'Hello\nworld', lastEdited: 5, public: null, cursorPos: 3
  });
  const stored = await old.raw('note-1');

  const {rs, write, raw} = await open(Notes);
  await write('note-1', stored);
  const notes = rs.documents.notes;
  assert.equal((await notes.getAll(false))['note-1'].content, 'Hello\nworld');
  await notes.update('note-1', {content: 'Bye\nworld'});
  const changed = await raw('note-1');
  assert.equal(changed.title, 'Bye');
  assert.equal(changed.cursorPos, 3);
  assert.ok(changed.lastEdited > 5);
  assert.equal(changed['@context'], stored['@context']);
});

test('the module of Litewrite reads a new note', async () => {
  const {rs, raw} = await open(Notes);
  const note = await rs.documents.notes.create({content: '\n  First line\nmore', mimeType: 'text/markdown'});
  assert.match(note.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  const old = await open(Documents);
  await old.write(note.id, await raw(note.id));
  const read = await old.rs.documents.privateList('notes').get(note.id);
  assert.equal(read.title, 'First line');
  assert.equal(read.content, '\n  First line\nmore');
  assert.equal(typeof read.lastEdited, 'number');
});

test('an edit keeps the fields of Notes Together', async () => {
  const {rs, write, raw} = await open(Notes);
  await write(fromNotesTogether.id, fromNotesTogether);
  await rs.documents.notes.update(fromNotesTogether.id, {content: '<p>Bread</p>'});
  const {content, title, lastEdited, '@context': context, ...kept} = await raw(fromNotesTogether.id);
  assert.equal(content, '<p>Bread</p>');
  const {id, mimeType, date, isLocked} = fromNotesTogether;
  assert.deepEqual(kept, {id, mimeType, date, isLocked});
});

test('quick edits of one note do not undo each other', async () => {
  const {rs} = await open(Notes);
  const notes = rs.documents.notes;
  const {id} = await notes.create({content: 'one'});
  await Promise.all([notes.update(id, {content: 'two'}), notes.update(id, {mimeType: 'text/markdown'})]);
  const note = await notes.get(id, false);
  assert.equal(note.content, 'two');
  assert.equal(note.mimeType, 'text/markdown');
});

test('leaves out documents that are not notes', async () => {
  const {rs, write} = await open(Notes);
  const seen = [];
  rs.documents.notes.on('change', event => seen.push(event.id));
  await write('savedSearches/MILK', {original: 'milk'});
  await write('broken', {title: 'No content'});
  await rs.documents.notes.set('real', {title: 'Real', content: 'Real', lastEdited: 1});
  assert.deepEqual(Object.keys(await rs.documents.notes.getAll(false)), ['real']);
  assert.deepEqual(seen, ['real']);
});

test('does not bring back a note that was removed', async () => {
  const {rs} = await open(Notes);
  const notes = rs.documents.notes;
  const {id} = await notes.create({content: 'one'});
  await notes.remove(id);
  await assert.rejects(notes.update(id, {content: 'two'}), /no longer exists/);
  assert.equal(await notes.get(id, false), undefined);
});

test('titles', () => {
  assert.equal(titleOf(''), '');
  assert.equal(titleOf('\n\n  Hello there\nmore'), 'Hello there');
  assert.equal(titleOf('x'.repeat(60)).length, 41);
});
