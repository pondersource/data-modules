import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * contactContext: JSONLD Context for contact
 * =============================================================================
 */
export const contactContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  Individual: {
    "@id": "http://www.w3.org/2006/vcard/ns#Individual",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      name: {
        "@id": "http://www.w3.org/2006/vcard/ns#fn",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      emails: {
        "@id": "http://www.w3.org/2006/vcard/ns#hasEmail",
        "@type": "@id",
        "@isCollection": true,
      },
      phoneNumbers: {
        "@id": "http://www.w3.org/2006/vcard/ns#hasTelephone",
        "@type": "@id",
        "@isCollection": true,
      },
      webIds: {
        "@id": "http://www.w3.org/2006/vcard/ns#url",
        "@type": "@id",
        "@isCollection": true,
      },
      organization: {
        "@id": "http://www.w3.org/2006/vcard/ns#organization-name",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      role: {
        "@id": "http://www.w3.org/2006/vcard/ns#role",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      note: {
        "@id": "http://www.w3.org/2006/vcard/ns#note",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
    },
  },
  name: {
    "@id": "http://www.w3.org/2006/vcard/ns#fn",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  emails: {
    "@id": "http://www.w3.org/2006/vcard/ns#hasEmail",
    "@type": "@id",
    "@isCollection": true,
  },
  value: {
    "@id": "http://www.w3.org/2006/vcard/ns#value",
    "@type": "@id",
  },
  phoneNumbers: {
    "@id": "http://www.w3.org/2006/vcard/ns#hasTelephone",
    "@type": "@id",
    "@isCollection": true,
  },
  webIds: {
    "@id": "http://www.w3.org/2006/vcard/ns#url",
    "@type": "@id",
    "@isCollection": true,
  },
  WebID: {
    "@id": "http://www.w3.org/2006/vcard/ns#WebID",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      value: {
        "@id": "http://www.w3.org/2006/vcard/ns#value",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
    },
  },
  organization: {
    "@id": "http://www.w3.org/2006/vcard/ns#organization-name",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  role: {
    "@id": "http://www.w3.org/2006/vcard/ns#role",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  note: {
    "@id": "http://www.w3.org/2006/vcard/ns#note",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
};
