// SPDX-License-Identifier: MIT
/**
 * The contacts of a Solid Pod as SolidOS keeps them. Each contact has a document,
 * and the address book has a list with the name of every contact. The groups of
 * the book repeat the names of their members. This keeps them all equal.
 */
import {NativeConflict} from '../../../native/src/index.js';

const VCARD = 'http://www.w3.org/2006/vcard/ns#';
const TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const TITLE = 'http://purl.org/dc/elements/1.1/title';
const SAME_AS = 'http://www.w3.org/2002/07/owl#sameAs';
const ADDRESS_BOOK = VCARD + 'AddressBook';

export function addressBooks(documents, {Parser, Writer, DataFactory}) {
  const {namedNode, literal, quad: statement} = DataFactory;
  const ownBook = documents.folder + 'index.ttl#this';
  const parse = ({address, text}) => new Parser({baseIRI: address, blankNodePrefix: ''}).parse(text);
  const print = quads => new Writer({format: 'N-Quads'}).quadsToString(quads);
  const nameOf = (id, quads) => quads.find(quad => quad.subject.value === id && quad.predicate.value === VCARD + 'fn')?.object.value;

  async function readBook(id) {
    const quads = parse(await documents.read(id));
    if (!quads.some(quad => quad.subject.value === id && quad.predicate.value === TYPE && quad.object.value === ADDRESS_BOOK)) return undefined;
    const objects = name => quads.filter(quad => quad.subject.value === id && quad.predicate.value === VCARD + name).map(quad => quad.object.value);
    return {id, people: objects('nameEmailIndex')[0], groups: objects('groupIndex')[0]};
  }

  /** All address books that can be read. A broken one must not hide the others. */
  async function books() {
    const registered = await documents.instances(ADDRESS_BOOK), found = [];
    for (const id of new Set([...registered.map(item => item.id), ownBook])) {
      try {
        const book = await readBook(id);
        if (book?.people) found.push({...book, isPrivate: !registered.some(item => item.id === id && !item.isPrivate)});
      } catch (error) {
        if (id !== ownBook) console.warn('Skipped the address book ' + id + ': ' + error.message);
      }
    }
    return found;
  }

  async function makeBook() {
    const at = name => documents.folder + name, book = namedNode(ownBook), vcard = name => namedNode(VCARD + name);
    for (const name of ['people.ttl', 'groups.ttl']) {
      // One of these can be left over from an earlier try.
      await documents.add(at(name), '').catch(error => { if (!(error instanceof NativeConflict)) throw error; });
    }
    try {
      await documents.add(at('index.ttl'), print([
        statement(book, namedNode(TYPE), vcard('AddressBook')), statement(book, namedNode(TITLE), literal('Contacts')),
        statement(book, vcard('nameEmailIndex'), namedNode(at('people.ttl'))), statement(book, vcard('groupIndex'), namedNode(at('groups.ttl')))
      ]));
    } catch (error) {
      if (!(error instanceof NativeConflict)) throw error;
      const made = await readBook(ownBook);
      if (!made?.people) throw Error('The Pod has other data where the address book belongs: ' + at('index.ttl'));
      if (!(await books()).some(item => item.id === ownBook && item.isPrivate)) {
        throw Error('The address book ' + ownBook + ' is a public one. Choose another container for new contacts.');
      }
      return made;
    }
    await documents.registerInstance(ADDRESS_BOOK, ownBook)
      .catch(error => console.warn('Saved, but not registered for other apps: ' + error.message));
    return {id: ownBook, people: at('people.ttl'), groups: at('groups.ttl')};
  }

  /** Lists change more often than a contact, so a list that just changed is read again. */
  async function changeList(address, change) {
    for (let attempt = 1; ; attempt++) {
      const document = await documents.read(address), quads = parse(document), next = change(quads);
      if (next === quads) return;
      try { return await documents.replace(document, print(next)); } catch (error) {
        if (!(error instanceof NativeConflict) || attempt === 4) throw error;
      }
    }
  }

  const isMember = (quads, id, {id: book}) =>
    quads.some(quad => quad.subject.value === id && quad.predicate.value === VCARD + 'inAddressBook' && quad.object.value === book);

  /** Changes the lists of names and members in every book that has this contact. */
  async function changeLists(id, change) {
    for (const book of await books()) {
      if (!isMember(parse(await documents.read(book.people)), id, book)) continue;
      const groups = book.groups ? await documents.read(book.groups).then(parse, () => []) : [];
      const lists = groups.filter(quad => quad.subject.value === book.id && quad.predicate.value === VCARD + 'includesGroup')
        .map(quad => quad.object.value.split('#')[0]);
      for (const list of new Set([...lists, book.people])) await changeList(list, change);
    }
  }

  const rename = (id, name) => quads => quads.some(quad => quad.subject.value === id && quad.predicate.value === VCARD + 'fn' && quad.object.value !== name) ?
    quads.map(quad => quad.subject.value === id && quad.predicate.value === VCARD + 'fn' ?
      statement(quad.subject, quad.predicate, literal(name, quad.object.language || undefined), quad.graph) : quad) : quads;

  /** A group can name a member by WebID, with the contact as `sameAs`. */
  const forget = id => quads => {
    const names = new Set([id]);
    for (const quad of quads) {
      if (quad.predicate.value === SAME_AS && quad.object.value === id &&
        !quads.some(other => other.subject.equals(quad.subject) && other.predicate.value === SAME_AS && other.object.value !== id)) names.add(quad.subject.value);
    }
    const left = quads.filter(quad => quad.subject.value !== id && quad.object.value !== id &&
      !(names.has(quad.object.value) && quad.predicate.value === VCARD + 'hasMember'));
    return left.length === quads.length ? quads : left;
  };

  const outOfDate = (what, error) => Error('The contact was ' + what + ', but the lists of the address book still show the old name: ' + error.message, {cause: error});
  const contactIn = ({address, text}) => {
    const quads = parse({address, text});
    const id = quads.find(quad => quad.predicate.value === TYPE && quad.object.value === VCARD + 'Individual')?.subject.value;
    return {id, name: id && nameOf(id, quads)};
  };

  return {
    kind: 'solid',
    read: documents.read,
    async list() {
      const found = [];
      for (const book of await books()) {
        let quads;
        try { quads = parse(await documents.read(book.people)); } catch (error) {
          console.warn('Skipped the address book ' + book.id + ': ' + error.message);
          continue;
        }
        found.push(...quads.filter(quad => isMember([quad], quad.subject.value, book)).map(quad => quad.subject.value.split('#')[0]));
      }
      return [...new Set(found)];
    },
    async create(write) {
      // A contact is private, so it never goes to a public address book by itself.
      const book = (await books()).find(item => item.isPrivate) || await makeBook();
      const address = new URL('Person/' + crypto.randomUUID() + '/index.ttl', book.id).href, text = write(address);
      const {id, name} = contactIn({address, text});
      await documents.add(address, text);
      try {
        await changeList(book.people, quads => [...quads, statement(namedNode(id), namedNode(VCARD + 'inAddressBook'), namedNode(book.id)),
          statement(namedNode(id), namedNode(VCARD + 'fn'), literal(name))]);
      } catch (error) {
        // Nothing would show this contact, so do not leave it behind.
        await documents.remove(await documents.read(address)).catch(() => {});
        throw error;
      }
      return address;
    },
    async replace(document, text) {
      const before = contactIn(document), after = contactIn({...document, text});
      await documents.replace(document, text);
      if (before.name === after.name) return;
      await changeLists(after.id, rename(after.id, after.name)).catch(error => { throw outOfDate('saved', error); });
    },
    async remove(document) {
      const {id} = contactIn(document);
      await documents.remove(document);
      await changeLists(id, forget(id)).catch(error => { throw outOfDate('deleted', error); });
    }
  };
}
