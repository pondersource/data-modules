import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * movieContext: JSONLD Context for movie
 * =============================================================================
 */
export const movieContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Movie: {
    "@id": "https://schema.org/Movie",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      name: {
        "@id": "https://schema.org/name",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      description: {
        "@id": "https://schema.org/description",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      published: {
        "@id": "https://schema.org/datePublished",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      image: {
        "@id": "https://schema.org/image",
        "@type": "@id",
      },
      sameAs: {
        "@id": "https://schema.org/sameAs",
        "@type": "@id",
        "@isCollection": true,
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
  name: {
    "@id": "https://schema.org/name",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  description: {
    "@id": "https://schema.org/description",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  published: {
    "@id": "https://schema.org/datePublished",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  image: {
    "@id": "https://schema.org/image",
    "@type": "@id",
  },
  sameAs: {
    "@id": "https://schema.org/sameAs",
    "@type": "@id",
    "@isCollection": true,
  },
  createdAt: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  updatedAt: {
    "@id": "http://purl.org/dc/terms/modified",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  WatchAction: {
    "@id": "https://schema.org/WatchAction",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      of: {
        "@id": "https://schema.org/object",
        "@type": "@id",
      },
      endTime: {
        "@id": "https://schema.org/endTime",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      startTime: {
        "@id": "https://schema.org/startTime",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      createdAt: {
        "@id": "http://purl.org/dc/terms/created",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
    },
  },
  of: {
    "@id": "https://schema.org/object",
    "@type": "@id",
  },
  endTime: {
    "@id": "https://schema.org/endTime",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  startTime: {
    "@id": "https://schema.org/startTime",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
};
