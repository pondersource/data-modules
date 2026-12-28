// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as N3 from 'n3';
import SHACLValidator from 'rdf-validate-shacl';
import {createNativeFlashcards} from '../src/index.js';
import {createBackends} from '../../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);
const nativeFlashcards = createNativeFlashcards(N3);
const SM = 'https://solid-memo.com/ns/vocab/v1.ttl#', SOLID = 'http://www.w3.org/ns/solid/terms#', FOLDER = POD + 'solid-memo/main/';
const solid = (server, options) => ({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID, ...options});
const connections = {
  solid: () => solid(solidServer()),
  lws: () => { const server = lwsServer(); return {backend: 'lws', fetch: server.fetch, root: server.root}; },
  nextgraph: () => { const {ng, session} = nextgraphEngine(); return {backend: 'nextgraph', ng, session}; }
};
const hello = {front: {en: 'Hello', nl: 'Hallo'}, back: {fr: 'Bonjour'}, backNote: {en: 'In the morning'}};
const parse = (text, baseIRI) => new N3.Parser({baseIRI}).parse(text);

/** Checks a subject with the shape that Solid Memo checks it with. */
async function assertShape(path, name, id, text) {
  const file = new URL('../../shapes/' + path, import.meta.url);
  const shapes = new N3.Store(parse(await readFile(file, 'utf8')));
  shapes.addQuad(N3.DataFactory.namedNode('https://solid-memo.com/ns/shapes/' + path + name), N3.DataFactory.namedNode('http://www.w3.org/ns/shacl#targetNode'), N3.DataFactory.namedNode(id));
  const report = await new SHACLValidator(shapes).validate(new N3.Store(parse(text, id.split('#')[0])));
  assert.ok(report.conforms, report.results.map(result => result.path?.value + ' ' + result.message.map(term => term.value).join()).join('\n'));
}

for (const [backend, connect] of Object.entries(connections)) {
  test('decks and cards can be made, listed, changed and deleted in the own format of ' + backend, async () => {
    const {decks, cards} = nativeFlashcards(connect());
    const id = await decks.create({title: {en: 'Greetings'}}), other = await decks.create({title: {nl: 'Dieren'}, description: {nl: 'Over dieren'}, studyDirection: 'bidirectional'});
    const all = await decks.getAll(), {createdAt, ...deck} = all[id];
    assert.deepEqual(deck, {title: {en: 'Greetings'}, description: {en: 'Flashcards: Greetings.'}, studyDirection: 'front-to-back'});
    assert.ok(createdAt);
    assert.equal(all[other].studyDirection, 'bidirectional');
    const greetings = cards(id), [first, second] = await Promise.all([greetings.create(hello), greetings.create({front: {und: '1 + 1'}, back: {und: '2'}, frontImage: 'https://example.com/sum.png'})]);
    const {createdAt: made, ...card} = (await greetings.getAll())[first];
    assert.deepEqual(card, hello);
    assert.ok(made);
    assert.deepEqual(Object.keys(await greetings.getAll()).sort(), [first, second].sort(), 'cards that are added at once do not undo each other');
    const changed = await greetings.update(first, {front: {en: 'Good morning', de: 'Guten Morgen'}, backNote: undefined, retired: true, textFormat: 'markdown'});
    assert.deepEqual([changed.front, changed.backNote, changed.retired, changed.textFormat], [{en: 'Good morning', de: 'Guten Morgen'}, undefined, true, 'markdown']);
    assert.equal((await greetings.update(first, {retired: false})).retired, undefined);
    await greetings.delete(second);
    assert.deepEqual(Object.keys(await greetings.getAll()), [first]);
    assert.deepEqual((await decks.update(id, {title: {en: 'Hi'}})).title, {en: 'Hi'});
    assert.equal(Object.keys(await greetings.getAll()).length, 1);
    await decks.delete(id);
    assert.deepEqual(Object.keys(await decks.getAll()), [other]);
    await assert.rejects(decks.create({title: {}}), /needs a text/);
    await assert.rejects(decks.create({title: 'Hi'}), /each language/);
    await assert.rejects(decks.create({title: {en: 'Hi'}, studyDirection: 'up'}), /Choose one of/);
    const animals = cards(other);
    await assert.rejects(animals.create({front: {en: 'Dog'}}), /back of a card needs a text/);
    await assert.rejects(animals.create({front: {en: 'Dog', und: 'Dog'}, back: {en: 'x'}}), /one text without any/);
    await assert.rejects(animals.create({front: {en: 'x'.repeat(20000)}, back: {en: 'x'}}), /too long/);
    assert.deepEqual(await animals.getAll(), {});
  });
}

