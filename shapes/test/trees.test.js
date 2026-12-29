// SPDX-License-Identifier: MIT
/** Loads the shape trees with the data model of the SAI implementation, https://github.com/hackers4peace/sai-js. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ShapeTree} from '@hackers4peace/sai-data-model';
import jsonld from 'jsonld';
import * as N3 from 'n3';
import {definitions, plainTrees} from '../src/definitions.js';
import {written} from '../src/shapes.js';
import {BASE, treeAddress} from '../src/syntax.js';
import {load, parse, shexCheck} from './validate.js';

/** The files of this folder as if they are published. */
const requested = [];
async function fetch(address) {
  const path = String(address).split('#')[0];
  assert.ok(path.startsWith(BASE), path);
  requested.push(path);
  const response = new Response(await load(path.slice(BASE.length)), {headers: {'Content-Type': 'application/ld+json'}});
  Object.defineProperty(response, 'url', {value: path});
  return response;
}
const shaped = definitions.filter(({label, types}) => label && types), trees = [...shaped, ...plainTrees];

for (const {name, label, titled, links = []} of trees) {
  test('the SAI library loads the shape tree ' + name, async () => {
    const id = treeAddress(name), tree = await ShapeTree.fromJsonLd(JSON.parse(await load(`trees/${name}.jsonld`)), id);
    assert.equal(tree.id, id);
    assert.equal(tree.expectsType, 'http://www.w3.org/ns/shapetrees#Resource');
    assert.deepEqual(tree.descriptionLanguages, ['en']);
    assert.equal(tree.describesInstance, titled);
    assert.deepEqual(tree.references.map(({shapeTree, viaPredicate}) => [shapeTree, viaPredicate.value]), links.map(({tree: other, via}) => [treeAddress(other), via]));
    for (const {tree: other} of links) assert.ok(trees.some(item => item.name === other), other);
    const description = await ShapeTree.getDescription(tree, 'en', fetch);
    assert.equal(description.label.en, label);
    assert.equal(await ShapeTree.getDescription(tree, 'nl', fetch), null);
    if (plainTrees.some(item => item.name === name)) return assert.equal(tree.shape, undefined);
    // The shape that it names is there, and has the predicate that names a record.
    const [file, shape] = [tree.shape.slice(BASE.length).split('#')[0], tree.shape];
    assert.equal(shexCheck(await load(file), shape)([], 'https://pod.test/a'), false);
    assert.ok(written(definitions.find(item => item.name === name))[0].constraints.some(({predicate}) => predicate === titled));
  });
}

test('the Turtle and the JSON-LD of a shape tree say the same', async () => {
  const lines = quads => new N3.Store(quads).getQuads().map(quad => N3.termToId(quad)).sort();
  for (const name of [...trees.map(tree => tree.name), 'desc-en']) {
    const fromJSON = parse(await jsonld.toRDF(JSON.parse(await load(`trees/${name}.jsonld`)), {format: 'application/n-quads'}));
    assert.deepEqual(lines(fromJSON), lines(parse(await load(`trees/${name}.ttl`))), name);
  }
});
