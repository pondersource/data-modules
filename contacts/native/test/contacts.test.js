// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as N3 from 'n3';
import {createNativeContacts} from '../src/index.js';
import {createBackends} from '../../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);
const nativeContacts = createNativeContacts(N3);
const VCARD = 'http://www.w3.org/2006/vcard/ns#', SOLID = 'http://www.w3.org/ns/solid/terms#';
const ada = {name: 'Ada', emails: [{value: 'ada@example.com'}], phoneNumbers: [{value: '+31 6 100% 12'}],
  webIds: [{value: 'https://ada.example/card#me'}], organization: 'ACME', role: 'Lead', note: 'Likes "tea"'};

/** The address books in the Pod that the other contacts module is tested with, made with SolidOS. */
const alice = new URL('../../dev-server/initial-data/alice/', import.meta.url);
const files = {};
for (const folder of ['my-contacts/', 'public-contacts/']) {
  for (const name of await readdir(new URL(folder, alice), {recursive: true})) {
    if (name.endsWith('.ttl')) files[folder + name] = (await readFile(new URL(folder + name, alice), 'utf8')).replaceAll('http://localhost:3000/alice/', POD);
  }
}
const register = book => `<#book> a <${SOLID}TypeRegistration> ; <${SOLID}forClass> <${VCARD}AddressBook> ; <${SOLID}instance> <${POD}${book}index.ttl#this> .`;
function pod(books = ['my-contacts/']) {
  const server = solidServer({...files, 'settings/index.ttl': books.map(register).join('\n')});
  return {server, contacts: nativeContacts({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID})};
}
const jennifer = POD + 'my-contacts/Person/ce50941f-1e07-4951-bdd7-7ced287ca976/index.ttl#this';
const molly = POD + 'public-contacts/Person/1973dcec-e71c-476c-87db-0d3332291214/index.ttl#this';
const mentions = (server, text) => [...server.files].filter(([, file]) => file.body.includes(text)).map(([address]) => address.slice(POD.length)).sort();

const connections = {
  solid: () => { const server = solidServer(); return {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}; },
  lws: () => { const server = lwsServer(); return {backend: 'lws', fetch: server.fetch, root: server.root}; },
  nextgraph: () => { const {ng, session} = nextgraphEngine(); return {backend: 'nextgraph', ng, session}; }
};
const texts = items => items.map(item => item.value).sort();

for (const [backend, connect] of Object.entries(connections)) {
  test('contacts can be made, listed, changed and deleted in the own format of ' + backend, async () => {
    const contacts = nativeContacts(connect()), id = await contacts.create(ada), other = await contacts.create({name: 'Bob'});
    const all = await contacts.getAll(), {emails, phoneNumbers, webIds, ...rest} = all[id];
    assert.deepEqual(Object.keys(all).sort(), [id, other].sort());
    assert.deepEqual(rest, {name: 'Ada', organization: 'ACME', role: 'Lead', note: 'Likes "tea"'});
    assert.deepEqual([texts(emails), texts(phoneNumbers), texts(webIds)], [['ada@example.com'], ['+31 6 100% 12'], ['https://ada.example/card#me']]);
    const changed = await contacts.update(id, {name: 'Ada L', emails: [{...emails[0], value: 'ada@work.example'}, {value: 'ada@home.example'}], phoneNumbers: []});
    assert.deepEqual([changed.name, texts(changed.emails), changed.phoneNumbers], ['Ada L', ['ada@home.example', 'ada@work.example'], []]);
    assert.ok(changed.emails.some(item => item.id === emails[0].id && item.value === 'ada@work.example'));
    await contacts.delete(id);
    assert.deepEqual(Object.keys(await contacts.getAll()), [other]);
    await assert.rejects(contacts.create({name: ''}), /name/);
    await assert.rejects(contacts.create({name: 'Eve', emails: ['eve@example.com']}), /list of \{value\}/);
  });
}

