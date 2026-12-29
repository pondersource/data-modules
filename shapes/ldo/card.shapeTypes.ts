import type { ShapeType } from "@ldo/ldo";
import { cardSchema } from "./card.schema";
import { cardContext } from "./card.context";
import type { Card } from "./card.typings";

/**
 * =============================================================================
 * LDO ShapeTypes card
 * =============================================================================
 */

/**
 * Card ShapeType
 */
export const CardShapeType: ShapeType<Card> = {
  schema: cardSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/card.shex#Card",
  context: cardContext,
};
