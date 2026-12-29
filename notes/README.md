# Notes data module

One storage format for notes apps, so that a note made in one app can be opened
and edited in another. The format is the one that
[Litewrite](https://github.com/litewrite/litewrite) defined in
[remotestorage-module-documents](https://github.com/litewrite/remotestorage-module-documents)
and that [Notes Together](https://github.com/DougReeder/notes-together) also
uses. This module adds no new folder and no new type.

```js
import {Notes} from '@pondersource/notes-module';
const rs = new RemoteStorage({modules: [Notes]});
rs.access.claim('documents', 'rw');
rs.caching.enable('/documents/notes/');

const notes = rs.documents.notes;
const {id} = await notes.create({content: 'Buy milk', mimeType: 'text/plain'});
await notes.update(id, {content: 'Buy milk and bread'});
notes.on('change', ({id, origin, newValue}) => {});
```

`update` changes only the fields you give it and keeps the rest, so an app does
not damage what it does not understand. `set` replaces the whole document.
`publicPages` stores web pages of shared notes under `/public/documents/notes/`.

## Format

Each note is one JSON document at `/documents/notes/<id>`.

| Field | Meaning |
| --- | --- |
| `id` | The last part of the path. Use a UUID: Notes Together gives a note with another kind of id a new one. |
| `content` | The text. Required. |
| `mimeType` | What `content` is: `text/plain` when absent, `text/markdown`, or `text/html` for rich text from Notes Together. |
| `title` | Plain text, for lists. Derived from `content`, never the only copy of something. Required. |
| `lastEdited` | Milliseconds since 1970. Required. The later one wins when two devices edit a note. |
| `created` | When the note was made (ISO 8601). Optional, new in this module. |
| `date` | The date the person gave the note in Notes Together. Optional. |
| `isLocked` | The note is locked in Notes Together. Optional. |
| `public`, `cursorPos` | Used by Litewrite. Optional. |

Rules for apps:

- Keep fields you don't know. Notes Together does not do this yet: it drops them
  when it saves. Keep state that must not get lost, such as whether a note is
  published, in a folder of your own app.
- Keep `mimeType` when you edit. An app without rich text can show HTML as its
  source.
- Ignore subfolders. `savedSearches/` belongs to Notes Together.

## In the own format of Solid, LWS, NextGraph and Atomic

The module above stores JSON documents on every backend. `native.js` stores
notes in the backend's own format, so that other apps there can use them:

```js
import * as N3 from 'n3';
import {nativeNotes} from '@pondersource/notes-module/native';
const notes = nativeNotes({backend: 'solid', fetch, root, webId}, {N3});
const id = await notes.create({content: '# Shopping'});
await notes.update(id, {content: '# Shopping\nMilk'});
```

[`native/README.md`](../native/README.md) describes the connections and what
holds for every type. `notesSession(remoteStorage, {onChange, onStatus})` from
`@pondersource/notes-module/session` also works without a connection.
It never moves or copies the JSON notes; an app has to ask the person first.

| Field | Solid, LWS, NextGraph | Atomic |
| --- | --- | --- |
| type | `schema:TextDigitalDocument` | `Article` |
| `content` | `schema:text` | `description`, always Markdown |
| `title` | `schema:headline`, only when it is not the start of the text | `name` |
| `mimeType` | `schema:encodingFormat` | not stored |
| `created` | `schema:dateCreated` | `createdAt`, which a row may have next to the fields of its class |
| `lastEdited` | `schema:dateModified` | not stored, there is no published property for it |

- New documents use the type and the `http://schema.org/` address of
  [Notepod](https://gitlab.com/vincenttunru/notepod). The `https` address is read too.
- `schema:TextDocument`, which [solid-apps/notes](https://github.com/solid-apps/notes)
  writes, is read and edited too. schema.org does not define it, so new notes
  don't use it. Its `datePublished` is the time of the last edit. Files ending
  in `.jsonld`, which that app makes, are read but not changed.
- Other fields of the JSON format, such as `date`, are not stored.
- An edit changes only the statements it is about and keeps everything else.
  Deleting a note from a document with more in it, as Notepod makes, leaves the rest.
- To derive the title from the text, leave `title` out. A title that someone
  wrote apart from the text then stays.
- `Article` is meant for blog posts, but it is the only published Atomic class
  with a title and Markdown. All articles in a drive are therefore listed. HTML
  notes are refused.

## Test

`npm ci && npm test` runs the module on rs.js, and checks both directions against
the original module of Litewrite. The native formats are tested on stand-ins for
the four backends.
