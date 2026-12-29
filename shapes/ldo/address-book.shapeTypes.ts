import type { ShapeType } from "@ldo/ldo";
import { addressBookSchema } from "./address-book.schema";
import { addressBookContext } from "./address-book.context";
import type { AddressBook } from "./address-book.typings";

/**
 * =============================================================================
 * LDO ShapeTypes address-book
 * =============================================================================
 */

/**
 * AddressBook ShapeType
 */
export const AddressBookShapeType: ShapeType<AddressBook> = {
  schema: addressBookSchema,
  shape:
    "https://pondersource.github.io/data-modules/shapes/shex/address-book.shex#AddressBook",
  context: addressBookContext,
};
