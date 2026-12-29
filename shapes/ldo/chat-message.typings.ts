import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for chat-message
 * =============================================================================
 */

/**
 * ChatMessage Type
 */
export interface ChatMessage {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  content: string;
  author: {
    "@id": string;
  };
  created: string;
}
