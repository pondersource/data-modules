import type { ShapeType } from "@ldo/ldo";
import { contactGroupSchema } from "./contact-group.schema";
import { contactGroupContext } from "./contact-group.context";
import type { ContactGroup } from "./contact-group.typings";

/**
 * =============================================================================
 * LDO ShapeTypes contact-group
 * =============================================================================
 */

/**
 * ContactGroup ShapeType
 */
export const ContactGroupShapeType: ShapeType<ContactGroup> = {
  schema: contactGroupSchema,
  shape:
    "https://pondersource.com/ns/shapes/shex/contact-group.shex#ContactGroup",
  context: contactGroupContext,
};
