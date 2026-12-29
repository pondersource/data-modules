import type { ShapeType } from "@ldo/ldo";
import { trackerSchema } from "./tracker.schema";
import { trackerContext } from "./tracker.context";
import type { Tracker } from "./tracker.typings";

/**
 * =============================================================================
 * LDO ShapeTypes tracker
 * =============================================================================
 */

/**
 * Tracker ShapeType
 */
export const TrackerShapeType: ShapeType<Tracker> = {
  schema: trackerSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/tracker.shex#Tracker",
  context: trackerContext,
};
