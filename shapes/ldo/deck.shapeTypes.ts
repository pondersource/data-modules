import type { ShapeType } from "@ldo/ldo";
import { deckSchema } from "./deck.schema";
import { deckContext } from "./deck.context";
import type { Deck } from "./deck.typings";

/**
 * =============================================================================
 * LDO ShapeTypes deck
 * =============================================================================
 */

/**
 * Deck ShapeType
 */
export const DeckShapeType: ShapeType<Deck> = {
  schema: deckSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/deck.shex#Deck",
  context: deckContext,
};
