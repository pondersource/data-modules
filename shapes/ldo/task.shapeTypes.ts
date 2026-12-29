import type { ShapeType } from "@ldo/ldo";
import { taskSchema } from "./task.schema";
import { taskContext } from "./task.context";
import type { Task } from "./task.typings";

/**
 * =============================================================================
 * LDO ShapeTypes task
 * =============================================================================
 */

/**
 * Task ShapeType
 */
export const TaskShapeType: ShapeType<Task> = {
  schema: taskSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/task.shex#Task",
  context: taskContext,
};
