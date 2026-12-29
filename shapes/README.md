# Shapes for the data modules

SHACL and ShEx shapes for what the data modules write and read on Solid, with LDO types and shape trees
for Solid Application Interoperability (SAI) made from the same definitions.

| Module | Shapes |
| --- | --- |
| bookmarks | Bookmark |
| calendar | Event |
| chats | Chat, ChatMessage |
| contacts | AddressBook, Contact, ContactGroup |
| flashcards | Deck, Card. Their SHACL is that of [Solid Memo](../flashcards/shapes) |
| movies | Movie |
| notes | Note |
| profile | Profile |
| recipes | Recipe |
| tasks | Task (SolidFocus), TaskColumn (Solid Kanban), Tracker and Issue (SolidOS) |

Most types have two shapes:

* `shacl/bookmark.ttl` and `shex/bookmark.shex` have `Bookmark`: what the module writes. Use it for new data, LDO and SAI.
* `shacl/readable/bookmark.ttl` and `shex/readable/bookmark.shex` have `ReadableBookmark`: everything that the module can
  read, with the other classes and predicates that apps use. Use it to check data that another app made.

All shapes are open: other statements about a record are fine. So a bookmark with its title in `rdfs:label` fits `Bookmark`
too, but only as a bookmark without a title.

## The addresses

Every shape and shape tree has an address below `https://pondersource.com/ns/shapes/` (`BASE` in `src/syntax.js`). Data in a
Pod refers to a shape tree by its address, so do not change or remove an address that is in use.

The files are served from `ns/shapes/` in [pondersource/pondersource.com](https://github.com/pondersource/pondersource.com).
After a change here, copy them to a checkout of it next to this repository:

```sh
rsync -r --delete --exclude index.html shacl shex trees ../../pondersource.com/ns/shapes/
```

## With LDO

`ldo/` has the output of `ldo build`. The fields have the same names as in the modules.

```ts
import {createLdoDataset, set} from '@ldo/ldo';
import {BookmarkShapeType} from './ldo/bookmark.shapeTypes';

const bookmark = createLdoDataset().usingType(BookmarkShapeType).fromSubject('https://pod.example/bookmarks/1#it');
bookmark.type = set({'@id': 'Bookmark'});
bookmark.url = {'@id': 'https://example.com/'};
bookmark.tags = set('To read', {'@id': 'https://example.org/topic'});
```

LDO (tested with 1.0.0-alpha.53) can not express everything, so its types come from a simpler version of the ShEx:

* It writes one datatype for each predicate. It reads an event that takes a whole day, but would write the day as an
  `xsd:dateTime`, which is wrong. Use the calendar module to write those.
* It does not check that a flashcard has a front and a back.
* It has no types for the readable shapes, because it can not treat two predicates as one field. An app that wants the data of
  other apps too should read with the module.
* LDO does not check data. Use a SHACL or ShEx validator for that.

## With SAI

`trees/` has a shape tree for each type that an app can ask access to, as JSON-LD and as Turtle, with a name for people in
`desc-en`. An app asks for access with an access need that has the address of a tree:

```turtle
<#bookmarks> a interop:AccessNeed ;
  interop:registeredShapeTree <https://pondersource.com/ns/shapes/trees/Bookmark.jsonld> ;
  interop:accessNecessity interop:AccessRequired ;
  interop:accessMode odrl:read, <https://www.w3.org/ns/lws#create> .
```

These are the access modes of sai-js. The specification still has those of `acl:`.

The tests load all trees with `@hackers4peace/sai-data-model`, the data model of [sai-js](https://github.com/hackers4peace/sai-js).
No SAI server has been tried.

* A tree has the shape that the module writes. Records of other apps that only fit the readable shape do not belong in it.
* In sai-js a record is a document of its own, and its subject is the address of that document. The modules use a fragment,
  such as `#it`. The shapes accept both.
* Decks, trackers and groups refer to the tree of the documents that belong to them. The cards and reviews of a deck and the
  issues of a tracker are many records in one document, so those trees have no shape.
* Address books have no tree: SolidOS repeats the names of contacts in shared index files, which SAI has no place for.

## Next to the shapes of solid/shapes

[solid/shapes](https://github.com/solid/shapes) has SHACL shapes for some of the same data. Checked on 29 December 2026 against
the data in the tests here:

* **Fit:** contacts as `ContactDetailsPersonShape`, groups, chat messages, events, and the issues of a tracker.
* **Bookmarks do not fit.** Their shapes want `bookmark:recalls` as an `xsd:anyURI` text, and all modules here write a link.
  `BookmarkShape` also has one topic, and only as a text.
* **Address books do not fit,** not even those in our tests that SolidOS made. Their shape wants the two indexes as texts, a
  `vcard:fn` and a `vcard:inAddressBook`.
* **Chats of `chats/rdflib` do not fit,** because that module writes no author and date. The older shape in `chats/ldo` refuses them too.

## Change the shapes

`src/definitions.js` is the source. For modules that have a codec made with `native/src/fields.js`, the fields come from that codec.

```sh
npm ci
npm run build   # needs www.w3.org, for LDO
npm test
```

The tests check that SHACL and ShEx always agree, that what the modules write fits, and that the data of other apps in the
tests of the modules fits the readable shapes. There is no such check for Task, Tracker and Profile as written: their modules
only read them, or write with the code of another app.
