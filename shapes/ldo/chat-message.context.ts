import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * chatMessageContext: JSONLD Context for chat-message
 * =============================================================================
 */
export const chatMessageContext: LdoJsonldContext = {
  content: {
    "@id": "http://rdfs.org/sioc/ns#content",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  author: {
    "@id": "http://xmlns.com/foaf/0.1/maker",
    "@type": "@id",
  },
  created: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
};
