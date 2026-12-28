# Native storage for data modules

A data module normally saves JSON files, which work on every remoteStorage.js
backend. Solid, LWS, NextGraph and Atomic also have a data format of their own.
This directory lets a module store records in that format, so that other apps on
the same backend can use them.

`openNative(connection, type, {N3, permission})` returns `get`, `getAll`,
`create`, `update` and `delete`. `type` holds two codecs and a folder name:

- `rdf`, for Solid, LWS and NextGraph: `types`, `read(text, {baseIRI})` and
  `write(record, {id, text})`. `write` gets the current document, so that it can
  keep what it does not know.
- `atomic`: `class`, `title`, `properties`, `read(get, {id})` and
  `write(record)`. Use published classes and properties.

[`calendar/vanilla/src/native.js`](../calendar/vanilla/src/native.js) is the
first example. The calling package supplies N3.

For a type with plain fields, `fieldsCodec` in [`src/fields.js`](src/fields.js)
makes the `rdf` codec from a list of fields and their predicates. See
[`bookmarks/native`](../bookmarks/native/src/index.js).

Optional parts of a codec:

- `rdf.fragment`: the name of a new record in its document, `#it` if left out.
- `rdf.describesDocument`: statements about the document itself, such as when it
  was made, do not keep a record from being deleted.
- `solid(documents, N3)`: wraps the documents of a Solid Pod, for data that other
  Solid apps spread over several documents. See
  [`contacts/native`](../contacts/native/src/address-books.js).
- A record API that does not fit one record for each document can use
  `openDocuments` and `withPermission` directly. See
  [`flashcards/native`](../flashcards/native/src/index.js).
- `rdf.shared`: records may share a document with others. Deleting one then
  removes only its own statements. Set this when other apps keep all records in
  one document.
- `rdf.partOf`: predicates with which a resource says that it belongs to a
  record, so that it is deleted along with it.
- `rdf.hasPart`: the other way round, such as the steps of a recipe. A `steps`
  field of `fieldsCodec` is a list that keeps its order.
- `rdf.partItems`: resources of one class that point to a record and belong to
  it, such as the times that a movie was watched. An `items` field of
  `fieldsCodec` is a list of those, with fields of their own.
- `atomic.labels`: a list of Atomic resources that the record holds as texts,
  such as tags. Existing ones are used again and missing ones are made.

Rules that hold for every type:

- Changes on Solid and LWS use `If-Match`. A document that changed elsewhere
  gives a `NativeConflict`, and nothing is overwritten.
- `delete` refuses a document that also holds other data, unless the codec is `shared`.
- NextGraph gets only the triples that changed, so that edits on two devices merge.
- A server may write a time in another way, such as `19:30:00Z` for `19:30:00.000Z`.
  Compare times as dates, not as texts.
- Atomic rows change only in the properties whose meaning changed.
- A document that can not be read is skipped and passed to `onUnreadable`.
- Signing in is up to the caller, who passes the backend's own fetch, session or store.

## Atomic drives without a server

Most drives on atomic.place have no server. No other program can reach them, so
native saving works there only for an app that runs inside Atomic. Such an app
passes the `store` that Atomic gives its `view`, and needs no permission or
parent. Its table then goes under the app:

```js
export async function view({root, store}) {
  const calendar = nativeCalendar({backend: 'atomic', store}, {timeZone: 'Europe/Amsterdam'});
}
```

Saving needs the published definitions of the type, so the device must be able
to load those from the site that has them.
