import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for profile
 * =============================================================================
 */

/**
 * Profile Type
 */
export interface Profile {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  name?: string;
  formattedName?: string;
}
