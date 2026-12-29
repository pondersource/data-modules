import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for event
 * =============================================================================
 */

/**
 * Event Type
 */
export interface Event {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Vevent";
  }>;
  uid: string;
  title?: string;
  description?: string;
  location?: string;
  duration?: string;
  start: string;
  end?: string;
  recurrenceId?: string;
  startTimezone?: string;
  endTimezone?: string;
  recurrenceIdTimezone?: string;
  rules?: LdSet<string>;
  recurrence?: string;
  sources?: string;
}
