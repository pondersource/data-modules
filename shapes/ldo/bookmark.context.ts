import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * bookmarkContext: JSONLD Context for bookmark
 * =============================================================================
 */
export const bookmarkContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Bookmark: {
    "@id": "http://www.w3.org/2002/01/bookmark#Bookmark",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "http://purl.org/dc/terms/title",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      url: {
        "@id": "http://www.w3.org/2002/01/bookmark#recalls",
        "@type": "@id",
      },
      description: {
        "@id": "http://purl.org/dc/terms/description",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      tags: {
        "@id": "http://www.w3.org/2002/01/bookmark#hasTopic",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
        "@isCollection": true,
      },
      creator: {
        "@id": "http://purl.org/dc/terms/creator",
        "@type": "@id",
      },
      createdAt: {
        "@id": "http://purl.org/dc/terms/created",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      updatedAt: {
        "@id": "http://purl.org/dc/terms/updated",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
    },
  },
  title: {
    "@id": "http://purl.org/dc/terms/title",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  url: {
    "@id": "http://www.w3.org/2002/01/bookmark#recalls",
    "@type": "@id",
  },
  description: {
    "@id": "http://purl.org/dc/terms/description",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  tags: {
    "@id": "http://www.w3.org/2002/01/bookmark#hasTopic",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
    "@isCollection": true,
  },
  creator: {
    "@id": "http://purl.org/dc/terms/creator",
    "@type": "@id",
  },
  createdAt: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  updatedAt: {
    "@id": "http://purl.org/dc/terms/updated",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
};
