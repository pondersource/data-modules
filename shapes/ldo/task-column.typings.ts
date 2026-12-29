import type { LdoJsonldContext, LdSet } from "@ldo/ldo";

/**
 * =============================================================================
 * Typescript Typings for task-column
 * =============================================================================
 */

/**
 * TaskColumn Type
 */
export interface TaskColumn {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Tracker";
  }>;
  title: string;
  created?: string;
  initialState?: string;
  cards?: LdSet<TaskCard>;
}

/**
 * TaskCard Type
 */
export interface TaskCard {
  "@id"?: string;
  "@context"?: LdoJsonldContext;
  type: LdSet<{
    "@id": "Vtodo";
  }>;
  title: string;
  description?: string;
  status?: string;
  dueDate?: string;
  created?: string;
  modified?: string;
}
