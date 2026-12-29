import { IndexedFormula, lit, NamedNode, st, Statement, sym } from "rdflib";
import { bookm } from "./namespaces.js";

/** A tag that is a web address is stored as a link, any other tag as text. */
function tagNode(tag: string) {
  const isWebAddress =
    /^https?:\/\/[^\s<>"{}|\\^`]+$/i.test(tag) && URL.canParse(tag);
  return isWebAddress ? sym(tag) : lit(tag);
}

export function tagStatements(
  bookmarkNode: NamedNode,
  tags: string[],
): Statement[] {
  if (tags.some((tag) => typeof tag !== "string" || !tag.trim())) {
    throw new Error("tags must be a list of texts");
  }
  return [...new Set(tags)].map((tag) =>
    st(bookmarkNode, bookm("hasTopic"), tagNode(tag), bookmarkNode.doc()),
  );
}

export function storedTagStatements(
  store: IndexedFormula,
  bookmarkNode: NamedNode,
  document: NamedNode = bookmarkNode.doc(),
): Statement[] {
  return store
    .statementsMatching(bookmarkNode, bookm("hasTopic"), null, document)
    .filter(({ object }) => object.termType !== "BlankNode");
}
