import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * profileContext: JSONLD Context for profile
 * =============================================================================
 */
export const profileContext: LdoJsonldContext = {
  name: {
    "@id": "http://xmlns.com/foaf/0.1/name",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  formattedName: {
    "@id": "http://www.w3.org/2006/vcard/ns#fn",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
};
