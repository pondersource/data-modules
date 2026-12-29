// SPDX-License-Identifier: MIT
/** Writes shapes as SHACL and as ShEx, and shape trees for Solid Application Interoperability (SAI). */
import {DataFactory, Writer} from 'n3';
import {RDF, XSD} from './shapes.js';

/**
 * Where the files are published. SAI needs addresses that can be opened, and
 * data refers to a shape tree by its address, so do not change this once in use.
 */
export const BASE = 'https://pondersource.github.io/data-modules/shapes/';

const PREFIXES = {
  as: 'https://www.w3.org/ns/activitystreams#', bookmark: 'http://www.w3.org/2002/01/bookmark#',
  cal: 'https://pondersource.com/ns/calendar/', crdt: 'https://vocab.noeldemartin.com/crdt/',
  'crdt-old': 'http://soukai-solid.com/crdt/', dc: 'http://purl.org/dc/elements/1.1/', dcat: 'http://www.w3.org/ns/dcat#',
  dcterms: 'http://purl.org/dc/terms/', foaf: 'http://xmlns.com/foaf/0.1/', ical: 'http://www.w3.org/2002/12/cal/ical#',
  lifecycle: 'http://purl.org/vocab/lifecycle/schema#', meeting: 'http://www.w3.org/ns/pim/meeting#',
  owl: 'http://www.w3.org/2002/07/owl#', rdf: RDF, rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  schema: 'https://schema.org/', 'schema-http': 'http://schema.org/', sh: 'http://www.w3.org/ns/shacl#',
  sioc: 'http://rdfs.org/sioc/ns#', sm: 'https://solid-memo.com/ns/vocab/v1.ttl#', ui: 'http://www.w3.org/ns/ui#',
  vcard: 'http://www.w3.org/2006/vcard/ns#', wf: 'http://www.w3.org/2005/01/wf/flow#', xsd: XSD
};
const NOTICE = '# Made by shapes/build.mjs in https://github.com/pondersource/data-modules. Do not edit.\n';

/** Collects the prefixes that a document uses. */
function names(own) {
  const all = {shape: own, ...PREFIXES}, used = new Set();
  const short = iri => {
    const found = Object.entries(all).filter(([, start]) => iri.startsWith(start) && /^[A-Za-z][\w-]*$/.test(iri.slice(start.length)))
      .sort(([, left], [, right]) => right.length - left.length)[0];
    if (!found) return '<' + iri + '>';
    used.add(found[0]);
    return found[0] + ':' + iri.slice(found[1].length);
  };
  const header = keyword => Object.keys(all).filter(name => used.has(name)).sort()
    .map(name => keyword === '@prefix' ? `@prefix ${name}: <${all[name]}> .\n` : `PREFIX ${name}: <${all[name]}>\n`).join('');
  return {short, header};
}

const quoted = value => JSON.stringify(value);

/**
 * `forLdo` gives a simpler version, only to make TypeScript types from. LDO
 * leaves fields out that are in a choice between groups, and fails on a choice
 * between two types of text. Do not check data with it.
 */
