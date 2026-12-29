import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for note
 * =============================================================================
 */

/**
 * Note Type
 */
export interface Note {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "TextDigitalDocument";
  }>;
  content: string;
  title?: string;
  mimeType?: string;
  created?: string;
  lastEdited?: string;
}
