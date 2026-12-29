// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import * as N3 from 'n3';
import {createNativeBookmarks} from '../src/index.js';
import {createBackends} from '../../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);
const nativeBookmarks = createNativeBookmarks(N3);
const BOOKMARK = 'http://www.w3.org/2002/01/bookmark#', SOLID = 'http://www.w3.org/ns/solid/terms#';
const P = 'https://atomicdata.dev/properties/', TAG = 'https://atomicdata.dev/classes/Tag';
const PREFIXES = `@prefix b: <${BOOKMARK}> . @prefix dct: <http://purl.org/dc/terms/> . @prefix crdt: <http://soukai-solid.com/crdt/> .
@prefix as: <https://www.w3.org/ns/activitystreams#> . @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n`;
const page = {url: 'https://example.com/a?x=1#y', title: 'An "example"', description: 'Line one\nLine two', tags: ['To read', 'https://example.org/topic', '日本']};

const backends = {
  solid: () => { const server = solidServer(); return {server, connection: {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}}; },
  lws: () => { const server = lwsServer(); return {server, connection: {backend: 'lws', fetch: server.fetch, root: server.root}}; },
  nextgraph: () => { const server = nextgraphEngine(); return {server, connection: {backend: 'nextgraph', ng: server.ng, session: server.session}}; },
  atomic: () => { const server = atomicStore(); return {server, connection: {backend: 'atomic', store: server.store, parent: 'did:ad:drive'}}; }
};
const sorted = tags => [...tags].sort();

for (const [backend, make] of Object.entries(backends)) {
  test('bookmarks can be made, listed, changed and deleted in the own format of ' + backend, async () => {
    const bookmarks = nativeBookmarks(make().connection);
    const id = await bookmarks.create(page), other = await bookmarks.create({url: 'http://localhost/', title: 'Other'});
    const all = await bookmarks.getAll();
    assert.deepEqual(Object.keys(all).sort(), [id, other].sort());
    const {title, url, description, tags} = all[id];
    assert.deepEqual({title, url, description, tags: sorted(tags)}, {...page, tags: sorted(page.tags)});
    const changed = await bookmarks.update(id, {title: 'New', description: undefined, tags: ['日本', 'New tag']});
    assert.equal(changed.title, 'New');
    assert.equal(changed.description, undefined);
    assert.deepEqual(sorted(changed.tags), sorted(['日本', 'New tag']));
    assert.equal(changed.url, page.url);
    assert.equal((await bookmarks.update(id, {tags: []})).tags, undefined);
    await bookmarks.delete(id);
    assert.deepEqual(Object.keys(await bookmarks.getAll()), [other]);
    await assert.rejects(bookmarks.create({title: 'No link'}), /web address/);
    await assert.rejects(bookmarks.create({url: 'javascript:alert(1)', title: 'x'}), /web address/);
    await assert.rejects(bookmarks.create({...page, thumbnail: 'data:'}), /no place for "thumbnail"/);
  });
}

function shared(body) {
  const server = solidServer({'bookmarks.ttl': PREFIXES + body});
  server.put(POD + 'settings/index.ttl', `<#b> a <${SOLID}TypeRegistration> ; <${SOLID}forClass> <${BOOKMARK}Bookmark> ; <${SOLID}instance> <${POD}bookmarks.ttl> .`);
  const unreadable = [];
  const bookmarks = nativeBookmarks({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID, onUnreadable: (address, error) => unreadable.push([address, error.message])});
  return {server, bookmarks, unreadable, text: () => server.files.get(POD + 'bookmarks.ttl').body};
}

