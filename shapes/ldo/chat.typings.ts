import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for chat
 * =============================================================================
 */

/**
 * Chat Type
 */
export interface Chat {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "LongChat";
  }>;
  title: string;
  author?: {
    "@id": string;
  };
  created?: string;
  participations?: LdSet<ChatParticipation>;
  sharedPreferences?: {
    "@id": string;
  };
  messages?: LdSet<{
    "@id": string;
  }>;
}

/**
 * ChatParticipation Type
 */
export interface ChatParticipation {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  participant: {
    "@id": string;
  };
  startedAt: string;
  backgroundColor?: string;
}