export function toShEx(shapes, file, {forLdo} = {}) {
  const {short, header} = names(BASE + 'shex/' + file + '.shex#');
  const count = ({min, max}) => max === 1 ? min ? '' : ' ?' : min ? ' +' : ' *';
  const value = ({kind, datatypes = [], pattern, name, values, value}) => {
    if (kind === 'any') return '.';
    if (kind === 'shape') return '@' + short(BASE + 'shex/' + file + '.shex#' + name);
    if (kind === 'choice') return '[ ' + values.map(short).join(' ') + ' ]';
    // A bare number is not something that LDO can read.
    if (kind === 'value') return short(XSD + 'integer') + ' MININCLUSIVE ' + value + ' MAXINCLUSIVE ' + value;
    if (kind === 'iri-or-text') return '(IRI OR ' + short(XSD + 'string') + ')';
    const facet = pattern ? ' /' + pattern + '/' : '';
    if (kind === 'iri') return 'IRI' + facet;
    if (!datatypes.length) return 'LITERAL';
    if (forLdo) return short(datatypes.find(type => type === RDF + 'langString') ?? datatypes[0]);
    return datatypes.length > 1 ? '(' + datatypes.map(short).join(' OR ') + ')' : short(datatypes[0]) + facet;
  };
  const body = shapes.map(({name, types, allTypes, constraints, oneOf}) => {
    const classes = allTypes ? types.map(type => `a [ ${short(type)} ]`) : types.length ? [`a [ ${types.map(short).join(' ')} ] +`] : [];
    const line = constraint => forLdo && constraint.value.kind === 'iri-or-text' ?
      // LDO writes a text as the first of the two, and an object with an `@id` as a link.
      [{kind: 'literal', datatypes: [XSD + 'string']}, {kind: 'iri'}].map(value => line({...constraint, value})).join(' ;\n  ') :
      `${short(constraint.predicate)} ${value(constraint.value)}${count(constraint)} // rdfs:label ${quoted(constraint.name)}`;
    // LDO can not read AND between shapes, so a pair of which one is needed is written out in full where that is possible.
    const pairs = allTypes && !forLdo ? oneOf.map(group => group.map(predicate => constraints.find(item => item.predicate === predicate))) : [];
    const lines = [...classes, ...constraints.filter(item => !pairs.flat().includes(item)).map(line),
      ...pairs.map(([first, second]) => `(\n    ${line({...first, min: 1})} ;\n    ${line(second)}\n  |\n    ${line({...second, min: 1})}\n  )`)];
    if (constraints.length) short(PREFIXES.rdfs + 'label');
    const needs = (allTypes ? [] : oneOf).map(group => ' AND (' + group.map(predicate => `{ ${short(predicate)} . + }`).join(' OR ') + ')').join('');
    return `${short(BASE + 'shex/' + file + '.shex#' + name)} ${types.length ? 'EXTRA a ' : ''}{\n  ${lines.join(' ;\n  ')}\n}${needs}\n`;
  }).join('\n');
  return NOTICE + header('PREFIX') + '\n' + body;
}

export function toSHACL(shapes, file, {seeAlso} = {}) {
  const own = BASE + 'shacl/' + file + '.ttl#', {short, header} = names(own);
  const value = ({kind, datatypes = [], pattern, name, values, value}) => {
    const matches = pattern ? [`${short(PREFIXES.sh + 'pattern')} ${quoted(pattern)}`] : [];
    if (kind === 'any') return [];
    if (kind === 'shape') return ['sh:node ' + short(own + name)];
    if (kind === 'choice') return ['sh:in ( ' + values.map(short).join(' ') + ' )'];
    if (kind === 'value') return ['sh:hasValue ' + value];
    if (kind === 'iri-or-text') return ['sh:or ( [ sh:nodeKind sh:IRI ] [ sh:datatype ' + short(XSD + 'string') + ' ] )'];
    if (kind === 'iri') return ['sh:nodeKind sh:IRI', ...matches];
    if (!datatypes.length) return ['sh:nodeKind sh:Literal'];
    if (datatypes.length > 1) return ['sh:or ( ' + datatypes.map(type => `[ sh:datatype ${short(type)} ]`).join(' ') + ' )'];
    return ['sh:datatype ' + short(datatypes[0]), ...matches];
  };
  const property = (path, lines) => `sh:property [\n    ${['sh:path ' + path, ...lines].join(' ;\n    ')}\n  ]`;
  const body = shapes.map(({name, types, allTypes, target = [], constraints, oneOf}) => {
    const classes = allTypes ? types.map(type => property('rdf:type', ['sh:hasValue ' + short(type)])) :
      types.length > 1 ? ['sh:or ( ' + types.map(type => `[ sh:class ${short(type)} ]`).join(' ') + ' )'] : types.map(type => 'sh:class ' + short(type));
    if (allTypes && types.length) short(RDF + 'type');
    const lines = ['a sh:NodeShape', 'sh:name ' + quoted(name), ...(seeAlso ? ['rdfs:seeAlso <' + seeAlso + '>'] : []),
      ...target.map(type => 'sh:targetClass ' + short(type)), ...classes,
      ...constraints.map(({name: key, predicate, min, max, uniqueLang, value: wanted}) => property(short(predicate), [
        'sh:name ' + quoted(key), ...value(wanted),
        ...(min ? ['sh:minCount ' + min] : []), ...(max === 1 ? ['sh:maxCount 1'] : []), ...(uniqueLang ? ['sh:uniqueLang true'] : [])
      ])),
      ...oneOf.map(group => 'sh:or ( ' + group.map(predicate => `[ sh:property [ sh:path ${short(predicate)} ; sh:minCount 1 ] ]`).join(' ') + ' )')];
    if (seeAlso) short(PREFIXES.rdfs + 'seeAlso');
    short(PREFIXES.sh + 'name');
    return `${short(own + name)}\n  ${lines.join(' ;\n  ')} .\n`;
  }).join('\n');
  return NOTICE + header('@prefix') + '\n' + body;
}

