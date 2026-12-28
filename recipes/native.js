// SPDX-License-Identifier: MIT
/**
 * Recipes as schema.org data on Solid, LWS and NextGraph, as Umai writes them.
 * A record has the field names of `parseRecipes`. Atomic has no published type
 * for recipes yet.
 */
import {openNative} from '../native/src/index.js';
import {fieldsCodec, soukai} from '../native/src/fields.js';

const SCHEMA = 'https://schema.org/', DCTERMS = 'http://purl.org/dc/terms/';
const field = (name, options) => ({predicates: [SCHEMA + name], ...options});

function checkRecipe(recipe) {
  if (typeof recipe.title !== 'string' || !recipe.title.trim()) throw Error('A recipe needs a title');
  for (const name of ['ingredients', 'instructions']) {
    const list = recipe[name] ?? [];
    if (!Array.isArray(list) || list.some(item => typeof item !== 'string' || !item.trim())) throw Error('The ' + name + ' must be a list of texts');
  }
  return recipe;
}

export function recipeRdfCodec(N3) {
  const codec = fieldsCodec({
    types: [SCHEMA + 'Recipe'],
    fields: {
      title: field('name'),
      description: field('description'),
      ingredients: field('recipeIngredient', {many: true}),
      instructions: field('recipeInstructions', {
        steps: {type: SCHEMA + 'HowToStep', text: SCHEMA + 'text', position: SCHEMA + 'position'}
      }),
      yield: field('recipeYield'),
      prepTime: field('prepTime'),
      cookTime: field('cookTime'),
      totalTime: field('totalTime'),
      image: field('image', {as: 'link'}),
      createdAt: {predicates: [DCTERMS + 'created', ...soukai.createdAt], as: 'date'},
      updatedAt: {predicates: [DCTERMS + 'modified', ...soukai.updatedAt], as: 'date'}
    },
    partOf: soukai.partOf,
    checkChange: soukai.checkChange,
    check: checkRecipe
  }, N3);
  return {
    ...codec,
    read: (text, options) => codec.read(text, options).map(({id, record, error}) =>
      error ? {id, error} : {id, record: {...record, ingredients: record.ingredients || [], instructions: record.instructions || []}}),
    write(recipe, options) {
      const now = new Date().toISOString();
      const createdAt = recipe.createdAt || (options.text === undefined ? now : undefined);
      return codec.write({...recipe, createdAt, updatedAt: now}, options);
    }
  };
}

/** See `native/README.md` for `connection`. */
export function createNativeRecipes(N3) {
  const type = {rdf: recipeRdfCodec(N3), folder: 'cookbook/'};
  return (connection, {permission} = {}) => openNative(connection, type, {N3, permission});
}
