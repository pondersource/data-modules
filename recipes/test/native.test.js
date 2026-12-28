// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as N3 from 'n3';
import {createNativeRecipes} from '../native.js';
import {parseRecipes} from '../index.js';
import {createBackends} from '../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);
const nativeRecipes = createNativeRecipes(N3);
const ramen = await readFile(new URL('./fixtures/ramen.ttl', import.meta.url), 'utf8');
const soup = {title: 'Soup', ingredients: ['Water', 'Salt'], instructions: ['Boil', 'Stir', 'Stir', 'Serve'], yield: '4', prepTime: 'PT5M', image: 'https://example.com/soup.png'};

const connections = {
  solid: () => { const server = solidServer(); return {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}; },
  lws: () => { const server = lwsServer(); return {backend: 'lws', fetch: server.fetch, root: server.root}; },
  nextgraph: () => { const {ng, session} = nextgraphEngine(); return {backend: 'nextgraph', ng, session}; }
};

for (const [backend, connect] of Object.entries(connections)) {
  test('recipes can be made, listed, changed and deleted in the own format of ' + backend, async () => {
    const recipes = nativeRecipes(connect()), id = await recipes.create(soup);
    const {createdAt, updatedAt, ingredients, ...rest} = (await recipes.getAll())[id];
    assert.deepEqual({...rest, ingredients: [...ingredients].sort()}, {...soup, ingredients: ['Salt', 'Water']});
    assert.ok(createdAt && updatedAt);
    const instructions = ['Wash', 'Serve', 'Stir', 'Boil'];
    assert.deepEqual((await recipes.update(id, {instructions, ingredients: ['Salt']})).instructions, instructions);
    const again = await recipes.get(id);
    assert.deepEqual([again.instructions, again.ingredients, again.yield], [instructions, ['Salt'], '4']);
    assert.deepEqual((await recipes.update(id, {instructions: []})).instructions, []);
    await recipes.update(id, {instructions});
    await recipes.delete(id);
    assert.deepEqual(await recipes.getAll(), {});
    await assert.rejects(recipes.create({title: ' '}), /title/);
  });
}

function umai(text) {
  const server = solidServer({'cookbook/ramen': text}), address = POD + 'cookbook/ramen';
  return {server, address, id: address + '#it', recipes: nativeRecipes({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID})};
}

test('a recipe of Umai keeps its steps, links and metadata when it changes', async () => {
  const {server, address, id, recipes} = umai(ramen);
  assert.deepEqual((await recipes.get(id)).instructions, ['Step 1', 'Step 2']);
  await recipes.update(id, {title: 'Better ramen', instructions: ['Step 2', 'Step 3']});
  const {body} = server.files.get(address);
  assert.deepEqual(parseRecipes(body, address)[0].recipe, {title: 'Better ramen', ingredients: ['Broth', 'Noodles'], instructions: ['Step 2', 'Step 3']});
  assert.match(body, /isReferencedBy/);
  assert.match(body, /instruction-step-2-metadata/);
  assert.doesNotMatch(body, /instruction-step-1/, 'a removed step goes with its metadata');
});

test('a recipe of Umai can be deleted, and only if the document holds nothing else', async () => {
  const {server, address, id, recipes} = umai(ramen);
  await recipes.delete(id);
  assert.ok(!server.files.has(address));
  const other = umai(ramen + '<#menu> <https://schema.org/name> "Menu" .');
  await assert.rejects(other.recipes.delete(other.id), /other data/);
});

test('a recipe with an edit history of a step is read, not changed', async () => {
  const {id, recipes} = umai(ramen + '<#op> a crdt:SetPropertyOperation ; crdt:resource <#instruction-step-1> ; crdt:property schema:text .');
  assert.equal((await recipes.get(id)).title, 'Ramen');
  await assert.rejects(recipes.update(id, {title: 'Other'}), /edit history/);
});

test('Atomic says that it has no type for recipes', () => {
  assert.throws(() => nativeRecipes({backend: 'atomic', store: atomicStore().store}), /no published type/);
});
