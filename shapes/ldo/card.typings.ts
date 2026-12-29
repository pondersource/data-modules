import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for card
 * =============================================================================
 */

/**
 * Card Type
 */
export interface Card {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Card";
  }>;
  front?: LdSet<string>;
  back?: LdSet<string>;
  frontImage?: {
    "@id": string;
  };
  backImage?: {
    "@id": string;
  };
  frontNote?: LdSet<string>;
  backNote?: LdSet<string>;
  frontLabel?: LdSet<string>;
  backLabel?: LdSet<string>;
  textFormat?:
    | {
        "@id": "plainText";
      }
    | {
        "@id": "markdown";
      };
  retired?: boolean;
  createdAt?: string;
  formatVersion: number;
}
