import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * chatContext: JSONLD Context for chat
 * =============================================================================
 */
export const chatContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  LongChat: {
    "@id": "http://www.w3.org/ns/pim/meeting#LongChat",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "http://purl.org/dc/elements/1.1/title",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      author: {
        "@id": "http://purl.org/dc/elements/1.1/author",
        "@type": "@id",
      },
      created: {
        "@id": "http://purl.org/dc/elements/1.1/created",
        "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
      },
      participations: {
        "@id": "http://www.w3.org/2005/01/wf/flow#participation",
        "@type": "@id",
        "@isCollection": true,
      },
      sharedPreferences: {
        "@id": "http://www.w3.org/ns/ui#sharedPreferences",
        "@type": "@id",
      },
      messages: {
        "@id": "http://www.w3.org/2005/01/wf/flow#message",
        "@type": "@id",
        "@isCollection": true,
      },
    },
  },
  title: {
    "@id": "http://purl.org/dc/elements/1.1/title",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  author: {
    "@id": "http://purl.org/dc/elements/1.1/author",
    "@type": "@id",
  },
  created: {
    "@id": "http://purl.org/dc/elements/1.1/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  participations: {
    "@id": "http://www.w3.org/2005/01/wf/flow#participation",
    "@type": "@id",
    "@isCollection": true,
  },
  participant: {
    "@id": "http://www.w3.org/2005/01/wf/flow#participant",
    "@type": "@id",
  },
  startedAt: {
    "@id": "http://www.w3.org/2002/12/cal/ical#dtstart",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  backgroundColor: {
    "@id": "http://www.w3.org/ns/ui#backgroundColor",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  sharedPreferences: {
    "@id": "http://www.w3.org/ns/ui#sharedPreferences",
    "@type": "@id",
  },
  messages: {
    "@id": "http://www.w3.org/2005/01/wf/flow#message",
    "@type": "@id",
    "@isCollection": true,
  },
};
