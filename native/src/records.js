// SPDX-License-Identifier: MIT
/**
 * One record API for every backend that has a native data format. A data module
 * supplies a codec; the functions here never look at the fields themselves.
 *
 *   get(id), getAll(), create(record) -> id, update(id, changes), delete(id)
 *
 * `changes` is an object, or a function that gets the record as it is stored now
 * and returns one. `isGone(error)` tells whether a record no longer exists.
 */
export function isGone(error) {
  return error?.gone === true || error?.status === 404 || error?.status === 410 || error?.type === 'NotFound';
}

const apply = (record, changes) =>
  ({...record, ...structuredClone(typeof changes === 'function' ? changes(structuredClone(record)) : changes)});

/**
 * When a row was made. No class has to list it: Atomic gives every row this
 * property, and an app can set it to the date that something had elsewhere.
 */
export const CREATED_AT = 'https://atomicdata.dev/properties/createdAt';
export const atomicDate = {
  read: value => typeof value === 'number' ? new Date(value).toISOString() : undefined,
  write(date) {
    const time = Date.parse(date);
    if (Number.isNaN(time)) throw Error('"' + date + '" is not a date');
    return time;
  }
};

/** The record in a document that was made here, which holds nothing else. A codec may choose another name. */
const OWN_RECORD = '#it';
const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const key = term => term.termType + ':' + term.value;

/** Splits the document into the statements about this record and all others. */
export function separate(subject, document, Parser, {partOf = [], hasPart = [], partItems = [], describesDocument = false}) {
  const quads = new Parser({baseIRI: document.address, blankNodePrefix: ''}).parse(document.text);
  const part = term => term.termType === 'BlankNode' ||
    document.ownedPrefix && term.termType === 'NamedNode' && term.value.startsWith(document.ownedPrefix);
  const owned = new Set(['NamedNode:' + subject]);
  const isItem = quad => partItems.some(({type, of}) => quad.predicate.value === of &&
    quads.some(other => other.subject.equals(quad.subject) && other.predicate.value === RDF_TYPE && other.object.value === type));
  // Another document is never a part, only a link.
  const linked = quad => hasPart.includes(quad.predicate.value) && quad.object.value.startsWith(document.address + '#');
  // A list of thousands of points has as many nodes, so do not go through all statements for each.
  const index = term => {
    const found = new Map();
    for (const quad of quads) {
      const name = key(quad[term]);
      if (!found.has(name)) found.set(name, []);
      found.get(name).push(quad);
    }
    return found;
  };
  const about = index('subject'), pointing = index('object');
  // A set also visits the members that are added while it is iterated.
  for (const current of owned) {
    for (const quad of about.get(current) || []) if (part(quad.object) || linked(quad)) owned.add(key(quad.object));
    for (const quad of pointing.get(current) || []) if (partOf.includes(quad.predicate.value) || isItem(quad)) owned.add(key(quad.subject));
  }
  if (describesDocument) owned.add('NamedNode:' + document.address);
  const others = quads.filter(quad => quad.graph.termType !== 'DefaultGraph' || !owned.has(key(quad.subject)));
  return {others, entangled: others.some(quad => quad.object.termType !== 'Literal' &&
    key(quad.object) !== 'NamedNode:' + subject && owned.has(key(quad.object)))};
}

/**
 * Records in RDF documents. The codec has:
 *   types                      the classes it reads; the first is used for new records
 *   read(text, {baseIRI})      -> [{id, record}]
 *                              or {id, error} for a record that can not be read
 *   write(record, {id, text})  -> the full RDF text; `text` is the current document
 *   partOf                     optional; predicates that make a resource part of a record
 *   hasPart                    optional; the other way round, such as the steps of a recipe
 *   partItems                  optional; [{type, of}], resources of this class that
 *                              point to the record with `of`, such as when it was watched
 *   fragment                   optional; the name of a new record in its document, '#it' if left out
 *   describesDocument          optional; statements about the document itself, such as
 *                              when it was made, do not keep a record from being deleted
 *   shared                     optional; delete a record from a document that holds
 *                              more. Without it, such a document is left alone.
 */