test('what is written fits the shapes of Solid Memo', async () => {
  const server = solidServer(), {decks, cards} = nativeFlashcards(solid(server)), id = await decks.create({title: {en: 'Greetings'}});
  const card = await cards(id).create({...hello, frontImage: 'https://example.com/a.png', textFormat: 'markdown', retired: true});
  await decks.update(id, {studyDirection: 'bidirectional'});
  const body = address => server.files.get(address.split('#')[0]).body;
  await assertShape('deck/v6.ttl', '#inPod', id, body(id));
  await assertShape('card/v7.ttl', '#shape', card, body(card));
  assert.deepEqual([...server.files.keys()].map(address => address.slice(POD.length)).filter(path => path.startsWith('solid-memo')).sort(),
    ['solid-memo/main/catalog.ttl', 'solid-memo/main/decks/' + id.split('#')[1] + '.ttl', 'solid-memo/main/meta.ttl']);
  assert.ok(body(card).includes(`isPartOf> <${id}>`), 'without this, Solid Memo does not write to the document');
  assert.ok(server.files.get(POD + 'settings/index.ttl').body.includes(`instanceContainer> <${FOLDER}>`));
  const lws = lwsServer(), native = nativeFlashcards({backend: 'lws', fetch: lws.fetch, root: lws.root});
  const deck = await native.decks.create({title: {en: 'Greetings'}}), one = await native.cards(deck).create(hello);
  await assertShape('deck/v6.ttl', '#inPod', deck, lws.files.get(deck.split('#')[0]).body);
  await assertShape('card/v7.ttl', '#shape', one, lws.files.get(deck.split('#')[0]).body);
});

/** A small collection as Solid Memo lays it out, in a folder of the person's choice. */
const HOME = POD + 'study/', DECK = HOME + 'catalog.ttl#deck-1';
const prefixes = `@prefix sm: <${SM}> . @prefix dcterms: <http://purl.org/dc/terms/> . @prefix dcat: <http://www.w3.org/ns/dcat#> .
  @prefix foaf: <http://xmlns.com/foaf/0.1/> . @prefix schema: <https://schema.org/> .\n`;
const memo = {
  'settings/index.ttl': `<#1> a <${SOLID}TypeRegistration> ; <${SOLID}forClass> <${SM}Instance> ; <${SOLID}instanceContainer> <${HOME}> .`,
  'study/catalog.ttl': prefixes + `<#catalog> a dcat:Catalog ; dcterms:title "Study" ; dcat:dataset <#deck-1>, <https://other.example/data> .
    <#deck-1> a sm:Deck, dcat:Dataset ; sm:formatVersion 6 ; dcterms:title "Birds"@en ; dcterms:description "Birds"@en ; sm:studyDirection sm:frontToBack ;
      dcterms:creator <#agent-ann> ; dcat:distribution <#deck-1-cards> ; sm:cardsDocument <decks/deck-1.ttl> ; sm:reviewsDocument <reviews/deck-1.ttl> ; sm:deckNewCardsPerDay 5 .
    <#deck-1-cards> a dcat:Distribution . <#agent-ann> a foaf:Agent ; foaf:name "Ann" .
    <#group-1> a sm:DeckGroup, dcat:Catalog ; dcat:dataset <#deck-1> .`,
  'study/decks/deck-1.ttl': prefixes + `<> dcterms:isPartOf <${DECK}> .
    <#card-1> a sm:Card ; sm:formatVersion 7 ; sm:front "Robin"@en-GB ; sm:back "Roodborst"@nl ; sm:distractor <#wrong-1> ; dcterms:subject <https://www.wikidata.org/entity/Q25334> .
    <#wrong-1> a sm:Distractor, schema:Answer ; sm:distractorText "Merel"@nl .
    <#card-2> a sm:Card ; sm:formatVersion 4 ; sm:front "Wren" ; sm:back "Winterkoning" .
    <#card-3> a sm:Card ; sm:formatVersion 8 ; sm:front "Owl"@en ; sm:back "Uil"@nl .`,
  'study/reviews/deck-1.ttl': prefixes + `<> dcterms:isPartOf <${DECK}> .
    <#card-1> a sm:ReviewState . <#card-1@back-to-front> a sm:ReviewState . <#card-2> a sm:ReviewState .
    <#state-7> a sm:ReviewState ; sm:reviewOf <../decks/deck-1.ttl#card-1> ; sm:scheduler sm:fsrs6 .
    <#other> a sm:ReviewState ; sm:reviewOf <../decks/deck-1.ttl#card-1> ; sm:scheduler <https://other.example/scheduler> .`
};
function study(files = {}) {
  const server = solidServer({...memo, ...files}), native = nativeFlashcards(solid(server));
  return {server, native, cards: native.cards(DECK), body: path => server.files.get(HOME + path)?.body};
}
const card = number => HOME + 'decks/deck-1.ttl#card-' + number;

