# Flashcards

This package provides RDF validation assets for decks and cards in [Solid Memo](https://github.com/pondersource/solid-memo). It includes the vocabulary, deck shapes 1–6, and card shapes 1–7. The vocabulary also defines terms used by other parts of the app.

Resolve a shape with `import.meta.resolve("@solid-data-modules/flashcards/shapes/card/v7.ttl")` in Node.js. Load it as Turtle in your RDF tooling. Its canonical IRI is still `https://solid-memo.com/ns/shapes/card/v7.ttl`.

The assets are copied verbatim from [Solid Memo at 10bc2dac](https://github.com/pondersource/solid-memo/tree/10bc2dacec8da173933a7a8fa344b1f2ea773c11/ns). Update them from the same source revision so the vocabulary and shapes stay in sync. [Solid Memo’s data model](https://github.com/pondersource/solid-memo/blob/10bc2dacec8da173933a7a8fa344b1f2ea773c11/docs/data-model.md) explains the pod layout.

## Decks and cards in the backend's own format

[`native`](./native/src/index.js) creates, changes and deletes decks and cards on
Solid, LWS and NextGraph, in the RDF of Solid Memo (deck format 6, card format 7).
It is not part of the npm package. In the remoteStorage.js module it is
`rs.flashcards.native(connection)`. See [`native/README.md`](../native/README.md)
for `connection`.

```js
const {decks, cards} = rs.flashcards.native(connection);
const deck = await decks.create({title: {en: 'Greetings'}});
const card = await cards(deck).create({front: {en: 'Hello'}, back: {nl: 'Hallo'}});
await cards(deck).update(card, {backNote: {en: 'Also used as goodbye'}});
```

Both have `getAll`, `get`, `create`, `update` and `delete`.

- Texts are `{language: text}`. A side of a card can have one text without a
  language, as `{und: '1 + 1'}`.
- A deck has `title`, `description`, `studyDirection` (`front-to-back`,
  `back-to-front` or `bidirectional`), `createdAt` and `updatedAt`.
- A card has `front`, `back`, `frontImage`, `backImage`, `frontNote`, `backNote`,
  `frontLabel`, `backLabel`, `textFormat` (`plain` or `markdown`), `retired` and
  `createdAt`. Wrong answers for multiple choice are kept, but not shown.
- On Solid, decks are in the folders of Solid Memo: every registered one, and
  `solid-memo/main/`. A new deck goes to the first private folder. If there is
  none, one is made and registered. A document that does not say that it belongs to
  the deck is not changed, as in Solid Memo.
- LWS and NextGraph have no such folders, so there a deck and its cards are one
  document. Solid Memo does not work with those storages itself.
- Study progress is not shown or changed. It goes along when its card or deck is deleted.
- Cards and decks of an older or newer format can be read, not changed.
- Atomic has no published type for flashcards yet, so `native` refuses there.
- The earlier JSON cards of the module are another collection. They are not moved or copied.

## Schemas

The npm package currently contains schemas. Applications supply their own discovery, authentication, validation engine, and storage operations.
