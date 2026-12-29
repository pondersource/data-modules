// SPDX-License-Identifier: MIT
/**
 * Bookmarks in the own format of Solid, LWS, NextGraph and Atomic. A record has
 * the field names of the Webmarks module: `url` and `title`, and optionally
 * `description`, `tags`, `creator`, `createdAt` and `updatedAt`.
 */
import {openNative, CREATED_AT, atomicDate} from '../../../native/src/index.js';
import {fieldsCodec, soukai} from '../../../native/src/fields.js';

const BOOKMARK = 'http://www.w3.org/2002/01/bookmark#';
const DCTERMS = 'http://purl.org/dc/terms/';
const AS = 'https://www.w3.org/ns/activitystreams#';

function checkBookmark(bookmark) {
  const {url, title, tags = []} = bookmark;
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || !URL.canParse(url)) throw Error('A bookmark needs a web address');
  if (typeof title !== 'string') throw Error('A bookmark needs a title');
  if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string' || !tag.trim())) throw Error('Tags must be a list of texts');
  return bookmark;
}

export function bookmarkRdfCodec(N3) {
  const codec = fieldsCodec({
    types: [BOOKMARK + 'Bookmark', BOOKMARK + 'BookMark', AS + 'Note'],
    fields: {
      title: {predicates: [DCTERMS + 'title', 'http://www.w3.org/2000/01/rdf-schema#label', AS + 'name']},
      url: {predicates: [BOOKMARK + 'recalls', AS + 'url'], as: 'link'},
      description: {predicates: [DCTERMS + 'description', AS + 'summary']},
      tags: {predicates: [BOOKMARK + 'hasTopic'], as: 'topic', many: true},
      creator: {predicates: [DCTERMS + 'creator', AS + 'actor', 'http://xmlns.com/foaf/0.1/maker'], as: 'link'},
      createdAt: {predicates: [DCTERMS + 'created', AS + 'published', ...soukai.createdAt], as: 'date'},
      updatedAt: {predicates: [DCTERMS + 'updated', AS + 'updated', ...soukai.updatedAt], as: 'date'}
    },
    partOf: soukai.partOf,
    checkChange: soukai.checkChange,
    // A Solid note is only a bookmark if it has a link. A title may be missing in other apps' data.
    skip: bookmark => !bookmark.url,
    check: bookmark => checkBookmark({title: '', ...bookmark}),
    // Many Solid apps keep all bookmarks in one document.
    shared: true
  }, N3);
  return {...codec, write(bookmark, options) {
    const now = new Date().toISOString();
    const createdAt = bookmark.createdAt || (options.text === undefined ? now : undefined);
    return codec.write({...bookmark, createdAt, updatedAt: now}, options);
  }};
}

const PROPERTIES = 'https://atomicdata.dev/properties/';
const NAME = PROPERTIES + 'name', DESCRIPTION = PROPERTIES + 'description', TAGS = PROPERTIES + 'tags';
const SHORTNAME = PROPERTIES + 'shortname';
const URL_PROPERTY = 'https://atomicdata.dev/property/url';

/** The same short names as Atomic makes itself. */
function shortname(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ||
    [...text.trim()].map(character => 'u' + character.codePointAt(0).toString(16)).join('-');
}

/** Rows of Atomic's built-in Bookmark class. `createdAt` is not in the class, but a row may have more than that. */
export const bookmarkAtomicCodec = {
  class: 'https://atomicdata.dev/class/Bookmark',
  title: 'Bookmarks',
  properties: [NAME, URL_PROPERTY, DESCRIPTION, TAGS, CREATED_AT],
  labels: {
    [TAGS]: {
      class: 'https://atomicdata.dev/classes/Tag',
      // A short name can not hold every text, so the exact one is the name.
      read: get => get(NAME) || get(SHORTNAME),
      write: text => ({[SHORTNAME]: shortname(text), [NAME]: text})
    }
  },
  read(get) {
    const bookmark = {title: get(NAME), url: get(URL_PROPERTY)};
    if (get(DESCRIPTION)) bookmark.description = get(DESCRIPTION);
    if (get(TAGS)?.length) bookmark.tags = get(TAGS);
    const createdAt = atomicDate.read(get(CREATED_AT));
    if (createdAt) bookmark.createdAt = createdAt;
    return checkBookmark(bookmark);
  },
  write(bookmark) {
    const {title, url, description, tags, createdAt, ...rest} = checkBookmark(bookmark);
    const other = Object.keys(rest).find(name => rest[name] !== undefined);
    if (other) throw Error('An Atomic bookmark has no place for "' + other + '"');
    return {
      [NAME]: title || url, [URL_PROPERTY]: url,
      ...(description ? {[DESCRIPTION]: description} : {}),
      ...(tags?.length ? {[TAGS]: [...new Set(tags)]} : {}),
      ...(createdAt ? {[CREATED_AT]: atomicDate.write(createdAt)} : {})
    };
  }
};

/** See `native/README.md` for `connection`. */
export function createNativeBookmarks(N3) {
  const type = {rdf: bookmarkRdfCodec(N3), atomic: bookmarkAtomicCodec, folder: 'bookmarks/'};
  return (connection, {permission} = {}) => openNative(connection, type, {N3, permission});
}