test('a deck of Solid Memo is read and changed where it is', async () => {
  const {server, native, cards, body} = study();
  assert.deepEqual((await native.decks.getAll())[DECK].title, {en: 'Birds'});
  assert.deepEqual((await cards.getAll())[card(1)].back, {nl: 'Roodborst'});
  await cards.update(card(1), {back: {nl: 'Roodborstje'}});
  await native.decks.update(DECK, {title: {en: 'Garden birds'}});
  const left = (path, base) => { const after = new N3.Store(parse(body(path), HOME + path)); return parse(memo['study/' + path], HOME + path).filter(quad => !after.has(quad)).map(quad => quad.object.value); };
  assert.deepEqual(left('decks/deck-1.ttl'), ['Roodborst']);
  assert.deepEqual(left('catalog.ttl'), ['Birds']);
  const made = await native.decks.create({title: {en: 'Trees'}});
  assert.ok(made.startsWith(HOME), 'a new deck goes to the same collection');
  assert.ok(body('catalog.ttl').includes(`#catalog> <http://www.w3.org/ns/dcat#dataset> <${made}>`));
  assert.ok(![...server.files.keys()].some(address => address.startsWith(FOLDER)));
});

test('a deleted card takes its wrong answers and progress along, and not the work of another scheduler', async () => {
  const {cards, body} = study();
  await cards.delete(card(1));
  assert.doesNotMatch(body('decks/deck-1.ttl'), /card-1>|Merel/);
  assert.match(body('decks/deck-1.ttl'), /Winterkoning/);
  assert.deepEqual(parse(body('reviews/deck-1.ttl')).filter(quad => quad.object.value === SM + 'ReviewState').map(quad => quad.subject.value.split('#')[1]).sort(), ['card-2', 'other']);
});

test('a card of an older or newer format is read, not changed', async () => {
  const {cards} = study();
  assert.deepEqual((await cards.get(card(2))).front, {und: 'Wren'});
  await assert.rejects(cards.update(card(2), {front: {en: 'x'}}), /older format/);
  await assert.rejects(cards.update(card(3), {front: {en: 'x'}}), /newer version/);
  await assert.rejects(cards.delete(card(3)), /newer version/);
});

test('a deleted deck takes its documents and entry along and leaves the others', async () => {
  const {native, body} = study();
  await native.decks.delete(DECK);
  assert.deepEqual([body('decks/deck-1.ttl'), body('reviews/deck-1.ttl')], [undefined, undefined]);
  assert.doesNotMatch(body('catalog.ttl'), /deck-1|agent-ann/);
  assert.match(body('catalog.ttl'), /other\.example\/data/);
  const mixed = study({'study/reviews/deck-1.ttl': memo['study/reviews/deck-1.ttl'] + '<#note> <https://schema.org/text> "Mine" .'});
  await assert.rejects(mixed.native.decks.delete(DECK), /other data/);
  assert.ok(mixed.body('decks/deck-1.ttl') && mixed.body('catalog.ttl').includes('deck-1'), 'nothing is deleted then');
});

test('a document that is not known to be of the deck is not changed', async () => {
  const cards = memo['study/decks/deck-1.ttl'], entry = memo['study/catalog.ttl'];
  const taken = study({'study/decks/deck-1.ttl': cards.replace('#deck-1>', '#deck-2>')});
  await assert.rejects(taken.cards.create(hello), /does not say that it belongs/);
  const elsewhere = study({'study/catalog.ttl': entry.replace('<decks/deck-1.ttl>', '<../elsewhere.ttl>'), 'elsewhere.ttl': cards.replace(`<> dcterms:isPartOf <${DECK}> .`, '')});
  await assert.rejects(elsewhere.cards.create(hello), /does not say that it belongs/);
  assert.equal(Object.keys(await elsewhere.cards.getAll()).length, 3, 'but it can be read');
});

test('a change at the same time in another app is kept', async () => {
  const server = solidServer(memo), address = HOME + 'decks/deck-1.ttl';
  let raced = false;
  const {cards} = nativeFlashcards(solid({fetch: async (url, init) => {
    if (init?.method === 'PUT' && url === address && !raced) {
      raced = true;
      server.put(address, server.files.get(address).body + `<#card-9> a sm:Card ; sm:formatVersion 7 ; sm:front "Tit"@en ; sm:back "Mees"@nl .`);
    }
    return server.fetch(url, init);
  }}));
  await cards(DECK).create(hello);
  assert.equal(Object.keys(await cards(DECK).getAll()).length, 5);
});

test('every call asks for permission, and Atomic says that it has no type', async () => {
  const asked = [], {decks, cards} = nativeFlashcards(solid(solidServer(memo)), {permission: mode => { asked.push(mode); return mode === 'r'; }});
  await decks.getAll();
  await cards(DECK).getAll();
  await assert.rejects(decks.create({title: {en: 'x'}}), /no permission/);
  await assert.rejects(cards(DECK).create(hello), /no permission/);
  assert.deepEqual(asked, ['r', 'r', 'rw', 'rw']);
  assert.throws(() => nativeFlashcards({backend: 'atomic', store: atomicStore().store}), /no published type/);
});
