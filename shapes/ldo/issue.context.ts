import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * issueContext: JSONLD Context for issue
 * =============================================================================
 */
export const issueContext: LdoJsonldContext = {
  title: {
    "@id": "http://purl.org/dc/elements/1.1/title",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  description: {
    "@id": "http://www.w3.org/2005/01/wf/flow#description",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  created: {
    "@id": "http://purl.org/dc/terms/created",
    "@type": "http://www.w3.org/2001/XMLSchema#dateTime",
  },
  tracker: {
    "@id": "http://www.w3.org/2005/01/wf/flow#tracker",
    "@type": "@id",
  },
  comments: {
    "@id": "http://www.w3.org/2005/01/wf/flow#message",
    "@type": "@id",
    "@isCollection": true,
  },
};
