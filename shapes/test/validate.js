// SPDX-License-Identifier: MIT
/** Checks data with the SHACL and the ShEx version of a shape, which must always agree. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as N3 from 'n3';
import SHACLValidator from 'rdf-validate-shacl';
import ShExParser from '@shexjs/parser';
import {ShExValidator} from '@shexjs/validator';
import {ctor as rdfjsDb} from '@shexjs/neighborhood-rdfjs';
import {definitions} from '../src/definitions.js';
import {BASE} from '../src/syntax.js';

const SH = 'http://www.w3.org/ns/shacl#', {namedNode} = N3.DataFactory;
export const parse = (text, baseIRI) => new N3.Parser({baseIRI}).parse(text);
export const load = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

export function shexCheck(schemaText, shape) {
  const schema = ShExParser.construct(BASE).parse(schemaText);
  return (quads, id) => {
    const [result] = [new ShExValidator(schema, rdfjsDb(new N3.Store(quads))).validateShapeMap([{node: id, shape}])].flat();
    return result.status === 'conformant';
  };
}

export async function shaclCheck(quads, shape) {
  return async (data, id) => {
    // Only this record, not everything of its class.
    const shapes = new N3.Store(quads.filter(({predicate}) => predicate.value !== SH + 'targetClass'));
    shapes.addQuad(namedNode(shape), namedNode(SH + 'targetNode'), namedNode(id));
    const report = await new SHACLValidator(shapes).validate(new N3.Store(data));
    return report.conforms;
  };
}

/** `fits(quads, id)` for a shape; `kind` is 'written' or 'readable'. */
export async function checker(name, kind = 'written') {
  const {file, shacl} = definitions.find(item => item.name === name);
  const path = kind === 'readable' ? 'readable/' + file : file, shape = kind === 'readable' ? 'Readable' + name : name;
  const shex = shexCheck(await load(`shex/${path}.shex`), BASE + `shex/${path}.shex#${shape}`);
  // Solid Memo has its own SHACL shapes for its data.
  const own = kind === 'written' && shacl;
  const source = own ? '../flashcards/shapes/' + shacl.split('/shapes/')[1].split('#')[0] : `shacl/${path}.ttl`;
  const shapes = parse(await load(source), own ? shacl.split('#')[0] : undefined);
  const inShacl = await shaclCheck(shapes, own || BASE + `shacl/${path}.ttl#${shape}`);
  return async (quads, id) => {
    const answers = {shex: shex(quads, id), shacl: await inShacl(quads, id)};
    assert.equal(answers.shex, answers.shacl, `SHACL and ShEx do not agree about ${id} as ${shape}: ${JSON.stringify(answers)}`);
    return answers.shex;
  };
}
