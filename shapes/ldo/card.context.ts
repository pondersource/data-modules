import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * cardContext: JSONLD Context for card
 * =============================================================================
 */
export const cardContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Card: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#Card",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      front: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#front",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      back: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#back",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      frontImage: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#frontImage",
        "@type": "@id",
      },
      backImage: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#backImage",
        "@type": "@id",
      },
      frontNote: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#frontNote",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      backNote: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#backNote",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      frontLabel: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#frontLabel",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      backLabel: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#backLabel",
        "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
        "@isCollection": true,
      },
      textFormat: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#textFormat",
        "@isCollection": true,
      },
      retired: {
        "@id": "http://www.w3.org/2002/07/owl#deprecated",
        "@type": "http://www.w3.org/2001/XMLSchema#boolean",
      },
      createdAt: {
        "@id": "http://purl.org/dc/terms/created",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      formatVersion: {
        "@id": "https://solid-memo.com/ns/vocab/v1.ttl#formatVersion",
        "@type": "http://www.w3.org/2001/XMLSchema#integer",
      },
    },
  },
  front: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#front",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  back: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#back",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  frontImage: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#frontImage",
    "@type": "@id",
  },
  backImage: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#backImage",
    "@type": "@id",
  },
  frontNote: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#frontNote",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  backNote: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#backNote",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  frontLabel: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#frontLabel",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  backLabel: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#backLabel",
    "@type": "http://www.w3.org/1999/02/22-rdf-syntax-ns#langString",
    "@isCollection": true,
  },
  textFormat: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#textFormat",
    "@isCollection": true,
  },
  plainText: "https://solid-memo.com/ns/vocab/v1.ttl#plainText",
  markdown: "https://solid-memo.com/ns/vocab/v1.ttl#markdown",
  retired: {
    "@id": "http://www.w3.org/2002/07/owl#deprecated",
    "@type": "http://www.w3.org/2001/XMLSchema#boolean",
  },
  createdAt: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  formatVersion: {
    "@id": "https://solid-memo.com/ns/vocab/v1.ttl#formatVersion",
    "@type": "http://www.w3.org/2001/XMLSchema#integer",
  },
};
