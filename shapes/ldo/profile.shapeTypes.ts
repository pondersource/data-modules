import type { ShapeType } from "@ldo/ldo";
import { profileSchema } from "./profile.schema";
import { profileContext } from "./profile.context";
import type { Profile } from "./profile.typings";

/**
 * =============================================================================
 * LDO ShapeTypes profile
 * =============================================================================
 */

/**
 * Profile ShapeType
 */
export const ProfileShapeType: ShapeType<Profile> = {
  schema: profileSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/profile.shex#Profile",
  context: profileContext,
};
