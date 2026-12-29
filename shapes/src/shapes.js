// SPDX-License-Identifier: MIT
/**
 * Two shapes for a type of record, without a syntax yet. `written` is what the
 * module makes. `readable` is wider: all classes and predicates that the module
 * understands, so that data of other apps fits too.
 */
export const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
export const XSD = 'http://www.w3.org/2001/XMLSchema#';

const literal = (...datatypes) => ({kind: 'literal', datatypes});
const TEXT = literal(XSD + 'string');

function valueOf({as = 'text', scheme, choices, value, untagged}, name, filled) {
  if (value !== undefined) return {kind: 'value', value};
  if (scheme) return {kind: 'iri', pattern: '^' + scheme};
  switch (as) {
    case 'text': return filled ? {...TEXT, pattern: '[^ \\n\\r\\t]'} : TEXT;
    case 'texts': return untagged ? literal(XSD + 'string', RDF + 'langString') : literal(RDF + 'langString');
    // A day is written as the moment at midnight, as Media Kraken does.
    case 'date': case 'day': return literal(XSD + 'dateTime');
    case 'date-or-day': return literal(XSD + 'dateTime', XSD + 'date');
    case 'boolean': case 'integer': return literal(XSD + as);
    case 'link': case 'ref': return {kind: 'iri'};
    case 'topic': return {kind: 'iri-or-text'};
    case 'choice': return {kind: 'choice', values: Object.values(choices)};
    default: throw Error('No shape for the field ' + name + ', which is a ' + as);
  }
}

/** The shape of a resource that is part of a record, such as a step of a recipe. */
function partOf(field, name) {
  if (field.part) return {required: [], types: [], ...field.part, name: field.part.name};
  if (field.steps) {
    return {name, types: [field.steps.type], required: ['text', 'position'], filled: ['text'], fields: {
      text: {predicates: [field.steps.text]}, position: {predicates: [field.steps.position], as: 'integer'}
    }};
  }
  const {type, of, fields} = field.items;
  return {name, types: type ? [[].concat(type)[0]] : [], required: of ? ['of'] : ['value'], filled: ['value'],
    fields: {...(of && {of: {predicates: [of], as: 'ref'}}), ...fields}};
}

function writtenShapes({name, types, fields, required = [], filled = [], parts = {}, oneOf = []}) {
  const others = [], constraints = [];
  for (const [key, field] of Object.entries(fields)) {
    const isRequired = required.includes(key), isPart = field.part || field.steps || field.items;
    if (isPart) {
      const part = partOf(field, parts[key]);
      others.push(...writtenShapes(part));
      // The parts that point to the record have a shape, but the record does not name them.
      if (field.items?.of) continue;
      constraints.push({name: key, predicate: field.predicates[0], min: 0, max: Infinity, value: {kind: 'shape', name: part.name}});
      continue;
    }
    const isMany = field.many || field.as === 'texts';
    constraints.push({name: key, predicate: field.predicates[0], min: isRequired ? 1 : 0, max: isMany ? Infinity : 1,
      uniqueLang: field.as === 'texts', value: valueOf(field, key, filled.includes(key))});
  }
  const shape = {name, types, allTypes: true, constraints, oneOf: oneOf.map(group => group.map(key => fields[key].predicates[0]))};
  return [shape, ...others];
}

export const written = writtenShapes;

export function readable({name, types, readTypes = types, target = readTypes, fields, required = [], readRequired = required, oneOf = []}) {
  const constraints = [], groups = oneOf.map(group => group.flatMap(key => fields[key].predicates));
  for (const [key, {predicates = [], as = 'text', scheme, steps, items, part}] of Object.entries(fields)) {
    if (items?.of) continue;
    const isRequired = readRequired.includes(key);
    // Some apps write a link as a text, or a text instead of a resource that has it.
    const value = scheme || steps || items || part || ['link', 'topic', 'ref', 'choice'].includes(as) ? {kind: 'any'} : literal();
    for (const predicate of predicates) {
      constraints.push({name: key, predicate, min: isRequired && predicates.length === 1 ? 1 : 0, max: Infinity, value});
    }
    if (isRequired && predicates.length > 1) groups.push(predicates);
  }
  return [{name: 'Readable' + name, types: readTypes, target, constraints, oneOf: groups}];
}
