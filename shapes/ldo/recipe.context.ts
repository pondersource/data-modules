import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * recipeContext: JSONLD Context for recipe
 * =============================================================================
 */
export const recipeContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Recipe: {
    "@id": "https://schema.org/Recipe",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "https://schema.org/name",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      description: {
        "@id": "https://schema.org/description",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      ingredients: {
        "@id": "https://schema.org/recipeIngredient",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
        "@isCollection": true,
      },
      instructions: {
        "@id": "https://schema.org/recipeInstructions",
        "@type": "@id",
        "@isCollection": true,
      },
      yield: {
        "@id": "https://schema.org/recipeYield",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      prepTime: {
        "@id": "https://schema.org/prepTime",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      cookTime: {
        "@id": "https://schema.org/cookTime",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      totalTime: {
        "@id": "https://schema.org/totalTime",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      image: {
        "@id": "https://schema.org/image",
        "@type": "@id",
      },
      createdAt: {
        "@id": "http://purl.org/dc/terms/created",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      updatedAt: {
        "@id": "http://purl.org/dc/terms/modified",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
    },
  },
  title: {
    "@id": "https://schema.org/name",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  description: {
    "@id": "https://schema.org/description",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  ingredients: {
    "@id": "https://schema.org/recipeIngredient",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
    "@isCollection": true,
  },
  instructions: {
    "@id": "https://schema.org/recipeInstructions",
    "@type": "@id",
    "@isCollection": true,
  },
  HowToStep: {
    "@id": "https://schema.org/HowToStep",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      text: {
        "@id": "https://schema.org/text",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      position: {
        "@id": "https://schema.org/position",
        "@type": "http://www.w3.org/2001/XMLSchema#integer",
      },
    },
  },
  text: {
    "@id": "https://schema.org/text",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  position: {
    "@id": "https://schema.org/position",
    "@type": "http://www.w3.org/2001/XMLSchema#integer",
  },
  yield: {
    "@id": "https://schema.org/recipeYield",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  prepTime: {
    "@id": "https://schema.org/prepTime",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  cookTime: {
    "@id": "https://schema.org/cookTime",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  totalTime: {
    "@id": "https://schema.org/totalTime",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  image: {
    "@id": "https://schema.org/image",
    "@type": "@id",
  },
  createdAt: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  updatedAt: {
    "@id": "http://purl.org/dc/terms/modified",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
};
