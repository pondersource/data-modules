import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * contactGroupContext: JSONLD Context for contact-group
 * =============================================================================
 */
export const contactGroupContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Group: {
    "@id": "http://www.w3.org/2006/vcard/ns#Group",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      name: {
        "@id": "http://www.w3.org/2006/vcard/ns#fn",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      members: {
        "@id": "http://www.w3.org/2006/vcard/ns#hasMember",
        "@type": "@id",
        "@isCollection": true,
      },
    },
  },
  name: {
    "@id": "http://www.w3.org/2006/vcard/ns#fn",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  members: {
    "@id": "http://www.w3.org/2006/vcard/ns#hasMember",
    "@type": "@id",
    "@isCollection": true,
  },
};
