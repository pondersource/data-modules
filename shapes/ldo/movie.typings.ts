import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for movie
 * =============================================================================
 */

/**
 * Movie Type
 */
export interface Movie {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Movie";
  }>;
  name: string;
  description?: string;
  published?: string;
  image?: {
    "@id": string;
  };
  sameAs?: LdSet<{
    "@id": string;
  }>;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * WatchAction Type
 */
export interface WatchAction {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "WatchAction";
  }>;
  of: {
    "@id": string;
  };
  endTime?: string;
  startTime?: string;
  createdAt?: string;
}
