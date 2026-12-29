import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for bookmark
 * =============================================================================
 */

/**
 * Bookmark Type
 */
export interface Bookmark {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Bookmark";
  }>;
  title?: string;
  url: {
    "@id": string;
  };
  description?: string;
  tags?: LdSet<
    | string
    | {
        "@id": string;
      }
  >;
  creator?: {
    "@id": string;
  };
  createdAt?: string;
  updatedAt?: string;
}
