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

Rules that hold for every type:

- Changes on Solid and LWS use `If-Match`. A document that changed elsewhere
  gives a `NativeConflict`, and nothing is overwritten.
- `delete` refuses a document that also holds other data.
- NextGraph gets only the triples that changed, so that edits on two devices merge.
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
