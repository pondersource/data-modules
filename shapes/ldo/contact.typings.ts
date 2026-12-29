import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for contact
 * =============================================================================
 */

/**
 * Contact Type
 */
export interface Contact {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Individual";
  }>;
  name: string;
  emails?: LdSet<EmailAddress>;
  phoneNumbers?: LdSet<PhoneNumber>;
  webIds?: LdSet<WebId>;
  organization?: string;
  role?: string;
  note?: string;
}

/**
 * EmailAddress Type
 */
export interface EmailAddress {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  value: {
    "@id": string;
  };
}

/**
 * PhoneNumber Type
 */
export interface PhoneNumber {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  value: {
    "@id": string;
  };
}

/**
 * WebId Type
 */
export interface WebId {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "WebID";
  }>;
  value: string;
}
