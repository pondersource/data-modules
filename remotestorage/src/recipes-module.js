// SPDX-License-Identifier: MIT
import {dataModule} from './data-module.js';
import {parseRecipes} from './recipes.js';
export {parseRecipes};
export const Recipes = /* @__PURE__ */ dataModule('recipes',['https://schema.org/Recipe'],{parseRecipes});
