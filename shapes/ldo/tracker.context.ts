import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * trackerContext: JSONLD Context for tracker
 * =============================================================================
 */
export const trackerContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Tracker: {
    "@id": "http://www.w3.org/2005/01/wf/flow#Tracker",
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
      issueClass: {
        "@id": "http://www.w3.org/2005/01/wf/flow#issueClass",
        "@type": "@id",
      },
      initialState: {
        "@id": "http://www.w3.org/2005/01/wf/flow#initialState",
        "@type": "@id",
      },
      assigneeClass: {
        "@id": "http://www.w3.org/2005/01/wf/flow#assigneeClass",
        "@type": "@id",
      },
      stateStore: {
        "@id": "http://www.w3.org/2005/01/wf/flow#stateStore",
        "@type": "@id",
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
  issueClass: {
    "@id": "http://www.w3.org/2005/01/wf/flow#issueClass",
    "@type": "@id",
  },
  initialState: {
    "@id": "http://www.w3.org/2005/01/wf/flow#initialState",
    "@type": "@id",
  },
  assigneeClass: {
    "@id": "http://www.w3.org/2005/01/wf/flow#assigneeClass",
    "@type": "@id",
  },
  stateStore: {
    "@id": "http://www.w3.org/2005/01/wf/flow#stateStore",
    "@type": "@id",
  },
};
