// SPDX-License-Identifier: MIT
/** Records as the modules write them, made with the modules themselves where that is possible. */
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import * as N3 from 'n3';
import {createNativeBookmarks} from '../../bookmarks/native/src/index.js';
import {createNativeContacts} from '../../contacts/native/src/index.js';
import {createNativeFlashcards} from '../../flashcards/native/src/index.js';
import {createNativeMovies} from '../../movies/native.js';
import {createNativeRecipes} from '../../recipes/native.js';
import {nativeNotes} from '../../notes/native.js';
import {createBackends} from '../../native/test/backends.js';
import {parse} from './validate.js';

const {solidServer, lwsServer, POD, WEB_ID} = createBackends(N3);
const repository = new URL('../../', import.meta.url);
export const read = path => readFile(new URL(path, repository), 'utf8');

/** The calendar and the tasks import packages by name, which are installed here and not there. */
registerHooks({
  resolve(specifier, context, next) {
    const inModules = context.parentURL?.startsWith(repository.href) && !context.parentURL.includes('node_modules');
    if (inModules && /^[a-z]/.test(specifier) && !specifier.startsWith('node:')) return next(specifier, {...context, parentURL: import.meta.url});
    if (inModules && context.parentURL.endsWith('.ts') && specifier.endsWith('.js')) return next(specifier.replace(/js$/, 'ts'), context);
    return next(specifier, context);
  }
});
const {nativeCalendar} = await import('../../calendar/vanilla/src/index.js');
const {addIssue, addComment} = await import('../../tasks/vanilla/src/tasks.ts');
const {solidKanbanBoard} = await import('../../tasks/vanilla/src/solid-kanban.ts');

const servers = {
  solid: () => { const server = solidServer(); return {files: server.files, connection: {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}}; },
  lws: () => { const server = lwsServer(); return {files: server.files, connection: {backend: 'lws', fetch: server.fetch, root: server.root}}; }
};
const statements = (files, id) => { const address = id.split('#')[0]; return parse(files.get(address).body, address); };
const time = '2026-01-02T03:04:05.000Z';

/** The smallest record and one with everything, for each module that writes the own format of a storage. */
const inputs = {
  Bookmark: [connection => createNativeBookmarks(N3)(connection),
    {url: 'https://example.com/'}, {url: 'https://example.com/a?x=1#y', title: 'An "example"', description: 'One\nTwo', tags: ['To read', 'https://example.org/topic']}],
  Contact: [connection => createNativeContacts(N3)(connection),
    {name: 'Bob'}, {name: 'Ada', emails: [{value: 'ada@example.com'}], phoneNumbers: [{value: '+31 6 12'}],
      webIds: [{value: 'https://ada.example/card#me'}], organization: 'ACME', role: 'Lead', note: 'Likes "tea"'}],
  Note: [connection => nativeNotes(connection, {N3}),
    {content: ''}, {content: '# Shopping\nMilk', mimeType: 'text/markdown', created: time, lastEdited: 1767400000000}],
  Recipe: [connection => createNativeRecipes(N3)(connection),
    {title: 'Water'}, {title: 'Soup', description: 'Warm', ingredients: ['Water', 'Salt'], instructions: ['Boil', 'Serve'], yield: '4',
      prepTime: 'PT5M', cookTime: 'PT1H', image: 'https://example.com/soup.png'}],
  Movie: [connection => createNativeMovies(N3)(connection),
    {name: 'Ran'}, {name: 'Metropolis', published: '1927-02-06', image: 'https://example.com/poster.jpg',
      sameAs: ['https://www.imdb.com/title/tt0017136'], watched: [{startTime: time, endTime: time}]}],
  Event: [connection => nativeCalendar(connection, {timeZone: 'Europe/Amsterdam'}),
    {uid: 'holiday', start: {value: '2026-12-25'}}, {uid: 'meeting', title: 'Planning', location: 'Utrecht',
      start: {value: '2026-11-24T09:00:00', timezone: 'Europe/Amsterdam'}, end: {value: '2026-11-24T10:30:00', timezone: 'Europe/Amsterdam'}}]
};

/** Turtle that a test of another module expects to be written. */
async function expected(path, id) {
  const text = await read(path);
  const blocks = [...text.matchAll(/solid:inserts \{([^}]*)\}/g)].map(([, block]) => parse(block));
  const quads = blocks.find(block => block.some(({subject}) => subject.value === id));
  if (!quads) throw Error(path + ' does not write ' + id);
  return quads;
}

export async function writtenRecords() {
  const records = [];
  const add = (type, by, quads, id) => records.push({type, by, quads, id});
  for (const [backend, make] of Object.entries(servers)) {
    for (const [type, [open, ...examples]] of Object.entries(inputs)) {
      for (const [index, example] of examples.entries()) {
        const {files, connection} = make(), store = open(connection), id = await store.create(example);
        const by = `${type} ${index ? 'with everything' : 'with little'} on ${backend}`;
        add(type, by, statements(files, id), id);
      }
    }
    const {files, connection} = make(), flashcards = createNativeFlashcards(N3)(connection);
    const deck = await flashcards.decks.create({title: {en: 'Greetings'}, description: {nl: 'Groeten'}, studyDirection: 'bidirectional'});
    const card = await flashcards.cards(deck).create({front: {en: 'Hello', nl: 'Hallo'}, back: {fr: 'Bonjour'}, backNote: {en: 'In the morning'}});
    add('Deck', 'deck on ' + backend, statements(files, deck), deck);
    add('Card', 'card on ' + backend, statements(files, card), card);
  }

  const pod = 'https://pod.test/alice/', contacts = 'contacts/src/rdflib/_integration-tests/';
  for (const [type, path, id] of [
    ['Bookmark', 'bookmarks/rdflib/src/module/_integration-tests/create-bookmark.integration.spec.ts', pod + 'bookmarks/70501305#it'],
    ['AddressBook', contacts + 'create-address-book.integration.spec.ts', pod + 'n528gSMwTN/index.ttl#this'],
    ['Contact', contacts + 'create-new-contact.integration.spec.ts', pod + 'contacts/Person/82dfdfc0/index.ttl#this'],
    ['ContactGroup', contacts + 'create-new-group.integration.spec.ts', pod + 'contacts/Group/b4e9fd85/index.ttl#this'],
    ['Chat', 'chats/rdflib/src/module/_integration-tests/create-chat.integration.spec.ts', pod + 'chats/abc123/index.ttl#this'],
    ['ChatMessage', 'chats/rdflib/src/module/_integration-tests/post-message.integration.spec.ts', pod + 'chats/abc123/2024/07/30/chat.ttl#8c615b']
  ]) add(type, type + ' in ' + path, await expected(path, id), id);

  const state = {tracker: {stateUri: pod + 'tasks/state.ttl', indexUri: pod + 'tasks/index.ttl#this'}, issues: {}};
  let body;
  const patch = async (url, options) => { body = options.body; return new Response(null, {status: 205}); };
  const inserted = () => parse(body.slice(body.indexOf('solid:inserts {') + 15, body.lastIndexOf('}')));
  const issue = await addIssue(state, {title: 'Use "Solid"', description: 'With care'}, patch);
  add('Issue', 'addIssue', inserted(), issue);
  const comment = await addComment(state, {issueUri: issue, author: WEB_ID, text: 'Yes'}, patch);
  add('ChatMessage', 'addComment', inserted(), comment);
  return records;
}
export {solidKanbanBoard, solidServer, POD, WEB_ID};
