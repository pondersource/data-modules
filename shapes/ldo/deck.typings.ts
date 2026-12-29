import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for deck
 * =============================================================================
 */

/**
 * Deck Type
 */
export interface Deck {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<
    | {
        "@id": "Deck";
      }
    | {
        "@id": "Dataset";
      }
  >;
  title: LdSet<string>;
  description: LdSet<string>;
  studyDirection:
    | {
        "@id": "frontToBack";
      }
    | {
        "@id": "backToFront";
      }
    | {
        "@id": "bidirectional";
      };
  createdAt?: string;
  updatedAt?: string;
  formatVersion: number;
  cards: {
    "@id": string;
  };
  reviews: {
    "@id": string;
  };
}
