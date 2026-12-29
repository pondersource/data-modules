import type { LdoJsonldContext } from "@ldo/ldo";

/**
 * =============================================================================
 * addressBookContext: JSONLD Context for address-book
 * =============================================================================
 */
export const addressBookContext: LdoJsonldContext = {
  type: {
    "@id": "@type",
    "@isCollection": true,
  },
  AddressBook: {
    "@id": "http://www.w3.org/2006/vcard/ns#AddressBook",
    "@context": {
      type: {
        "@id": "@type",
        "@isCollection": true,
      },
      title: {
        "@id": "http://purl.org/dc/elements/1.1/title",
        "@type": "http://www.w3.org/2001/XMLSchema#string",
      },
      people: {
        "@id": "http://www.w3.org/2006/vcard/ns#nameEmailIndex",
        "@type": "@id",
      },
      groups: {
        "@id": "http://www.w3.org/2006/vcard/ns#groupIndex",
        "@type": "@id",
      },
    },
  },
  title: {
    "@id": "http://purl.org/dc/elements/1.1/title",
    "@type": "http://www.w3.org/2001/XMLSchema#string",
  },
  people: {
    "@id": "http://www.w3.org/2006/vcard/ns#nameEmailIndex",
    "@type": "@id",
  },
  groups: {
    "@id": "http://www.w3.org/2006/vcard/ns#groupIndex",
    "@type": "@id",
  },
};
