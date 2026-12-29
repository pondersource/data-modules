// SPDX-License-Identifier: MIT
/** Data that other apps made, from the tests of the modules, and what a module makes in a format of its own. */
import {readdir} from 'node:fs/promises';
import jsonld from 'jsonld';
import {parse} from './validate.js';
import {POD, read, solidKanbanBoard} from './records.js';

const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type', WF = 'http://www.w3.org/2005/01/wf/flow#';
const VCARD = 'http://www.w3.org/2006/vcard/ns#', BASE = 'https://pod.test/';
const classes = {
  Bookmark: ['http://www.w3.org/2002/01/bookmark#Bookmark'], Contact: [VCARD + 'Individual'], ContactGroup: [VCARD + 'Group'],
  AddressBook: [VCARD + 'AddressBook'], Chat: ['http://www.w3.org/ns/pim/meeting#LongChat'], Recipe: ['https://schema.org/Recipe'],
  Movie: ['https://schema.org/Movie'], Task: ['http://www.w3.org/2002/12/cal/ical#Vtodo']
};

async function documents(folder) {
  const names = await readdir(new URL('../../' + folder, import.meta.url), {recursive: true});
  return names.filter(name => name.endsWith('.ttl')).sort().map(name => folder + name);
}

export async function otherRecords() {
  const records = [], paths = ['recipes/test/fixtures/ramen.ttl', 'movies/test/fixtures/metropolis.ttl',
    'bookmarks/vanilla/test/unit/fixtures/bookmark-formats.ttl', 'bookmarks/soukai/test/fixtures/bing.ttl', 'bookmarks/soukai/test/fixtures/google.ttl',
    ...await documents('contacts/dev-server/initial-data/alice/'), ...await documents('chats/dev-server/initial-data/'),
    ...await documents('chats/ldo/test/configs/template/base/')];
  for (const path of paths) {
    const quads = parse(await read(path), BASE + path);
    for (const [type, types] of Object.entries(classes)) {
      for (const {subject} of quads.filter(({predicate, object}) => predicate.value === RDF_TYPE && types.includes(object.value))) {
        records.push({type, by: `${type} ${subject.value.split('#')[1]} in ${path}`, quads, id: subject.value});
      }
    }
    for (const {object} of quads.filter(({predicate}) => predicate.value === WF + 'message')) {
      records.push({type: 'ChatMessage', by: `message ${object.value.split('#')[1]} in ${path}`, quads, id: object.value});
    }
  }
  const [, focus] = /const body = `([^`]*)`/.exec(await read('tasks/vanilla/tests/solidfocus.test.mjs'));
  records.push({type: 'Task', by: 'task of SolidFocus', quads: parse(focus, BASE + 'one'), id: BASE + 'one#it'});
  return records;
}

/** A column and its card as the module writes them, on a small server for JSON-LD. */
export async function column() {
  const container = POD + 'public/tracker/', files = new Map();
  const fetch = async (address, {method = 'GET', body} = {}) => {
    const url = String(address).split('#')[0];
    if (method === 'PUT') { files.set(url, body); return new Response(null, {status: 201}); }
    if (url === container) {
      return new Response([...files.keys()].map(file => `<> <http://www.w3.org/ns/ldp#contains> <${file}> .`).join('\n'), {headers: {'Content-Type': 'text/turtle'}});
    }
    return files.has(url) ? new Response(files.get(url), {headers: {'Content-Type': 'application/ld+json', ETag: '"1"'}}) : new Response(null, {status: 404});
  };
  const board = solidKanbanBoard({fetch, container});
  await board.addTask({title: 'First', column: await board.addColumn('To do'), description: 'Notes', dueDate: '2027-01-15'});
  const [[address, body]] = files;
  return {quads: parse(await jsonld.toRDF(JSON.parse(body), {base: address, format: 'application/n-quads'})), id: address + '#this'};
}
