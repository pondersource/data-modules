import type { ShapeType } from "@ldo/ldo";
import { noteSchema } from "./note.schema";
import { noteContext } from "./note.context";
import type { Note } from "./note.typings";

/**
 * =============================================================================
 * LDO ShapeTypes note
 * =============================================================================
 */

/**
 * Note ShapeType
 */
export const NoteShapeType: ShapeType<Note> = {
  schema: noteSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/note.shex#Note",
  context: noteContext,
};