export function rdfRecords({documents, codec, Parser, Writer, onUnreadable = (address, error) =>
  console.warn('Skipped ' + address + ': ' + error.message)}) {
  const ownRecord = codec.fragment || OWN_RECORD;
  async function open(id) {
    const document = await documents.read(id);
    const entries = codec.read(document.text, {baseIRI: document.address});
    const entry = entries.find(item => item.id === id) || (!id.includes('#') && entries.length === 1 ? entries[0] : undefined);
    if (!entry) throw Object.assign(Error('This document does not hold the requested record'), {gone: true});
    if (entry.error) throw entry.error;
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
          for (const {id, record, error} of codec.read(text, {baseIRI: address})) {
            if (error) onUnreadable(id, error);
            else result[id] = record;
          }
        } catch (error) { onUnreadable(address, error); }
      }
      return result;
    },
    async create(record) {
      const address = await documents.create(id => codec.write(record, {id: id + ownRecord}), codec.types[0]);
      return address + ownRecord;
    },
    async update(id, changes) {
      const current = await open(id);
      const next = apply(current.record, changes);
      const text = codec.write(next, {id: current.id, text: current.document.text});
      await documents.replace(current.document, text);
      return codec.read(text, {baseIRI: current.document.address}).find(item => item.id === current.id).record;
    },
    async delete(id) {
      const current = await open(id);
      const {others, entangled} = separate(current.id, current.document, Parser, codec);
      if (others.length && (!codec.shared || entangled)) {
        throw Error('This document also contains other data, so it is not deleted');
      }
      // Another app may have registered its one document for all records, so leave it there when it is empty.
      if (others.length || codec.shared && !current.id.endsWith(ownRecord)) {
        await documents.replace(current.document, new Writer({format: 'N-Quads'}).quadsToString(others));
      } else await documents.remove(current.document);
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
 *   labels                     optional; {[property]: {class, read(get), write(text)}} for a
 *                              list of resources that the record holds as texts, such as tags
 */
export function atomicRecords({store, table, parent, codec, onUnreadable = (address, error) =>
  console.warn('Skipped ' + address + ': ' + error.message)}) {
  const classesOf = resource => resource.get(IS_A) || [];
  const labels = codec.labels || {};
  async function labelOf(subject, {read}) {
    try {
      const resource = await store.getResource(subject);
      if (!resource.error) return {subject, text: read(property => resource.get(property))};
    } catch { /* It was deleted, or this app may not see it. It then stays as it is. */ }
    return {subject};
  }
  /** The resource, with the texts and addresses of its labels. `known` saves reading the same ones again. */
  async function load(id, known = new Map()) {
    const resource = await open(id), linked = {};
    for (const [property, label] of Object.entries(labels)) {
      linked[property] = await Promise.all((resource.get(property) || []).map(subject => {
        if (!known.has(subject)) known.set(subject, labelOf(subject, label));
        return known.get(subject);
      }));
    }
    return {resource, linked};
  }
  const texts = entries => [...new Set(entries.map(({text}) => text).filter(Boolean))];
  const record = ({resource, linked}) => codec.read(property => linked[property] ? texts(linked[property]) : resource.get(property),
    {id: resource.subject});
  /** Addresses for these texts: those that the row has, others in the table or drive, and else new ones. */
  async function subjectsFor(property, wanted, current, table) {
    const label = labels[property], left = new Set(wanted);
    const kept = current.filter(({text}) => !text || wanted.includes(text));
    for (const {text} of kept) left.delete(text);
    const subjects = kept.map(({subject}) => subject);
    if (!left.size) return subjects;
    for (const subject of await query(IS_A, label.class)) {
      if (!left.size) break;
      const found = await store.getResource(subject).catch(() => undefined);
      // Choices of a select column have the same class, but belong to that column.
      if (!found || found.error || ![table, parent].filter(Boolean).includes(found.get(PARENT))) continue;
      const text = label.read(name => found.get(name));
      if (left.delete(text)) subjects.push(subject);
    }
    for (const text of left) {
      const made = await store.newResource({parent: table, isA: [label.class], propVals: label.write(text)});
      check(made)(await made.save());
      subjects.push(made.subject);
    }
    return subjects;
  }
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
    async get(id) { return record(await load(id)); },
    async getAll() {
      const result = {}, known = new Map();
      for (const subject of await query(IS_A, codec.class)) {
        try { result[subject] = record(await load(subject, known)); } catch (error) { onUnreadable(subject, error); }
      }
      return result;
    },
    async create(value) {
      const propVals = codec.write(value), table = await findTable();
      for (const property of Object.keys(labels)) {
        if (propVals[property]) propVals[property] = await subjectsFor(property, propVals[property], [], table);
      }
      const made = await store.newResource({parent: table, isA: [codec.class], propVals});
      check(made)(await made.save());
      return made.subject;
    },
    async update(id, changes) {
      const current = await load(id), {resource} = current, before = record(current);
      const old = codec.write(before), next = codec.write(apply(before, changes));
      let changed = false;
      // Leave every property alone whose meaning did not change.
      for (const property of codec.properties) {
        if (JSON.stringify(old[property]) === JSON.stringify(next[property])) continue;
        codec.checkChange?.(property, name => resource.get(name));
        changed = true;
        const value = labels[property] ?
          await subjectsFor(property, next[property] || [], current.linked[property], resource.get(PARENT)) : next[property];
        if (value === undefined || labels[property] && !value.length) await resource.remove(property);
        else await resource.set(property, value);
      }
      if (changed) check(resource)(await resource.save());
      return record(await load(id));
    },
    async delete(id) { await (await open(id)).destroy(); }
  };
}
