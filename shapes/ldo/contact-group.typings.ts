import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for contact-group
 * =============================================================================
 */

/**
 * ContactGroup Type
 */
export interface ContactGroup {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Group";
  }>;
  name: string;
  members?: LdSet<{
    "@id": string;
  }>;
}
