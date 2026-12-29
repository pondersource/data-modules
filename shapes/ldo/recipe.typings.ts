import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for recipe
 * =============================================================================
 */

/**
 * Recipe Type
 */
export interface Recipe {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Recipe";
  }>;
  title: string;
  description?: string;
  ingredients?: LdSet<string>;
  instructions?: LdSet<RecipeStep>;
  yield?: string;
  prepTime?: string;
  cookTime?: string;
  totalTime?: string;
  image?: {
    "@id": string;
  };
  createdAt?: string;
  updatedAt?: string;
}

/**
 * RecipeStep Type
 */
export interface RecipeStep {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "HowToStep";
  }>;
  text: string;
  position: number;
}
