// SPDX-License-Identifier: MIT
/** Decks and cards in deck format 6 and card format 7 of Solid Memo, whose shapes are in `../../shapes`. */
import {fieldsCodec} from '../../../native/src/index.js';

export const SM = 'https://solid-memo.com/ns/vocab/v1.ttl#';
export const DCTERMS = 'http://purl.org/dc/terms/';
export const DECK_VERSION = 6, CARD_VERSION = 7;
const field = (name, as) => ({predicates: [SM + name], as});
const dcterms = (name, as) => ({predicates: [DCTERMS + name], as});

/** Solid Memo can not read a document with a longer text. */
const MAX_TEXT = 16383;

function checkTexts(what, texts, {required = false, untagged = false} = {}) {
  if (texts !== undefined && (typeof texts !== 'object' || texts === null || Array.isArray(texts))) {
    throw Error('The ' + what + ' must have a text for each language, such as {en: "Hello"}');
  }
  const entries = Object.entries(texts || {});
  if (required && !entries.length) throw Error('The ' + what + ' needs a text');
  for (const [language, text] of entries) {
    if (typeof text !== 'string' || !text.trim()) throw Error('The ' + what + ' has an empty text');
    if (text.length > MAX_TEXT) throw Error('The ' + what + ' is too long');
    if (!/^[a-z]{1,8}(-[a-z0-9]{1,8})*$/i.test(language)) throw Error('Unknown language: ' + language);
  }
  if (Object.hasOwn(texts || {}, 'und') && (!untagged || entries.length > 1)) {
    throw Error('The ' + what + ' needs a language for ' + (untagged ? 'every text, or one text without any' : 'its text'));
  }
}

function checkDeck(deck) {
  checkTexts('title of a deck', deck.title, {required: true});
  checkTexts('description of a deck', deck.description);
  return deck;
}

function checkCard(card) {
  for (const side of ['front', 'back']) {
    checkTexts(side + ' of a card', card[side], {required: !card[side + 'Image'], untagged: true});
    for (const part of ['Note', 'Label']) checkTexts(side + part + ' of a card', card[side + part]);
  }
  return card;
}

export function deckCodec(N3) {
  return fieldsCodec({
    types: [SM + 'Deck'],
    fields: {
      title: dcterms('title', 'texts'),
      description: dcterms('description', 'texts'),
      studyDirection: {...field('studyDirection', 'choice'),
        choices: {'front-to-back': SM + 'frontToBack', 'back-to-front': SM + 'backToFront', bidirectional: SM + 'bidirectional'}},
      createdAt: dcterms('created', 'date'),
      updatedAt: dcterms('modified', 'date'),
      formatVersion: field('formatVersion', 'integer')
    },
    check: checkDeck
  }, N3);
}

export function cardCodec(N3) {
  return {
    ...fieldsCodec({
      types: [SM + 'Card'],
      fields: {
        front: field('front', 'texts'),
        back: field('back', 'texts'),
        frontImage: field('frontImage', 'link'),
        backImage: field('backImage', 'link'),
        frontNote: field('frontNote', 'texts'),
        backNote: field('backNote', 'texts'),
        frontLabel: field('frontLabel', 'texts'),
        backLabel: field('backLabel', 'texts'),
        textFormat: {...field('textFormat', 'choice'), choices: {plain: SM + 'plainText', markdown: SM + 'markdown'}},
        retired: {predicates: ['http://www.w3.org/2002/07/owl#deprecated'], as: 'boolean'},
        createdAt: dcterms('created', 'date'),
        formatVersion: field('formatVersion', 'integer')
      },
      check: checkCard
    }, N3),
    // The wrong answers of a card go with it.
    hasPart: [SM + 'distractor', 'https://schema.org/suggestedAnswer']
  };
}
