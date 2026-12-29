# Implemented conventions
Implemented conventions

- [Bookmark](https://pdsinterop.org/conventions/bookmark/)

## Usage
To use the Bookmarks data module, first decide if you want to use it on top of:
* [@inrupt/solid-client](./vanilla)
* [rdflib](./rdflib)
* [soukai](./soukai)
* LDO (not implemented yet)

See the applicable subfolder

* If you're using `@inrupt/solid-client` you should pick `bookmarks/vanilla`.
* If you're using `soukai-solid` go ahead and pick `bookmarks/soukai`.
* as a rule of thumb, if you're new to solid and don't know which one to choose, pick the vanilla one.

## Bookmarks in the backend's own format

[`native`](./native) stores bookmarks so that other apps on the same backend can
use them, on Solid, LWS, NextGraph and Atomic. In the remoteStorage.js module it
is `rs.bookmarks.native(connection)`. See [`native/README.md`](../native/README.md)
for `connection`.

`bookmarksSession(remoteStorage, {onChange, onStatus})` from
`@pondersource/bookmarks-native/session` also works without a connection.

A record has `url` and `title`, and optionally `description`, `tags`, `creator`,
`createdAt` and `updatedAt`. These are the names that the Webmarks module uses.

- On Solid, LWS and NextGraph a bookmark is a `bookmark:Bookmark`. Notes with a
  link (`as:Note`) are read too. A tag that is a web address is stored as a link.
- Solid apps often keep all bookmarks in one document. Those are read, changed
  and deleted there, and the rest of the document stays. New ones get a document
  of their own.
- On Atomic it is a row of the built-in `Bookmark` class, with Atomic tags.
  `createdAt` is stored too: a row may have more than its class lists. There is
  no published property for `creator` and `updatedAt`, so saving those is refused.
- A `thumbnail` from Webmarks has no place in any of these formats and is refused.
- A bookmark with an edit history of another app (Soukai) is read, not changed.
- Existing Webmarks bookmarks stay where they are. Nothing is moved or copied.