test('a first contact makes one address book, which other Solid apps can find', async () => {
  const {fetch, files: made} = solidServer(), connection = {backend: 'solid', fetch, root: POD, webId: WEB_ID};
  await nativeContacts(connection).create(ada);
  const id = await nativeContacts(connection).create({name: 'Bob'});
  assert.deepEqual([...made.keys()].filter(address => !address.includes('/Person/')).map(address => address.slice(POD.length)).sort(),
    ['contacts/groups.ttl', 'contacts/index.ttl', 'contacts/people.ttl', 'profile/card', 'settings/index.ttl']);
  assert.match(made.get(POD + 'settings/index.ttl').body, /instance> <https:\/\/pod\.example\/contacts\/index\.ttl#this>/);
  assert.match(id, /^https:\/\/pod\.example\/contacts\/Person\/[^/]+\/index\.ttl#this$/);
  const without = {backend: 'solid', fetch: solidServer().fetch, root: POD};
  await nativeContacts(without).create(ada);
  assert.equal(Object.keys(await nativeContacts(without).getAll()).length, 1, 'also found without a type index');
});

test('contacts of SolidOS are read from every registered address book', async () => {
  const {contacts} = pod(['my-contacts/', 'public-contacts/']), all = await contacts.getAll();
  assert.equal(Object.keys(all).length, 9);
  assert.deepEqual(all[jennifer], {name: 'Jennifer B. Simpson', emails: [], phoneNumbers: [], webIds: [], organization: 'ACME', role: 'Team Lead'});
  assert.deepEqual([texts(all[molly].emails), texts(all[molly].phoneNumbers)],
    [['molly.braaten@gov.test', 'molly.braaten@home.test'], ['+0987654321', '+1234567890']]);
});

test('a new name also goes to the lists and groups of the address book', async () => {
  const {server, contacts} = pod();
  await contacts.update(jennifer, {name: 'Jenny'});
  assert.deepEqual(mentions(server, 'Jennifer'), []);
  assert.deepEqual(mentions(server, 'Jenny'), ['my-contacts/Group/colleagues.ttl', 'my-contacts/Group/friends.ttl',
    'my-contacts/Person/ce50941f-1e07-4951-bdd7-7ced287ca976/index.ttl', 'my-contacts/people.ttl']);
  assert.ok(mentions(server, 'Mark C. Joseph').includes('my-contacts/people.ttl'), 'the other contacts stay in the list');
});

test('a change keeps the kind of an email address and leaves the lists alone', async () => {
  const {server, contacts} = pod(['public-contacts/']), {emails} = await contacts.get(molly);
  await contacts.update(molly, {emails: emails.filter(item => item.value.includes('home'))});
  const {body} = server.files.get(molly.split('#')[0]);
  assert.match(body, /#id1702500031124> <[^>]*type> <[^>]*#Home>/);
  assert.doesNotMatch(body, /id1702497197769/, 'a removed address goes with its kind');
  assert.deepEqual(server.requests.filter(item => item.method === 'PUT').map(item => item.address), [molly.split('#')[0]]);
});

test('a deleted contact also leaves the lists and groups', async () => {
  const {server, contacts} = pod(), friends = POD + 'my-contacts/Group/friends.ttl';
  // SolidOS can name a member of a group by WebID.
  server.put(friends, files['my-contacts/Group/friends.ttl'].replace('hasMember> ', `hasMember> <https://jenny.example/#me>, `) +
    `\n<https://jenny.example/#me> <http://www.w3.org/2002/07/owl#sameAs> <${jennifer}> .`);
  await contacts.delete(jennifer);
  assert.deepEqual(mentions(server, 'ce50941f'), []);
  assert.deepEqual(mentions(server, 'jenny.example'), []);
  assert.equal(server.files.get(friends).body.match(/hasMember/g).length, 2);
  assert.equal(Object.keys(await contacts.getAll()).length, 6);
});

test('a list that changes at the same time is read again', async () => {
  const {server, contacts} = pod(), people = POD + 'my-contacts/people.ttl';
  let raced = false;
  const racing = nativeContacts({backend: 'solid', root: POD, webId: WEB_ID, fetch: async (address, init) => {
    if (init?.method === 'PUT' && address === people && !raced) {
      raced = true;
      server.put(people, server.files.get(people).body + `<${POD}my-contacts/Person/new/index.ttl#this> <${VCARD}inAddressBook> <${POD}my-contacts/index.ttl#this> .`);
    }
    return server.fetch(address, init);
  }});
  const id = await racing.create(ada);
  assert.equal((await contacts.get(id)).name, 'Ada');
  assert.ok(server.files.get(people).body.includes('Person/new/'));
  assert.ok(server.files.get(people).body.includes(id));
});

test('a new contact never goes to a public address book', async () => {
  const server = solidServer({...files, 'public.ttl': register('public-contacts/'),
    'profile/card': `<#me> <${SOLID}publicTypeIndex> <${POD}public.ttl> ; <${SOLID}privateTypeIndex> <${POD}settings/index.ttl> .`});
  const open = container => nativeContacts({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID, ...(container ? {container: POD + container} : {})});
  assert.ok((await open().create(ada)).startsWith(POD + 'contacts/'));
  const own = solidServer({...files, 'public.ttl': register('public-contacts/'), 'profile/card': `<#me> <${SOLID}publicTypeIndex> <${POD}public.ttl> .`});
  await assert.rejects(nativeContacts({backend: 'solid', fetch: own.fetch, root: POD, webId: WEB_ID, container: POD + 'public-contacts/'}).create(ada), /public one/);
});

test('email addresses without an address of their own can be read, kept and removed', async () => {
  const {server, contacts} = pod(), address = jennifer.split('#')[0];
  server.put(address, `<#this> a <${VCARD}Individual> ; <${VCARD}fn> "Jennifer" ;
    <${VCARD}hasEmail> <mailto:a@example.com>, [a <${VCARD}Work> ; <${VCARD}value> <mailto:b@example.com>] ; <${VCARD}hasTelephone> <#broken> .`);
  const {emails, phoneNumbers} = await contacts.get(jennifer);
  assert.deepEqual([emails, phoneNumbers], [[{value: 'a@example.com'}, {value: 'b@example.com'}], []]);
  await contacts.update(jennifer, {emails: [emails[1]]});
  const {body} = server.files.get(address);
  assert.match(body, /#Work/);
  assert.match(body, /#broken/, 'a number that can not be shown does not go away unseen');
  assert.doesNotMatch(body, /a@example/);
});

test('a WebID is kept as SolidOS does it, next to other web pages', async () => {
  const {server, contacts} = pod(), address = jennifer.split('#')[0];
  server.put(address, `<#this> a <${VCARD}Individual> ; <${VCARD}fn> "Jennifer" ; <${VCARD}url> <https://jenny.example/>, <#home>,
    [a <${VCARD}WebID> ; <${VCARD}value> "https://jenny.example/#me"], [a <${VCARD}WebId> ; <${VCARD}value> <https://old.example/#me>] . <#home> a <${VCARD}Home> ; <${VCARD}value> <https://home.example/> .`);
  const {webIds} = await contacts.get(jennifer);
  assert.deepEqual(webIds, [{value: 'https://jenny.example/#me'}, {value: 'https://old.example/#me'}]);
  const changed = await contacts.update(jennifer, {webIds: [...webIds, {value: 'https://new.example/#me'}]});
  assert.deepEqual(texts(changed.webIds), ['https://jenny.example/#me', 'https://new.example/#me', 'https://old.example/#me']);
  const [, node] = /<([^>]*)> <[^>]*#value> "https:\/\/new\.example\/#me"/.exec(server.files.get(address).body);
  assert.ok(server.files.get(address).body.includes(`<${node}> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <${VCARD}WebID>`));
  await contacts.update(jennifer, {webIds: []});
  const {body} = server.files.get(address);
  assert.match(body, /<https:\/\/jenny\.example\/>/);
  assert.match(body, /home\.example/);
  assert.doesNotMatch(body, /#me|#WebI/);
});

test('Atomic says that it has no type for contacts', () => {
  assert.throws(() => nativeContacts({backend: 'atomic', store: atomicStore().store}), /no published type/);
});
