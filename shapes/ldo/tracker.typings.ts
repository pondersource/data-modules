import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for tracker
 * =============================================================================
 */

/**
 * Tracker Type
 */
export interface Tracker {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Tracker";
  }>;
  title?: string;
  author?: {
    "@id": string;
  };
  created?: string;
  issueClass: {
    "@id": string;
  };
  initialState?: {
    "@id": string;
  };
  assigneeClass?: {
    "@id": string;
  };
  stateStore: {
    "@id": string;
  };
}