test('one Solid document with bookmarks of several apps', async () => {
  const {server, bookmarks, unreadable, text} = shared(`
<#one> a b:Bookmark ; dct:title "Een"@nl ; rdfs:label "Een" ; b:recalls "https://one.example/" ; b:hasTopic "news", <https://t.example/x> ; <https://v.example/keep> "kept" .
<#two> a b:BookMark ; rdfs:label "Two" ; b:recalls <https://two.example/> .
<#two-metadata> a crdt:Metadata ; crdt:resource <#two> ; crdt:createdAt "2026-01-01T00:00:00Z" .
<#three> a as:Note ; as:name "Three" ; as:url <https://three.example/> .
<#note> a as:Note ; as:content "Not a bookmark" .
<#bad> a b:Bookmark ; dct:title "Script" ; b:recalls <javascript:alert(1)> .`);
  const at = name => POD + 'bookmarks.ttl#' + name;
  const all = await bookmarks.getAll();
  assert.deepEqual(Object.keys(all), [at('one'), at('two'), at('three')]);
  assert.deepEqual(all[at('one')].tags, ['https://t.example/x', 'news']);
  assert.equal(all[at('two')].createdAt, '2026-01-01T00:00:00Z');
  assert.deepEqual(unreadable, [[at('bad'), 'A bookmark needs a web address']]);

  const changed = await bookmarks.update(at('one'), {title: 'Eén', url: 'https://new.example/'});
  assert.equal(changed.title, 'Eén');
  assert.match(text(), /terms\/title> "Eén"@nl/);
  assert.match(text(), /label> "Eén"/, 'the same title under another name goes along');
  assert.match(text(), /recalls> "https:\/\/new.example\/"/, 'a link that was a text stays a text');
  assert.match(text(), /keep> "kept"/);

  await bookmarks.delete(at('two'));
  assert.doesNotMatch(text(), /#two/);
  assert.match(text(), /#one/);
  assert.match(text(), /Not a bookmark/);
  assert.ok(!server.requests.some(({method}) => method === 'DELETE'));
});

test('an empty shared document stays, because its registration points to it', async () => {
  const {server, bookmarks} = shared('<#one> a b:Bookmark ; dct:title "One" ; b:recalls <https://one.example/> .');
  await bookmarks.delete(POD + 'bookmarks.ttl#one');
  assert.equal(server.files.get(POD + 'bookmarks.ttl').body, '');
  const made = await bookmarks.create(page);
  await bookmarks.delete(made);
  assert.ok(!server.files.has(made.split('#')[0]), 'a document made here goes away');
});

test('a bookmark with an edit history of another app is read, not changed', async () => {
  for (const terms of ['http://soukai-solid.com/crdt/', 'https://vocab.noeldemartin.com/crdt/']) {
    const metadata = `<#one-metadata> a <${terms}Metadata> ; <${terms}resource> <#one> ; <${terms}createdAt> "2026-01-01T00:00:00Z" ; <${terms}updatedAt> "2026-01-01T00:00:00Z" .`;
    const one = '<#one> a b:Bookmark ; dct:title "One" ; b:recalls <https://one.example/> .' + metadata;
    const id = POD + 'bookmarks.ttl#one';
    const plain = shared(one);
    assert.equal((await plain.bookmarks.get(id)).createdAt, '2026-01-01T00:00:00Z');
    await plain.bookmarks.update(id, {title: 'Two'});
    assert.doesNotMatch(plain.text(), /updatedAt> "2026-01-01/, 'the date of the other app goes along');
    await plain.bookmarks.delete(id);
    assert.equal(plain.text(), '');
    const {bookmarks} = shared(one + `<#op> a <${terms}SetPropertyOperation> ; <${terms}resource> <#one> ; <${terms}property> dct:title ; <${terms}value> "One" .`);
    assert.equal((await bookmarks.get(id)).title, 'One');
    await assert.rejects(bookmarks.update(id, {title: 'Two'}), /edit history/);
  }
});

test('an address or title can not add statements', async () => {
  const {server, connection} = backends.nextgraph(), bookmarks = nativeBookmarks(connection);
  const id = await bookmarks.create({url: 'https://x.example/a|b> . <urn:a> <urn:b> <urn:c', title: '" . <urn:a> <urn:b> "'});
  assert.equal(server.documents.get(id.split('#')[0]).size, 5);
  assert.ok((await bookmarks.get(id)).url.startsWith('https://x.example/a%7Cb%3E'));
});

test('Atomic tags are shared between rows, and unknown ones stay', async () => {
  const {server, connection} = backends.atomic(), bookmarks = nativeBookmarks(connection), {rows} = server;
  rows.set('did:ad:mine', {[P + 'isA']: [TAG], [P + 'parent']: 'did:ad:drive', [P + 'shortname']: 'news'});
  rows.set('did:ad:choice', {[P + 'isA']: [TAG], [P + 'parent']: 'did:ad:column', [P + 'shortname']: 'done'});
  const one = await bookmarks.create({url: 'https://a.example/', title: 'A', tags: ['news', 'done', 'To read']});
  const two = await bookmarks.create({url: 'https://b.example/', title: 'B', tags: ['To read']});
  const [news, done, toRead] = rows.get(one)[P + 'tags'];
  assert.equal(news, 'did:ad:mine');
  assert.notEqual(done, 'did:ad:choice');
  assert.deepEqual(rows.get(two)[P + 'tags'], [toRead]);
  assert.deepEqual([rows.get(toRead)[P + 'shortname'], rows.get(toRead)[P + 'name']], ['to-read', 'To read']);
  rows.get(one)[P + 'tags'].push('did:ad:gone');
  await bookmarks.update(one, {tags: ['news', '日本']});
  const after = rows.get(one)[P + 'tags'];
  assert.deepEqual(after.slice(0, 2), ['did:ad:mine', 'did:ad:gone']);
  assert.equal(rows.get(after[2])[P + 'shortname'], 'u65e5-u672c');
  await assert.rejects(bookmarks.create({...page, updatedAt: '2020-01-01T00:00:00Z'}), /no place for "updatedAt"/);
});
