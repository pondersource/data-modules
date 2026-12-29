# Calendar data module

The `calendar` remoteStorage scope has one event API and explicit format codecs.
JSON Schema describes the JSON documents used by remoteStorage, Dropbox, Google
Drive, OneDrive and the current NextGraph document backend. Open ShEx shapes
describe equivalent iCalendar-RDF `Vevent` and schema.org `Event` documents for
Solid, LWS and NextGraph graphs. Atomic definitions
use native Classes, Properties and datatypes. No backend is silently migrated.

The readable contracts are [event.schema.json](schemas/event.schema.json),
[event.shex](schemas/event.shex), [atomic.json](schemas/atomic.json) and
[mapping.json](schemas/mapping.json). They are generated from `src/schemas.js`;
run `node build.mjs` after editing it. The Atomic namespace is a proposed module
vocabulary, not a claim that those resources are already installed on a server.
Atomic import/registration must install the definitions before requiring them.

```js
import { Calendar } from '@pondersource/rs-data-modules';
const rs = new RemoteStorage({ modules: [Calendar] });
rs.access.claim('calendar', 'rw');
const id = await rs.calendar.create({
  uid: 'my-meeting', title: 'Planning',
  start: { value: '2026-11-24T09:00:00', timezone: 'Europe/Amsterdam' },
  duration: 'PT1H'
});
await rs.calendar.update(id, { title: 'Planning together' });
const events = await rs.calendar.getAll();
await rs.calendar.delete(id);
```

`get`, `getAll`, `create`, `update` and `delete` operate on JSON records. They
use the rs.js client's existing conflict behavior; the create existence check
is not a cross-device atomic reservation. `fromJSON`/`toJSON`,
`fromRDF`/`toRDF`, `fromAtomic`/`toAtomic` and
`fromICalendar`/`toICalendar` perform explicit conversions. RDF and iCalendar
readers return arrays because a source document may contain multiple events.
The caller chooses a destination document/resource URL when creating native
RDF or Atomic data. Codecs perform no authentication or remote writes.

## Events in the backend's own format

`rs.calendar.native(connection)` gives the same `get`, `getAll`, `create`,
`update` and `delete`, but on data that other apps on that backend can use too:

| `connection` | What is stored |
| --- | --- |
| `{backend:'solid',fetch,root,webId}` | One Turtle document per event, found and registered through the private type index |
| `{backend:'lws',fetch,root}` | One Turtle document per event in an LWS container |
| `{backend:'nextgraph',ng,session}` | One graph document per event in the private store, as ordinary triples |
| `{backend:'atomic',store,parent}` or `{…,table}` | Rows of the published `event-v1` class, as in Atomic's calendar view |

The app chooses this explicitly. Events saved with `rs.calendar.create` stay
where they are, and nothing is moved or copied between the two. The generic part
is in [`native/`](../../native/README.md), for use by other data modules.

- On Solid, LWS and NextGraph an event is an iCalendar-RDF `Vevent`; schema.org
  `Event` is read and edited too. Unknown data of other apps is kept. JSON-LD
  files are read but not overwritten.
- On Atomic the UID is stored as `source-id`, a published property outside
  `event-v1`; an Atomic row may have more than its class lists. A row without one
  has its address as UID. The name of a time zone is stored in the `recurrence`
  field, also for an event that does not repeat, unless the event has no length:
  Atomic refuses that, so then only the UTC offset is kept. Saving one changed
  occurrence of a series is refused.
  Fields without a column there are not stored. An event without a title
  is named "Untitled event". The `toAtomic` codec uses the proposed,
  unpublished vocabulary instead.
- `rs.calendar.native(connection, {timeZone})` sets the zone for times that have
  none on Atomic. The default is the zone of the device.
- NextGraph has no call to delete a document, so an empty one stays behind.

## Other access to native documents

`rs.calendar.nativeSolid({fetch,webId,root})` uses the active rs.js Solid session's
scoped fetch and exposes the same CRUD names on the original Pod documents.
`calendarRDF({fetch,root})` from `src/rdf.js` takes any fetch for a server that
lists containers as LDP does. LWS servers do not, so use `native` there. Updates and deletes require an ETag and use
If-Match; creates use If-None-Match. Writes outside the selected root are refused.
Use an event's fragment IRI when a document contains multiple events. Editing
one preserves its sibling events. Deletion refuses a document that also contains
other events, named graphs or independent resources. Reachable blank-node field
values belonging to the event can be deleted with it.

## Dates and format preservation

- A date such as `2026-11-24` is all-day; its end is exclusive. A date-time
  without a suffix is floating unless it has a separate timezone. UTC and
  numeric offsets are distinct from floating values. No browser timezone is
  guessed. iCalendar writes numeric offsets as equivalent UTC instants.
- Recurrence rules, recurrence IDs, RDATE and EXDATE are retained. Parsing is
  not recurrence expansion. VTIMEZONE definitions, overrides, attendees,
  alarms, duration and unknown iCalendar fields survive document edits.
- The `sources` envelope retains source JSON fields, Atomic properties/classes,
  RDF quads and the original iCalendar document. This metadata is carried in
  each other format. It is stripped before taking the next source snapshot,
  so repeated conversions do not recursively nest earlier envelopes.
- RDF edits preserve unknown statements, blank-node subgraphs, languages and
  named graphs. Only the selected literal is changed; other language variants
  remain. Structured places and complex recurrence graphs remain opaque;
  unsupported structured replacements fail instead of discarding them.
- Shared RDF/iCalendar documents retain sibling source envelopes separately
  from their bare source text. Cross-references between these sidecars are
  flattened to avoid recursive growth. Native updates always use the freshly
  fetched source snapshot, including when the caller supplies an older record.
- Atomic temporal values are lexical strings plus timezone properties, rather
  than forcing floating/all-day times into timestamps. Recurrence and source
  envelopes use Atomic's native JSON datatype. Module validation enforces
  cross-field conditions that an Atomic Property datatype alone cannot express.

The pinned NextGraph `@ng-org/shex-orm` 0.1.2-alpha.12 compiler rejects the
`xsd:string OR rdf:langString` union because both map to TypeScript strings.
The portable shape passes independent ShEx validation. Do not narrow it and
lose language-tagged data just to satisfy that compiler. `native` does not use
that compiler: it reads and writes triples with SPARQL.

## Validation

`npm ci && npm test` runs independent JSON Schema and ShEx validators, all four
format round trips, repeated-conversion size checks, JSON CRUD and native RDF
CRUD/precondition tests. The rs module build and its existing browser/domain
tests also run when this directory changes. Tests do not establish live Atomic
schema installation, native NextGraph graph storage, wallet consent, broker
delivery or two-device/offline synchronization.
