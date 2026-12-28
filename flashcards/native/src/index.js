// SPDX-License-Identifier: MIT
/**
 * Decks of flashcards in the format of Solid Memo on Solid, LWS and NextGraph.
 *
 * In a Solid Pod they are in the folders of Solid Memo: a catalog with all decks,
 * a document with the cards of each deck, and one with its study progress. The
 * other two have no such folders, so there a deck and its cards are one document.
 * Atomic has no published type for this yet.
 */
import {NativeConflict, openDocuments, separate, withPermission} from '../../../native/src/index.js';
import {SM, DCTERMS, DECK_VERSION, CARD_VERSION, cardCodec, deckCodec} from './codecs.js';

const TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const XSD = 'http://www.w3.org/2001/XMLSchema#';
const DCAT = 'http://www.w3.org/ns/dcat#';
const FOAF = 'http://xmlns.com/foaf/0.1/';
const PART_OF = DCTERMS + 'isPartOf';
/** The folder that Solid Memo offers for a first collection. */
const FOLDER = 'solid-memo/main/', NAME = 'Flashcards';

export function createNativeFlashcards(N3) {
  const {Parser, Writer, DataFactory} = N3, {namedNode, literal, quad: statement} = DataFactory;
  const decksOf = deckCodec(N3), cardsOf = cardCodec(N3);
  const parse = (text, baseIRI) => new Parser({baseIRI, blankNodePrefix: ''}).parse(text);
  const print = quads => new Writer({format: 'N-Quads'}).quadsToString(quads);
  const values = (quads, subject, predicate) => quads.filter(quad => quad.subject.value === subject && quad.predicate.value === predicate)
    .map(quad => quad.object.value);
  const documentOf = id => id.split('#')[0];
  const folderOf = address => address.slice(0, address.lastIndexOf('/') + 1);
  const link = (subject, predicate, object) => statement(namedNode(subject), namedNode(predicate), namedNode(object));
  const text = (subject, predicate, value, datatype) =>
    statement(namedNode(subject), namedNode(predicate), literal(value, datatype && namedNode(XSD + datatype)));
  const now = () => new Date().toISOString();
  const visible = ({formatVersion, ...record}) => record;

  function checkVersion({formatVersion = 1}, latest, what) {
    if (formatVersion > latest) throw Error('A newer version of Solid Memo made this ' + what + ', so it can not be changed here');
    if (formatVersion < latest) throw Error('This ' + what + ' has an older format. Open it in Solid Memo first, which updates it.');
  }

  /** The record with this id in a document, or an error. */
  function find(codec, content, id, what) {
    const entry = codec.read(content, {baseIRI: documentOf(id)}).find(item => item.id === id);
    if (!entry) throw Error('This ' + what + ' does not exist');
    if (entry.error) throw entry.error;
    return entry.record;
  }

  function open(connection) {
    const documents = openDocuments(connection, FOLDER, N3), isSolid = documents.kind === 'solid';
    const {onUnreadable = (address, error) => console.warn('Skipped ' + address + ': ' + error.message)} = connection;
    const readIfThere = address => documents.read(address).catch(error => {
      if (error.status === 404 || error.status === 410) return undefined;
      throw error;
    });

    /**
     * Reads, changes and saves a document. One document holds many cards, so changes
     * wait for each other, and start again when another app was first. `change` gets
     * undefined for a document that does not exist, and returns undefined to leave it.
     */
    const waiting = new Map();
    function edit(address, change) {
      async function run() {
        for (let attempt = 1; ; attempt++) {
          const document = await readIfThere(address), next = await change(document?.text);
          if (next === undefined || next === document?.text) return;
          try { return await (document ? documents.replace(document, next) : documents.add(address, next)); } catch (error) {
            if (!(error instanceof NativeConflict) || attempt === 4) throw error;
          }
        }
      }
      const result = (waiting.get(address) || Promise.resolve()).then(run);
      waiting.set(address, result.catch(() => {}));
      return result;
    }

    async function collections() {
      const registered = await documents.instances(SM + 'Instance', {containers: true});
      const found = new Map(registered.map(({id, isPrivate}) => [id.endsWith('/') ? id : id + '/', isPrivate]));
      return {found, own: documents.folder};
    }

    async function deckDocuments() {
      if (!isSolid) return documents.list([SM + 'Deck']);
      const {found, own} = await collections();
      return [...new Set([...found.keys(), own])].map(folder => folder + 'catalog.ttl');
    }

    /** The catalog for a new deck: the first private collection, or else a new one. */
    async function catalogForNew() {
      const {found, own} = await collections();
      const existing = [...found].find(([, isPrivate]) => isPrivate)?.[0];
      if (existing) return existing + 'catalog.ttl';
      if (found.has(own)) throw Error('The collection ' + own + ' is a public one. Choose another container for new decks.');
      const meta = own + 'meta.ttl', instance = meta + '#it', catalog = own + 'catalog.ttl', {webId} = connection;
      await edit(meta, content => {
        if (content === undefined) {
          return print([link(instance, TYPE, SM + 'Instance'), text(instance, SM + 'formatVersion', '2', 'integer'),
            text(instance, DCTERMS + 'title', NAME), text(instance, DCTERMS + 'created', now(), 'dateTime')]);
        }
        if (!values(parse(content, meta), instance, TYPE).includes(SM + 'Instance')) {
          throw Error('The Pod has other data where the flashcards belong: ' + meta);
        }
      });
      // A catalog must name its publisher. Without one, Solid Memo adds the catalog itself later.
      if (webId) {
        await edit(catalog, content => content === undefined ? print([
          link(catalog + '#catalog', TYPE, DCAT + 'Catalog'), text(catalog + '#catalog', SM + 'formatVersion', '1', 'integer'),
          text(catalog + '#catalog', DCTERMS + 'title', NAME),
          text(catalog + '#catalog', DCTERMS + 'description', 'Flashcard decks of the Solid Memo instance ' + NAME + '.'),
          link(catalog + '#catalog', DCTERMS + 'publisher', webId),
          link(webId, TYPE, FOAF + 'Agent'), text(webId, FOAF + 'name', webId), text(webId, SM + 'formatVersion', '1', 'integer')
        ]) : undefined);
      }
      await documents.registerInstance(SM + 'Instance', own)
        .catch(error => console.warn('Saved, but not registered for other apps: ' + error.message));
      return catalog;
    }

    /** The deck and the addresses of its documents. */
    async function openDeck(id) {
      const catalog = documentOf(id), content = (await documents.read(catalog)).text, quads = parse(content, catalog);
      const record = find(decksOf, content, id, 'deck');
      const [cards] = values(quads, id, SM + 'cardsDocument'), [reviews] = values(quads, id, SM + 'reviewsDocument');
      if (!cards || !reviews) throw Error('This deck does not say where its cards are');
      return {id, catalog, record, cards: documentOf(cards), reviews: documentOf(reviews)};
    }

    /**
     * Solid Memo only writes to a document that says that it is the deck's, or that is in
     * the folder of the collection and does not say otherwise. This does the same.
     */
    function claimed(quads, address, deck) {
      if (address === deck.catalog) return quads;
      const owners = values(quads, address, PART_OF);
      if (owners.includes(deck.id)) return quads;
      if (owners.length || !address.startsWith(folderOf(deck.catalog))) {
        throw Error('The document ' + address + ' does not say that it belongs to this deck, so it is not changed');
      }
      return [...quads, link(address, PART_OF, deck.id)];
    }

    /** Whether a document holds only this deck. Anything else in it must not go along. */
    function checkOnlyDeck(quads, address, deck) {
      const kinds = ['Card', 'Distractor', 'ReviewState'].map(name => SM + name);
      const types = new Map();
      for (const {subject, predicate, object} of quads) {
        if (!types.has(subject.value)) types.set(subject.value, []);
        if (predicate.value === TYPE) types.get(subject.value).push(object.value);
      }
      types.delete(deck.id);
      const ownStatements = quads.filter(quad => quad.subject.value === address);
      if (ownStatements.every(quad => quad.predicate.value === PART_OF && quad.object.value === deck.id)) types.delete(address);
      if ([...types.values()].some(found => !found.some(type => kinds.includes(type)))) {
        throw Error('The document ' + address + ' also contains other data, so the deck is not deleted');
      }
    }

    const decks = {
      async getAll() {
        const result = {};
        for (const address of await deckDocuments()) {
          try {
            const document = await (isSolid ? readIfThere(address) : documents.read(address));
            for (const {id, record, error} of document ? decksOf.read(document.text, {baseIRI: address}) : []) {
              if (documentOf(id) !== address) continue;
              if (error) onUnreadable(id, error);
              else result[id] = visible(record);
            }
          } catch (error) { onUnreadable(address, error); }
        }
        return result;
      },
      async get(id) { return visible((await openDeck(id)).record); },
      async create(deck) {
        const [name] = Object.values(deck.title || {});
        const complete = {studyDirection: 'front-to-back', ...deck, createdAt: deck.createdAt || now(), formatVersion: DECK_VERSION,
          description: Object.keys(deck.description || {}).length ? deck.description : {en: 'Flashcards: ' + String(name).slice(0, 1000) + '.'}};
        const entry = (id, cards, reviews, content) => {
          const quads = parse(decksOf.write(complete, {id, text: content ?? '', added: true}), documentOf(id));
          return [...quads, link(id, TYPE, DCAT + 'Dataset'), link(id, SM + 'cardsDocument', cards), link(id, SM + 'reviewsDocument', reviews)];
        };
        // Refuse a wrong deck before anything is made for it.
        entry('urn:uuid:0#it', 'urn:uuid:0', 'urn:uuid:0');
        if (!isSolid) return await documents.create(address => print(entry(address + '#it', address, address)), SM + 'Deck') + '#it';
        const catalog = await catalogForNew(), slug = 'deck-' + crypto.randomUUID(), id = catalog + '#' + slug;
        const at = kind => folderOf(catalog) + kind + '/' + slug + '.ttl', file = id + '-cards';
        await edit(catalog, content => {
          const quads = entry(id, at('decks'), at('reviews'), content);
          if (values(quads, catalog + '#catalog', TYPE).includes(DCAT + 'Catalog')) quads.push(link(catalog + '#catalog', DCAT + 'dataset', id));
          return print([...quads, link(id, DCAT + 'distribution', file), link(file, TYPE, DCAT + 'Distribution'),
            text(file, SM + 'formatVersion', '1', 'integer'), link(file, DCAT + 'accessURL', at('decks')),
            link(file, DCAT + 'mediaType', 'https://www.iana.org/assignments/media-types/text/turtle')]);
        });
        return id;
      },
      async update(id, changes) {
        let after;
        await edit(documentOf(id), content => {
          const record = find(decksOf, content ?? '', id, 'deck');
          checkVersion(record, DECK_VERSION, 'deck');
          const next = decksOf.write({...record, ...structuredClone(changes), formatVersion: DECK_VERSION, updatedAt: now()}, {id, text: content});
          after = find(decksOf, next, id, 'deck');
          return next;
        });
        return visible(after);
      },
      /** Deletes the cards and the study progress too. */
      async delete(id) {
        const deck = await openDeck(id), found = [];
        if ((deck.record.formatVersion ?? 1) > DECK_VERSION) checkVersion(deck.record, DECK_VERSION, 'deck');
        for (const address of new Set([deck.cards, deck.reviews])) {
          const document = await readIfThere(address);
          if (!document) continue;
          const quads = parse(document.text, address);
          claimed(quads, address, deck);
          checkOnlyDeck(quads, address, deck);
          found.push(document);
        }
        for (const document of found) await documents.remove(document);
        if (deck.cards === deck.catalog) return;
        // The entry goes last, so that a deck that was deleted in part can be deleted again.
        await edit(deck.catalog, content => {
          const quads = parse(content ?? '', deck.catalog);
          const parts = predicate => values(quads, id, predicate).filter(item => documentOf(item) === deck.catalog);
          const authors = parts(DCTERMS + 'creator').filter(author => values(quads, author, TYPE).includes(FOAF + 'Agent') &&
            !quads.some(quad => quad.object.value === author && quad.subject.value !== id));
          const gone = new Set([id, ...parts(DCAT + 'distribution'), ...authors]);
          return print(quads.filter(quad => !gone.has(quad.subject.value) && quad.object.value !== id));
        });
      }
    };

    function cards(deckId) {
      let opening;
      const deckOf = () => opening ||= openDeck(deckId).catch(error => { opening = undefined; throw error; });
      const inDeck = (id, deck) => { if (documentOf(id) !== deck.cards) throw Error('This card is not in the deck'); };
      return withPermission({
        async getAll() {
          const deck = await deckOf(), document = await readIfThere(deck.cards), result = {};
          for (const {id, record, error} of document ? cardsOf.read(document.text, {baseIRI: deck.cards}) : []) {
            if (error) onUnreadable(id, error);
            else result[id] = visible(record);
          }
          return result;
        },
        async get(id) {
          const deck = await deckOf();
          inDeck(id, deck);
          return visible(find(cardsOf, (await documents.read(deck.cards)).text, id, 'card'));
        },
        async create(card) {
          const deck = await deckOf(), id = deck.cards + '#card-' + crypto.randomUUID();
          await edit(deck.cards, content => {
            const quads = claimed(parse(content ?? '', deck.cards), deck.cards, deck);
            return cardsOf.write({...card, createdAt: card.createdAt || now(), formatVersion: CARD_VERSION}, {id, text: print(quads), added: true});
          });
          return id;
        },
        async update(id, changes) {
          const deck = await deckOf();
          let after;
          inDeck(id, deck);
          await edit(deck.cards, content => {
            const record = find(cardsOf, content ?? '', id, 'card');
            checkVersion(record, CARD_VERSION, 'card');
            const quads = claimed(parse(content, deck.cards), deck.cards, deck);
            const next = cardsOf.write({...record, ...structuredClone(changes), formatVersion: CARD_VERSION}, {id, text: print(quads)});
            after = find(cardsOf, next, id, 'card');
            return next;
          });
          return visible(after);
        },
        /** Deletes the study progress of the card too. */
        async delete(id) {
          const deck = await deckOf();
          inDeck(id, deck);
          await edit(deck.cards, content => {
            const record = find(cardsOf, content ?? '', id, 'card');
            if ((record.formatVersion ?? 1) > CARD_VERSION) checkVersion(record, CARD_VERSION, 'card');
            const quads = claimed(parse(content, deck.cards), deck.cards, deck);
            return print(separate(id, {address: deck.cards, text: print(quads)}, Parser, cardsOf).others);
          });
          await edit(deck.reviews, content => {
            if (content === undefined) return undefined;
            const quads = parse(content, deck.reviews), [, name] = id.split('#');
            const gone = new Set(quads.filter(({subject, predicate, object}) => {
              if (predicate.value !== TYPE || object.value !== SM + 'ReviewState') return false;
              // The progress of another scheduler belongs to another app.
              if (values(quads, subject.value, SM + 'scheduler').some(item => item !== SM + 'sm2' && item !== SM + 'fsrs6')) return false;
              const [card] = values(quads, subject.value, SM + 'reviewOf');
              return card ? card === id : subject.value.split('#')[1]?.split('@')[0] === name;
            }).map(quad => quad.subject.value));
            if (!gone.size) return undefined;
            return print(claimed(quads, deck.reviews, deck).filter(quad => !gone.has(quad.subject.value)));
          });
        }
      }, permission);
    }
    const {permission} = connection;
    return {backend: documents.kind, decks: withPermission(decks, permission), cards};
  }

  /** See `native/README.md` for `connection`. */
  return (connection, {permission = () => true} = {}) => open({...connection, permission});
}
