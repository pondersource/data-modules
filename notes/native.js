// SPDX-License-Identifier: MIT
// Notes in the own format of Solid, LWS, NextGraph and Atomic. The README has
// the types and where they come from.
import {openNative, CREATED_AT, atomicDate} from '../native/src/index.js';
import {titleOf} from './index.js';

const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const XSD = 'http://www.w3.org/2001/XMLSchema#';
// Notepod writes http, the apps of solid-apps write https. Both occur in Pods.
const NAMESPACES = ['http://schema.org/', 'https://schema.org/'];

const isoOf = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};
const millisecondsOf = value => {
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
};

/** Record field: the terms it is read from, best first, and how to convert it. */
const FIELDS = {
  content: {terms: ['text']},
  title: {terms: ['headline', 'name']},
  mimeType: {terms: ['encodingFormat']},
  created: {terms: ['dateCreated'], read: isoOf, write: isoOf, datatype: XSD + 'dateTime'},
  lastEdited: {terms: ['dateModified'], read: millisecondsOf, write: isoOf, datatype: XSD + 'dateTime'}
};
// solid-apps sets this one on every save, and sorts by it.
const TEXT_DOCUMENT_FIELDS = {...FIELDS, lastEdited: {...FIELDS.lastEdited, terms: ['dateModified', 'datePublished']}};

const TYPES = ['TextDigitalDocument', 'TextDocument']
  .flatMap(name => NAMESPACES.map(namespace => namespace + name));

export function notesRdfCodec({Parser, Writer, DataFactory}) {
  const {namedNode, literal, quad: statement} = DataFactory;

  function parse(text, baseIRI) {
    return new Parser({baseIRI, blankNodePrefix: ''}).parse(text);
  }

  function typeIn(quads, subject) {
    return quads.find(quad => quad.subject.value === subject && quad.predicate.value === RDF_TYPE &&
      TYPES.includes(quad.object.value))?.object.value;
  }

  const fieldsOf = type => type.endsWith('/TextDocument') ? TEXT_DOCUMENT_FIELDS : FIELDS;

  /** The statement that a field is read from. */
  function find(quads, subject, {terms}) {
    for (const term of terms) {
      const found = quads.find(quad => quad.subject.value === subject && quad.object.termType === 'Literal' &&
        NAMESPACES.some(namespace => quad.predicate.value === namespace + term));
      if (found) return found;
    }
  }

  function recordOf(quads, subject, type) {
    const record = {};
    for (const [name, field] of Object.entries(fieldsOf(type))) {
      const text = find(quads, subject, field)?.object.value;
      const value = text === undefined || !field.read ? text : field.read(text);
      if (value !== undefined) record[name] = value;
    }
    // The type is also used for files, which have no text of their own.
    if (record.content === undefined) return undefined;
    record.title ??= titleOf(record.content);
    if (record.lastEdited === undefined && record.created) record.lastEdited = Date.parse(record.created);
    return record;
  }

  return {
    types: TYPES,
    // Notepod keeps all notes in one document.
    shared: true,

    read(text, {baseIRI}) {
      const quads = parse(text, baseIRI);
      const subjects = new Set(quads.filter(quad => quad.predicate.value === RDF_TYPE &&
        quad.subject.termType === 'NamedNode' && TYPES.includes(quad.object.value)).map(quad => quad.subject.value));
      return [...subjects]
        .map(id => ({id, record: recordOf(quads, id, typeIn(quads, id))}))
        .filter(entry => entry.record);
    },

    /** Changes only the statements whose meaning changed, and keeps all others. */
    write(record, {id, text}) {
      if (typeof record.content !== 'string') throw Error('A note needs content');
      let quads = text === undefined ? [statement(namedNode(id), namedNode(RDF_TYPE), namedNode(TYPES[0]))] :
        parse(text, id.split('#')[0]);
      const type = typeIn(quads, id);
      const before = text === undefined ? {} : recordOf(quads, id, type);
      if (!before) throw Error('This document does not hold the note');
      const namespace = NAMESPACES.find(item => type.startsWith(item));
      for (const [name, field] of Object.entries(fieldsOf(type))) {
        if (record[name] === before[name]) continue;
        const value = record[name] === undefined || !field.write ? record[name] : field.write(record[name]);
        const old = find(quads, id, field);
        // A title that repeats the text would be out of date after an edit in an app without titles.
        if (name === 'title' && !old && value === titleOf(record.content)) continue;
        if (value === undefined) {
          quads = quads.filter(quad => quad !== old);
          continue;
        }
        const kind = old?.object.language || namedNode(field.datatype || XSD + 'string');
        const next = statement(namedNode(id), old?.predicate || namedNode(namespace + field.terms[0]),
          literal(value, kind), old?.graph);
        quads = old ? quads.map(quad => quad === old ? next : quad) : [...quads, next];
      }
      return new Writer({format: 'N-Quads'}).quadsToString(quads);
    }
  };
}

const NAME = 'https://atomicdata.dev/properties/name';
const DESCRIPTION = 'https://atomicdata.dev/properties/description';
const UNTITLED = 'Untitled';

/**
 * Article is the published Atomic class with a title and Markdown text. A row
 * may have more than its class lists, such as the date it was made. There is no
 * published property for the date of the last edit.
 */
export const notesAtomicCodec = {
  class: 'https://atomicdata.dev/classes/Article',
  title: 'Notes',
  properties: [NAME, DESCRIPTION, CREATED_AT],
  read(get) {
    const content = get(DESCRIPTION);
    if (typeof content !== 'string') throw Error('This article has no text');
    const created = atomicDate.read(get(CREATED_AT));
    return {title: get(NAME) ?? titleOf(content), content, mimeType: 'text/markdown', ...(created && {created})};
  },
  write({title, content, mimeType, created}) {
    if (typeof content !== 'string') throw Error('A note needs content');
    if (mimeType === 'text/html') throw Error('An Atomic article holds Markdown, not HTML');
    return {
      [NAME]: title || titleOf(content) || UNTITLED, [DESCRIPTION]: content,
      ...(created && {[CREATED_AT]: atomicDate.write(created)})
    };
  }
};

/**
 * Notes in the backend's own format, with the fields of the JSON format that it
 * can hold. `connection` is described in `native/README.md`; the caller supplies N3.
 */
export function nativeNotes(connection, {N3, permission} = {}) {
  const records = openNative(connection, {
    rdf: notesRdfCodec(N3), atomic: notesAtomicCodec, folder: 'notes/'
  }, {N3, permission});
  return {
    ...records,
    async create(fields) {
      const now = new Date();
      return records.create({
        title: titleOf(fields.content), created: now.toISOString(), lastEdited: now.getTime(), ...fields
      });
    },
    update(id, changes) {
      return records.update(id, current => {
        const next = typeof changes === 'function' ? changes(current) : changes;
        if (!('content' in next) || next.content === current.content) return next;
        // A title that a person wrote apart from the text stays.
        const derived = [titleOf(current.content), UNTITLED].includes(current.title);
        return {lastEdited: Date.now(), ...(derived && {title: titleOf(next.content)}), ...next};
      });
    }
  };
}
