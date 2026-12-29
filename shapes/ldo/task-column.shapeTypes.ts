import type { ShapeType } from "@ldo/ldo";
import { taskColumnSchema } from "./task-column.schema";
import { taskColumnContext } from "./task-column.context";
import type { TaskColumn, TaskCard } from "./task-column.typings";

/**
 * =============================================================================
 * LDO ShapeTypes task-column
 * =============================================================================
 */

/**
 * TaskColumn ShapeType
 */
export const TaskColumnShapeType: ShapeType<TaskColumn> = {
  schema: taskColumnSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/task-column.shex#TaskColumn",
  context: taskColumnContext,
};

/**
 * TaskCard ShapeType
 */
export const TaskCardShapeType: ShapeType<TaskCard> = {
  schema: taskColumnSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/task-column.shex#TaskCard",
  context: taskColumnContext,
};
