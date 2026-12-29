import type { ShapeType } from "@ldo/ldo";
import { recipeSchema } from "./recipe.schema";
import { recipeContext } from "./recipe.context";
import type { Recipe, RecipeStep } from "./recipe.typings";

/**
 * =============================================================================
 * LDO ShapeTypes recipe
 * =============================================================================
 */

/**
 * Recipe ShapeType
 */
export const RecipeShapeType: ShapeType<Recipe> = {
  schema: recipeSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/recipe.shex#Recipe",
  context: recipeContext,
};

/**
 * RecipeStep ShapeType
 */
export const RecipeStepShapeType: ShapeType<RecipeStep> = {
  schema: recipeSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/recipe.shex#RecipeStep",
  context: recipeContext,
};
