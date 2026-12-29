import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for issue
 * =============================================================================
 */

/**
 * Issue Type
 */
export interface Issue {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  title: string;
  description?: string;
  created: string;
  tracker: {
    "@id": string;
  };
  comments?: LdSet<{
    "@id": string;
  }>;
}
