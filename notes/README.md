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

## Solid and Atomic

This module stores JSON documents on every backend. It does not write notes as
Solid or Atomic data. Types that exist for that, checked in December 2026:

| Where | Type | Text | Title | Dates |
| --- | --- | --- | --- | --- |
| [Notepod](https://gitlab.com/vincenttunru/notepod) | `schema:TextDigitalDocument`, found through the type index | `schema:text` | none | `schema:dateCreated`, `schema:dateModified` |
| [solid-apps/notes](https://github.com/solid-apps/notes) and hub | `schema:TextDocument`, which schema.org does not define | `schema:text` | `schema:headline` | `schema:datePublished` |
| Atomic | `Article`, described as a blog post | `description` (Markdown) | `name` | `published-at` |
| Atomic | `DocumentV2` | `documentContent`, a rich text document and not a string | `name` | none |

## Test

`npm ci && npm test` runs the module on rs.js, and checks both directions against
the original module of Litewrite.
