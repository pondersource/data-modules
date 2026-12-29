import type { ShapeType } from "@ldo/ldo";
import { contactSchema } from "./contact.schema";
import { contactContext } from "./contact.context";
import type {
  Contact,
  EmailAddress,
  PhoneNumber,
  WebId,
} from "./contact.typings";

/**
 * =============================================================================
 * LDO ShapeTypes contact
 * =============================================================================
 */

/**
 * Contact ShapeType
 */
export const ContactShapeType: ShapeType<Contact> = {
  schema: contactSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/contact.shex#Contact",
  context: contactContext,
};

/**
 * EmailAddress ShapeType
 */
export const EmailAddressShapeType: ShapeType<EmailAddress> = {
  schema: contactSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/contact.shex#EmailAddress",
  context: contactContext,
};

/**
 * PhoneNumber ShapeType
 */
export const PhoneNumberShapeType: ShapeType<PhoneNumber> = {
  schema: contactSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/contact.shex#PhoneNumber",
  context: contactContext,
};

/**
 * WebId ShapeType
 */
export const WebIdShapeType: ShapeType<WebId> = {
  schema: contactSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/contact.shex#WebId",
  context: contactContext,
};
