import {
  Thing,
  addUrl,
  addStringNoLocale,
  getLiteralAll,
  getNamedNodeAll,
  removeLiteral,
  removeNamedNode,
} from "@inrupt/solid-client";
import { BOOKMARK } from "@inrupt/vocab-common-rdf";
import { isValidUrl } from "./utils";

/** A tag that is a web address is stored as a link, any other tag as text. */
const isWebAddress = (tag: string) =>
  /^https?:\/\/[^\s<>"{}|\\^`]+$/i.test(tag) && isValidUrl(tag);

const unique = (tags: string[]) => [...new Set(tags)];

/**
 * All tags of a bookmark: links first, then texts, each in alphabetical order.
 * RDF keeps no order, and `topic` has to be the same tag every time.
 * @internal
 */
export function readTags(thing: Thing): string[] {
  return unique([
    ...getNamedNodeAll(thing, BOOKMARK.hasTopic).map(node => node.value).sort(),
    ...getLiteralAll(thing, BOOKMARK.hasTopic).map(literal => literal.value).sort(),
  ]);
}

/**
 * The tags that a bookmark should get, or undefined to leave them as they are.
 *
 * An app that knows only `topic` has seen only the first tag, so its change
 * replaces that one. Such an app may also pass back the `tags` that it read;
 * `tags` that are the same as the stored ones are therefore not a change.
 * @internal
 */
export function changedTags(
  stored: string[],
  { topic, tags }: { topic?: string; tags?: string[] },
): string[] | undefined {
  if (tags) {
    checkTags(tags);
    const wanted = new Set(tags);
    if (wanted.size !== stored.length || stored.some(tag => !wanted.has(tag))) return [...wanted];
  }
  if (topic && !stored.includes(topic)) return [topic, ...stored.slice(1)];
  return undefined;
}

/** @internal */
export function checkTags(tags: string[]): void {
  if (!Array.isArray(tags) || tags.some(tag => typeof tag !== "string" || !tag.trim()))
    throw new Error("tags must be a list of texts");
}

/**
 * Tags that stay are not written again, so they keep a language or an unusual address.
 * @internal
 */
export function writeTags<T extends Thing>(thing: T, tags: string[]): T {
  const stored = readTags(thing);
  for (const node of getNamedNodeAll(thing, BOOKMARK.hasTopic))
    if (!tags.includes(node.value)) thing = removeNamedNode(thing, BOOKMARK.hasTopic, node);
  for (const literal of getLiteralAll(thing, BOOKMARK.hasTopic))
    if (!tags.includes(literal.value)) thing = removeLiteral(thing, BOOKMARK.hasTopic, literal);
  for (const tag of unique(tags)) {
    if (stored.includes(tag)) continue;
    thing = isWebAddress(tag)
      ? addUrl(thing, BOOKMARK.hasTopic, tag)
      : addStringNoLocale(thing, BOOKMARK.hasTopic, tag);
  }
  return thing;
}
