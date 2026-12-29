import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for task
 * =============================================================================
 */

/**
 * Task Type
 */
export interface Task {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<
    | {
        "@id": "Action";
      }
    | {
        "@id": "Vtodo";
      }
  >;
  title: string;
  description?: string;
  actionStatus?:
    | {
        "@id": "PotentialActionStatus";
      }
    | {
        "@id": "CompletedActionStatus";
      };
  status?: string;
  priority?: number;
  dueDate?: string;
  completedAt?: string;
}
