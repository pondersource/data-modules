// SPDX-License-Identifier: MIT
/**
 * An RDF codec for records with plain fields, such as bookmarks. It changes
 * only the statements of the fields that changed and keeps everything else in
 * the document, including statements that it does not know.
 */
const RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const XSD = 'http://www.w3.org/2001/XMLSchema#';
/** An empty text or list says as much as none. */
const isEmpty = value => value === undefined || value === null || value === false ||
  (typeof value === 'object' ? !Object.keys(value).length : value === '');
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const isWebAddress = value => /^https?:\/\/\S+$/i.test(value) && URL.canParse(value);
/** An address with these characters is not a valid IRI. */
const iri = value => value.replace(/[\s<>"{}|^`\\]/g, character => encodeURIComponent(character));
/** An xsd:decimal has no exponent, so 1e-7 is not one. */
export const decimal = value => Number.isInteger(value) ? String(value) : value.toFixed(9).replace(/\.?0+$/, '');

/**
 * Apps made with Soukai (Umai, Media Kraken) keep dates, and sometimes every edit,
 * in resources next to a record. Older versions used another address for the terms.
 */
const CRDT = ['https://vocab.noeldemartin.com/crdt/', 'http://soukai-solid.com/crdt/'];
export const soukai = {
  partOf: CRDT.map(terms => terms + 'resource'),
  createdAt: CRDT.map(terms => terms + 'createdAt'),
  updatedAt: CRDT.map(terms => terms + 'updatedAt'),
  /** Such an app builds the record again from its edits, so a change that is not one of them would get lost. */
  checkChange(parts) {
    if (parts.some(({predicate, object}) => predicate.value === RDF_TYPE &&
      CRDT.some(terms => object.value.startsWith(terms) && object.value !== terms + 'Metadata'))) {
      throw Error('Another app keeps the edit history of this record. Change it there.');
    }
  }
};

/**
 * `types`: the classes it reads; the first is used for new records.
 *
 * `fields`: for each field of the record
 *   predicates  where it is read; the first is used for a new value
 *   as          'text' (default), 'date', 'link', 'topic', which is a link when the
 *               value is a web address and otherwise text, or 'day', which is a
 *               calendar day that other apps write as a moment at midnight. 'texts' is
 *               {language: text}, with 'und' for a text without a language. 'choice' is
 *               one of `choices`, {value: address}. 'boolean' is true or left out, and
 *               'integer' and 'decimal' are numbers
 *   many        the field is a list. RDF does not keep its order
 *   steps       instead of `as` and `many`: a list that keeps its order, because each
 *               item is a resource of its own: {type, text, position}
 *   items       instead of all others: a list of resources with fields of their own,
 *               {type, of, fields}, such as the times that a movie was watched. `of`
 *               is the predicate with which an item points to the record. In the
 *               record an item is {id, ...fields}; one without an id is new. Without
 *               `of`, `predicates` are the links from the record to its items, such as
 *               the phone numbers of a person. Some apps write such an item without an
 *               address, so that it has no id here either. With a `type`, only
 *               linked resources of that class are items. A list of classes is
 *               read too; the first is used for new items
 *   scheme      the value is an address of this scheme, such as 'mailto:', and the
 *               record holds the text after it
 *
 * `partOf`: predicates with which other resources in the document say that they
 * belong to the record. Fields are read from those too, and they go with it.
 *
 * `check(record)` throws when a record is not valid. `skip(record)` leaves out
 * something of the same class that is another kind of data. `checkChange(parts)`
 * gets the statements about the parts and throws when the record may not be edited.
 * `shared`: records of other apps may share a document, so that deleting one
 * leaves the others there.
 */
export function fieldsCodec({types, fields, partOf = [], check = record => record, skip = () => false,
  checkChange = () => {}, shared = false}, {Parser, Writer, DataFactory}) {
  const {namedNode, literal, quad: statement} = DataFactory;
  const parse = (text, baseIRI) => new Parser({baseIRI, blankNodePrefix: ''}).parse(text);

  function partsOf(id, quads) {
    return new Set(quads.filter(quad => partOf.includes(quad.predicate.value) && quad.object.value === id)
      .map(quad => quad.subject.value));
  }

  /** The statements of one field, the preferred one first. The order in a document means nothing. */
  function statementsOf(id, {predicates}, quads) {
    const subjects = [id, ...partsOf(id, quads)];
    const rank = ({subject, predicate, object}) =>
      [subjects.indexOf(subject.value), predicates.indexOf(predicate.value), object.language || '', object.value];
    return quads.filter(quad => subjects.includes(quad.subject.value) && predicates.includes(quad.predicate.value) &&
      quad.object.termType !== 'BlankNode')
      .map(quad => ({quad, rank: rank(quad)}))
      .sort((left, right) => {
        const at = left.rank.findIndex((value, index) => value !== right.rank[index]);
        return at < 0 ? 0 : left.rank[at] < right.rank[at] ? -1 : 1;
      })
      .map(item => item.quad);
  }

  const isLiteral = term => term.termType === 'Literal';
  /** The items of an ordered list, in order. Some apps write them as plain texts. */
  function stepsOf(id, {predicates, steps}, quads) {
    const of = (node, predicate) => quads.find(quad => quad.subject.equals(node) && quad.predicate.value === predicate && isLiteral(quad.object));
    return quads.filter(quad => quad.subject.value === id && predicates.includes(quad.predicate.value)).map(link => {
      if (isLiteral(link.object)) return {link, text: link.object.value, at: Infinity};
      const position = of(link.object, steps.position), at = Number(position?.object.value ?? NaN);
      return {link, text: of(link.object, steps.text)?.object.value, position, at: Number.isNaN(at) ? Infinity : at};
    }).sort((left, right) => left.at === right.at ? 0 : left.at - right.at);
  }

  /** Steps with the same text stay as they are, with what other apps wrote about them. */
  function changeSteps(quads, id, field, value = [], graph) {
    const {steps, predicates} = field, left = stepsOf(id, field, quads);
    if (left.length === 1 && isLiteral(left[0].link.object) && value.length === 1) {
      return quads.map(quad => quad === left[0].link ? statement(quad.subject, quad.predicate, literal(value[0]), quad.graph) : quad);
    }
    const added = [], dropped = new Set();
    value.forEach((text, index) => {
      const position = node => statement(node, namedNode(steps.position), literal(String(index + 1), namedNode(XSD + 'integer')), graph);
      const at = left.findIndex(step => step.text === text && !isLiteral(step.link.object));
      if (at >= 0) {
        const [kept] = left.splice(at, 1);
        if (kept.at === index + 1) return;
        if (kept.position) dropped.add(kept.position);
        added.push(position(kept.link.object));
        return;
      }
      const node = namedNode(id.split('#')[0] + '#' + crypto.randomUUID());
      added.push(statement(namedNode(id), namedNode(predicates[0]), node, graph), statement(node, namedNode(RDF_TYPE), namedNode(steps.type), graph),
        statement(node, namedNode(steps.text), literal(text), graph), position(node));
    });
    // A step without a text is not shown, so it may not go away unseen.
    const removed = left.filter(step => step.text !== undefined);
    const nodes = new Set(removed.filter(step => !isLiteral(step.link.object)).map(step => step.link.object.value));
    for (const node of [...nodes]) for (const part of partsOf(node, quads)) nodes.add(part);
    for (const {link} of removed) dropped.add(link);
    return [...quads.filter(quad => !dropped.has(quad) && !nodes.has(quad.subject.value)), ...added];
  }

  const isType = (node, type, quads) => quads.some(quad => quad.subject.equals(node) &&
    quad.predicate.value === RDF_TYPE && quad.object.value === type);

  /** The items in a fixed order, because the order in a document means nothing. */
  function itemsOf(id, {items, predicates}, quads) {
    const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
    const rank = item => JSON.stringify([...Object.keys(items.fields).map(name => item[name] ?? ''), item.id]);
    const found = items.of ? quads.filter(quad => quad.predicate.value === items.of && quad.object.value === id &&
      quad.subject.termType === 'NamedNode' && isType(quad.subject, items.type, quads))
      .map(link => ({link, node: link.subject, item: {id: link.subject.value, ...recordOf(link.subject.value, quads, items.fields)}})) :
      quads.filter(quad => quad.subject.value === id && predicates.includes(quad.predicate.value)).flatMap(link => {
        const node = link.object, {value} = items.fields;
        if (items.type && ![].concat(items.type).some(type => isType(node, type, quads))) return [];
        // Some apps write the value itself instead of a resource that has it.
        if (isLiteral(node) || value?.scheme && node.value.startsWith(value.scheme)) return [{link, item: {value: textOf(node, value)}}];
        const item = recordOf(node.value, quads, items.fields);
        return Object.keys(item).length ? [{link, node, item: node.termType === 'BlankNode' ? item : {id: node.value, ...item}}] : [];
      });
    return found.sort((left, right) => compare(rank(left.item), rank(right.item)));
  }

  function changeItems(quads, id, field, value = [], graph) {
    const {items} = field, left = itemsOf(id, field, quads);
    for (const wanted of value) {
      const {id: known, ...item} = wanted;
      const unknown = Object.keys(item).find(name => !Object.hasOwn(items.fields, name) && item[name] !== undefined);
      if (unknown) throw Error('This format has no place for "' + unknown + '"');
      const at = left.findIndex(entry => known ? entry.item.id === known : !entry.item.id && same(entry.item, item));
      const [found] = at < 0 ? [] : left.splice(at, 1);
      if (found && !known) continue;
      const before = found?.item || {}, node = found ? known : id.split('#')[0] + '#' + crypto.randomUUID();
      if (!found) {
        quads = [...quads, ...(items.type ? [statement(namedNode(node), namedNode(RDF_TYPE), namedNode([].concat(items.type)[0]), graph)] : []),
          items.of ? statement(namedNode(node), namedNode(items.of), namedNode(id), graph) :
            statement(namedNode(id), namedNode(field.predicates[0]), namedNode(node), graph)];
      }
      for (const [name, part] of Object.entries(items.fields)) {
        if (!same(before[name], item[name] || undefined)) quads = change(quads, node, part, item[name] || undefined, graph);
      }
    }
    const links = new Set(left.map(({link}) => link));
    const removed = new Set(left.flatMap(({node}) => node ? [node.value, ...partsOf(node.value, quads)] : []));
    return quads.filter(quad => !links.has(quad) && !removed.has(quad.subject.value));
  }

  function textOf({value}, field) {
    if (!field?.scheme || !value.startsWith(field.scheme)) return value;
    const text = value.slice(field.scheme.length);
    try { return decodeURIComponent(text); } catch { return text; }
  }

  const readers = {
    day: value => value.slice(0, 10),
    boolean: value => value === 'true' || value === '1',
    integer: Number,
    decimal: Number,
    choice: (value, {choices}) => Object.keys(choices).find(name => choices[name] === value)
  };

  function valueOf(id, field, quads) {
    if (field.items) {
      const items = itemsOf(id, field, quads).map(({item}) => item);
      return items.length ? items : undefined;
    }
    if (field.steps) {
      const texts = stepsOf(id, field, quads).map(step => step.text).filter(text => text !== undefined);
      return texts.length ? texts : undefined;
    }
    if (field.as === 'texts') {
      const found = {};
      for (const {object} of statementsOf(id, field, quads)) if (isLiteral(object)) found[object.language || 'und'] ??= object.value;
      return isEmpty(found) ? undefined : found;
    }
    const values = [...new Set(statementsOf(id, field, quads).map(quad => textOf(quad.object, field)))];
    if (field.many) return values.length ? values : undefined;
    return values.length && readers[field.as] ? readers[field.as](values[0], field) : values[0];
  }

  function recordOf(id, quads, of = fields) {
    return Object.fromEntries(Object.entries(of)
      .map(([name, field]) => [name, valueOf(id, field, quads)])
      .filter(([, value]) => value !== undefined));
  }

  function term(value, {as = 'text', scheme, choices}, before) {
    if (as === 'choice') {
      if (!Object.hasOwn(choices, value)) throw Error('Choose one of ' + Object.keys(choices).join(', '));
      return namedNode(choices[value]);
    }
    if (as === 'boolean' || as === 'integer') return literal(String(value), namedNode(XSD + as));
    if (as === 'decimal') return literal(decimal(value), before?.termType === 'Literal' ? before.datatype : namedNode(XSD + 'decimal'));
    if (scheme) return namedNode(iri(scheme + value.replaceAll('%', '%25')));
    // Keep the way in which the other app wrote it.
    if (as === 'link' && before?.termType === 'Literal') return literal(value, before.datatype);
    if (as === 'link' || as === 'topic' && isWebAddress(value)) return namedNode(iri(value));
    if (as === 'day' && before?.datatype?.value !== XSD + 'date') return literal(value + 'T00:00:00.000Z', namedNode(XSD + 'dateTime'));
    if (before?.termType === 'Literal') return literal(value, before.language || before.datatype);
    return as === 'date' ? literal(value, namedNode(XSD + 'dateTime')) : literal(value);
  }

  /** Changes only the languages whose text changed. */
  function changeTexts(quads, id, field, value = {}, graph) {
    const wanted = new Map(Object.entries(value).map(([language, text]) => [language === 'und' ? '' : language.toLowerCase(), text]));
    const current = new Set(statementsOf(id, field, quads).filter(quad => isLiteral(quad.object)));
    const kept = quads.flatMap(quad => {
      if (!current.has(quad)) return [quad];
      const language = quad.object.language.toLowerCase(), text = wanted.get(language);
      if (!wanted.delete(language)) return [];
      return [text === quad.object.value ? quad : statement(quad.subject, quad.predicate, literal(text, language || undefined), quad.graph)];
    });
    return [...kept, ...[...wanted].map(([language, text]) =>
      statement(namedNode(id), namedNode(field.predicates[0]), literal(text, language || undefined), graph))];
  }

  function change(quads, id, field, value, graph) {
    if (field.as === 'texts') return changeTexts(quads, id, field, value, graph);
    if (field.steps) return changeSteps(quads, id, field, value, graph);
    if (field.items) return changeItems(quads, id, field, value, graph);
    const current = statementsOf(id, field, quads);
    const add = (text, predicate = field.predicates[0]) =>
      statement(namedNode(id), namedNode(predicate), term(text, field), graph);
    if (field.many) {
      const wanted = new Set(value || []), had = new Set(current.map(quad => quad.object.value));
      const removed = new Set(current.filter(quad => !wanted.has(quad.object.value)));
      return [...quads.filter(quad => !removed.has(quad)),
        ...[...wanted].filter(text => !had.has(text)).map(text => add(text, current[0]?.predicate.value))];
    }
    if (value === undefined) return quads.filter(quad => !current.includes(quad));
    if (!current.length) return [...quads, add(value)];
    // The same value under another name, such as a label next to a title, stays the same value.
    const [{object: old}] = current;
    return quads.map(quad => current.includes(quad) && quad.object.value === old.value ?
      statement(quad.subject, quad.predicate, term(value, field, quad.object), quad.graph) : quad);
  }

  return {
    types, fields, partOf, shared,
    partItems: Object.values(fields).flatMap(field => field.items?.of ? [field.items] : []),
    hasPart: Object.values(fields).flatMap(field => field.steps || field.items && !field.items.of ? field.predicates : []),
    read(text, {baseIRI}) {
      const quads = parse(text, baseIRI);
      const subjects = new Set(quads.filter(quad => quad.predicate.value === RDF_TYPE && types.includes(quad.object.value) &&
        quad.subject.termType === 'NamedNode').map(quad => quad.subject.value));
      return [...subjects].flatMap(id => {
        const record = recordOf(id, quads);
        if (skip(record)) return [];
        try { return [{id, record: check(record)}]; } catch (error) { return [{id, error}]; }
      });
    },
    /** `added`: the record is new in a document that exists. */
    write(record, {id, text, added = false}) {
      const unknown = Object.keys(record).find(name => !Object.hasOwn(fields, name) && record[name] !== undefined);
      if (unknown) throw Error('This format has no place for "' + unknown + '"');
      check(record);
      let quads = text === undefined ? [statement(namedNode(id), namedNode(RDF_TYPE), namedNode(types[0]))] :
        parse(text, id.split('#')[0]);
      if (added) quads.push(statement(namedNode(id), namedNode(RDF_TYPE), namedNode(types[0])));
      const type = quads.find(quad => quad.subject.value === id && quad.predicate.value === RDF_TYPE && types.includes(quad.object.value));
      if (!type) throw Error('This document does not hold the record');
      const inside = Object.values(fields).flatMap(field => field.steps ? stepsOf(id, field, quads).map(step => step.link.object.value) :
        field.items ? itemsOf(id, field, quads).flatMap(({node}) => node ? [node.value] : []) : []);
      const parts = new Set([id, ...inside].flatMap(item => [...partsOf(item, quads)]));
      checkChange(quads.filter(quad => parts.has(quad.subject.value)));
      const before = recordOf(id, quads);
      for (const [name, field] of Object.entries(fields)) {
        const value = isEmpty(record[name]) ? undefined : record[name];
        if (!same(before[name], value)) quads = change(quads, id, field, value, type.graph);
      }
      return new Writer({format: 'N-Quads'}).quadsToString(quads);
    }
  };
}
