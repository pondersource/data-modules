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

## Without a connection

The records above need a connection for every call. `nativeSession` puts a copy
on the device in front of them, for apps that must keep working offline:

```js
const session = nativeSession(remoteStorage, {
  name: 'notes',                              // one for each data type
  open: connection => nativeNotes(connection, {N3}),
  identity: ['content'],                      // tells whether two records are the same one
  onChange: ({id, record, origin}) => {},     // origin is 'device' or 'storage'
  onStatus: ({connected, syncing, unsent, errors, error}) => {}
});
const notes = session.current;                // undefined on a storage without a format of its own
```

`notes` has `list`, `get`, `create`, `update` and `delete`, which answer from the
device and need no connection. `notesSession` and `bookmarksSession` have the
options filled in, and N3 included.

- `session.current` changes with the storage that is connected, so ask for it on
  every use. It is there again when the page opens, before the login is done.
- `list()` gives entries with an `id` that stays the same on this device, also
  after the storage chose an address. Other devices know a record by its
  `nativeId`, so use that for state that an app shares between devices.
- A record that changed in two places, in one of the `keepBoth` fields, is kept
  twice. A change wins over a delete.
- What a storage refuses stays on the device and has an `error`. Show it. A
  record that it refuses to delete comes back with one. `revert(id)` gives up a
  change that was not sent.
- `onChange` also tells about changes that another tab of the browser made.
- A change is sent within a second or two. What others changed is read every five
  minutes and when the person returns to the page, because that takes a request
  for each record. `session.sync()` does it at once.
- Fields that the storage has no place for are gone after a save. Keep those in
  another way, such as the cursor position.
- After a disconnect only unsent changes stay on the device. They are sent when
  the same account is connected again.
- Two devices that make the same record before they sync make two.

### Existing data

Nothing is moved by itself. An app shows its old records next to the native
ones, saves a change where the record came from, and may offer to move them:

```js
const id = await notes.adopt(record, {except: ['cursorPos']});
// Only now the original may be deleted.
```

`adopt` resolves when the record was read back complete. It rejects, and leaves
no copy, when the storage has no place for a field, and then `error.lost` names
the fields. Leave such a record where it is. After an interruption `adopt` finds
the copy it already made.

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