const ST = 'http://www.w3.org/ns/shapetrees#', SKOS = 'http://www.w3.org/2004/02/skos/core#';
const {namedNode, literal, quad} = DataFactory;
export const treeAddress = name => BASE + 'trees/' + name + '.jsonld';

/** A shape tree for each type of record, and the names that a person sees when an app asks for access. */
export function shapeTrees(definitions, plainTrees) {
  const set = treeAddress('desc-en'), files = {};
  const link = (subject, predicate, object) => quad(namedNode(subject), namedNode(predicate), namedNode(object));
  const language = quad(namedNode(set), namedNode(ST + 'usesLanguage'), literal('en', namedNode(XSD + 'language')));
  const descriptions = [link(set, RDF + 'type', ST + 'DescriptionSet'), language];
  const trees = [...definitions.filter(({label, types}) => label && types).map(definition => ({...definition, shaped: true})), ...plainTrees];
  for (const {name, file, label, shaped, titled, links = []} of trees) {
    const tree = treeAddress(name), description = set + '#' + name;
    files[name] = [link(tree, RDF + 'type', ST + 'ShapeTree'), link(tree, ST + 'expectsType', ST + 'Resource'),
      ...(shaped ? [link(tree, ST + 'shape', BASE + 'shex/' + file + '.shex#' + name)] : []),
      ...(titled ? [link(tree, ST + 'describesInstance', titled)] : []),
      ...links.flatMap(({tree: other, via}) => {
        const reference = tree + '#' + other;
        return [link(tree, ST + 'references', reference), link(reference, ST + 'hasShapeTree', treeAddress(other)), link(reference, ST + 'viaPredicate', via)];
      }),
      link(description, ST + 'inDescriptionSet', set), link(description, ST + 'describes', tree), language];
    descriptions.push(link(description, RDF + 'type', ST + 'Description'), link(description, ST + 'inDescriptionSet', set),
      link(description, ST + 'describes', tree), quad(namedNode(description), namedNode(SKOS + 'prefLabel'), literal(label, 'en')));
  }
  return {...files, 'desc-en': descriptions};
}

export function toTurtle(quads) {
  let text;
  const writer = new Writer({prefixes: {st: ST, skos: SKOS, xsd: XSD}});
  writer.addQuads(quads);
  writer.end((error, result) => { if (error) throw error; text = result; });
  return NOTICE + text;
}

/** Expanded JSON-LD, which is what the SAI library asks for. */
export function toJSONLD(quads) {
  const nodes = new Map();
  for (const {subject, predicate, object} of quads) {
    if (!nodes.has(subject.value)) nodes.set(subject.value, {'@id': subject.value});
    const node = nodes.get(subject.value);
    if (predicate.value === RDF + 'type') { (node['@type'] ??= []).push(object.value); continue; }
    (node[predicate.value] ??= []).push(object.termType === 'NamedNode' ? {'@id': object.value} :
      {'@value': object.value, ...(object.language ? {'@language': object.language} : {'@type': object.datatype.value})});
  }
  return JSON.stringify([...nodes.values()], null, 2) + '\n';
}
