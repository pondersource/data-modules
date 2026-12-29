import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * noteContext: JSONLD Context for note
 * =============================================================================
 */
export const noteContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  TextDigitalDocument: {
    "@id": "http://schema.org/TextDigitalDocument",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      content: {
        "@id": "http://schema.org/text",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      title: {
        "@id": "http://schema.org/headline",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      mimeType: {
        "@id": "http://schema.org/encodingFormat",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      created: {
        "@id": "http://schema.org/dateCreated",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      lastEdited: {
        "@id": "http://schema.org/dateModified",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
    },
  },
  content: {
    "@id": "http://schema.org/text",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  title: {
    "@id": "http://schema.org/headline",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  mimeType: {
    "@id": "http://schema.org/encodingFormat",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  created: {
    "@id": "http://schema.org/dateCreated",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  lastEdited: {
    "@id": "http://schema.org/dateModified",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
};
