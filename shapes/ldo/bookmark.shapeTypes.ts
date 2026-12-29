import type { ShapeType } from "@ldo/ldo";
import { bookmarkSchema } from "./bookmark.schema";
import { bookmarkContext } from "./bookmark.context";
import type { Bookmark } from "./bookmark.typings";

/**
 * =============================================================================
 * LDO ShapeTypes bookmark
 * =============================================================================
 */

/**
 * Bookmark ShapeType
 */
export const BookmarkShapeType: ShapeType<Bookmark> = {
  schema: bookmarkSchema,
  shape: "https://pondersource.com/ns/shapes/shex/bookmark.shex#Bookmark",
  context: bookmarkContext,
};
