import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * deckContext: JSONLD Context for deck
 * =============================================================================
 */
export const deckContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Deck: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#Deck",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "http://purl.org/dc/terms/title",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      description: {
        "@id": "http://purl.org/dc/terms/description",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      studyDirection: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#studyDirection",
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
      formatVersion: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#formatVersion",
        "@type": "http://www.w3.org/2001/XMLSchema#integer",
      },
      cards: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#cardsDocument",
        "@type": "@id",
      },
      reviews: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#reviewsDocument",
        "@type": "@id",
      },
    },
  },
  Dataset: {
    "@id": "http://www.w3.org/ns/dcat#Dataset",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "http://purl.org/dc/terms/title",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      description: {
        "@id": "http://purl.org/dc/terms/description",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      studyDirection: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#studyDirection",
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
      formatVersion: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#formatVersion",
        "@type": "http://www.w3.org/2001/XMLSchema#integer",
      },
      cards: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#cardsDocument",
        "@type": "@id",
      },
      reviews: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#reviewsDocument",
        "@type": "@id",
      },
    },
  },
  title: {
    "@id": "http://purl.org/dc/terms/title",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  description: {
    "@id": "http://purl.org/dc/terms/description",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  studyDirection: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#studyDirection",
    "@isCollection": true,
  },
  frontToBack: "https://solid-memo.com/ns/vocab/v1.ttl#frontToBack",
  backToFront: "https://solid-memo.com/ns/vocab/v1.ttl#backToFront",
  bidirectional: "https://solid-memo.com/ns/vocab/v1.ttl#bidirectional",
  createdAt: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  updatedAt: {
    "@id": "http://purl.org/dc/terms/modified",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  formatVersion: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#formatVersion",
    "@type": "http://www.w3.org/2001/XMLSchema#integer",
  },
  cards: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#cardsDocument",
    "@type": "@id",
  },
  reviews: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#reviewsDocument",
    "@type": "@id",
  },
};
