import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for address-book
 * =============================================================================
 */

/**
 * AddressBook Type
 */
export interface AddressBook {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "AddressBook";
  }>;
  title: string;
  people: {
    "@id": string;
  };
  groups: {
    "@id": string;
  };
}
