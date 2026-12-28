// SPDX-License-Identifier: MIT
/**
 * One record API for every backend that has a native data format. A data module
 * supplies a codec; the functions here never look at the fields themselves.
 *
 *   get(id), getAll(), create(record) -> id, update(id, changes), delete(id)
 */
const key = term => term.termType + ':' + term.value;

/** Whether deleting the document would delete nothing but this record. */
function holdsOnly(subject, document, Parser) {
  const quads = new Parser({baseIRI: document.address, blankNodePrefix: ''}).parse(document.text);
  if (quads.some(quad => quad.graph.termType !== 'DefaultGraph')) return false;
  const part = term => term.termType === 'BlankNode' ||
    document.ownedPrefix && term.termType === 'NamedNode' && term.value.startsWith(document.ownedPrefix);
  const owned = new Set(['NamedNode:' + subject]);
  // A set also visits the members that are added while it is iterated.
  for (const current of owned) {
    for (const quad of quads) if (key(quad.subject) === current && part(quad.object)) owned.add(key(quad.object));
  }
  return quads.every(quad => owned.has(key(quad.subject)));
}

/**
 * Records in RDF documents. The codec has:
 *   types                      the classes it reads; the first is used for new records
 *   read(text, {baseIRI})      -> [{id, record}]
 *   write(record, {id, text})  -> the full RDF text; `text` is the current document
 */
export function rdfRecords({documents, codec, Parser, onUnreadable = (address, error) =>
  console.warn('Skipped ' + address + ': ' + error.message)}) {
  async function open(id) {
    const document = await documents.read(id);
    const entries = codec.read(document.text, {baseIRI: document.address});
    const entry = entries.find(item => item.id === id) || (!id.includes('#') && entries.length === 1 ? entries[0] : undefined);
    if (!entry) throw Error('This document does not hold the requested record');
    return {document, ...entry};
  }
  return {
    backend: documents.kind,
    async get(id) { return (await open(id)).record; },
    /** One broken or foreign document must not hide the others. */
    async getAll() {
      const result = {};
      for (const address of await documents.list(codec.types)) {
        try {
          const {text} = await documents.read(address);
          for (const {id, record} of codec.read(text, {baseIRI: address})) result[id] = record;
        } catch (error) { onUnreadable(address, error); }
      }
      return result;
    },
    async create(record) {
      const address = await documents.create(id => codec.write(record, {id: id + '#it'}), codec.types[0]);
      return address + '#it';
    },
    async update(id, changes) {
      const current = await open(id);
      const next = {...current.record, ...structuredClone(changes)};
      const text = codec.write(next, {id: current.id, text: current.document.text});
      await documents.replace(current.document, text);
      return codec.read(text, {baseIRI: current.document.address}).find(item => item.id === current.id).record;
    },
    async delete(id) {
      const current = await open(id);
      if (!holdsOnly(current.id, current.document, Parser)) {
        throw Error('This document also contains other data, so it is not deleted');
      }
      await documents.remove(current.document);
    }
  };
}

const PROPERTIES = 'https://atomicdata.dev/properties/';
const IS_A = PROPERTIES + 'isA', PARENT = PROPERTIES + 'parent', CLASSTYPE = PROPERTIES + 'classtype', NAME = PROPERTIES + 'name';
const TABLE = 'https://atomicdata.dev/classes/Table';

/**
 * Records as rows of an Atomic table. `store` is the store that an app inside
 * Atomic gets, or the equal one that rs.js gives: getResource, newResource and
 * query. New rows go to `table`; without one, a table for the class is looked
 * up in `parent`, and made there when the first row is saved. An app inside Atomic
 * can leave out both: it only sees tables that it may use, and makes one of its own. The codec has:
 *   class, title               the published class, and the name for a new table
 *   properties                 every property that the codec may write
 *   read(get, {id})            -> record
 *   write(record)              -> {property: value}, leaving out empty ones
 *   checkChange(property, get) optional; throws when a property may not be changed
 */
export function atomicRecords({store, table, parent, codec, onUnreadable = (address, error) =>
  console.warn('Skipped ' + address + ': ' + error.message)}) {
  const classesOf = resource => resource.get(IS_A) || [];
  const record = resource => codec.read(property => resource.get(property), {id: resource.subject});
  /**
   * `@tomic/lib` tells what happened to a save. `offline` is stored on the
   * device and sent later, but `queued` is not stored at all. Inside an Atomic
   * app, `save()` gives the resource and throws when it fails.
   */
  const check = resource => outcome => {
    if (outcome === 'queued' || outcome === 'failed') throw Error('Atomic did not save ' + resource.subject);
  };
  /** An app gets at most 500 results without pages. Other stores may give everything at once. */
  async function query(property, value) {
    const found = new Set(), pageSize = 100;
    for (let page = 0; ; page++) {
      const subjects = await store.query({property, value, page, pageSize}), before = found.size;
      for (const subject of subjects) found.add(subject);
      if (subjects.length !== pageSize || found.size === before) return found;
    }
  }
  async function open(id) {
    const resource = await store.getResource(id);
    if (resource.error) throw resource.error;
    if (!classesOf(resource).includes(codec.class)) throw Error('This Atomic resource is not a ' + codec.title + ' row');
    return resource;
  }
  async function target() {
    if (table) return table;
    for (const subject of await query(CLASSTYPE, codec.class)) {
      const found = await store.getResource(subject);
      if (!found.error && classesOf(found).includes(TABLE) && (!parent || found.get(PARENT) === parent)) return table = subject;
    }
    const made = await store.newResource({...(parent ? {parent} : {}), isA: [TABLE], propVals: {[NAME]: codec.title, [CLASSTYPE]: codec.class}});
    check(made)(await made.save());
    return table = made.subject;
  }
  // Two first saves at once must not make two tables.
  let finding;
  const findTable = () => finding ||= target().finally(() => { finding = undefined; });
  return {
    backend: 'atomic',
    async get(id) { return record(await open(id)); },
    async getAll() {
      const result = {};
      for (const subject of await query(IS_A, codec.class)) {
        try { result[subject] = record(await open(subject)); } catch (error) { onUnreadable(subject, error); }
      }
      return result;
    },
    async create(value) {
      const propVals = codec.write(value);
      const made = await store.newResource({parent: await findTable(), isA: [codec.class], propVals});
      check(made)(await made.save());
      return made.subject;
    },
    async update(id, changes) {
      const resource = await open(id), before = record(resource);
      const old = codec.write(before), next = codec.write({...before, ...structuredClone(changes)});
      let changed = false;
      // Leave every property alone whose meaning did not change.
      for (const property of codec.properties) {
        if (JSON.stringify(old[property]) === JSON.stringify(next[property])) continue;
        codec.checkChange?.(property, name => resource.get(name));
        changed = true;
        if (next[property] === undefined) await resource.remove(property);
        else await resource.set(property, next[property]);
      }
      if (changed) check(resource)(await resource.save());
      return record(resource);
    },
    async delete(id) { await (await open(id)).destroy(); }
  };
}
