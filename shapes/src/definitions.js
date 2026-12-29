// SPDX-License-Identifier: MIT
/**
 * What the data modules write and read, as the source of all shapes.
 *
 * Where a module has a codec made with `fieldsCodec`, its fields come from that
 * codec, so that a shape can not say something else than the module does. The
 * others are described here in the same way; see `native/src/fields.js`.
 *
 * For each type of record:
 *   file, name       the file, and the name of the shape in it
 *   module           the directory of the data module
 *   label            the name for people, in the plural
 *   types            all classes that a new record gets
 *   readTypes        the classes that the module reads, if that is another list
 *   target           the classes of `readTypes` that are always such a record, if not all.
 *                    A SHACL validator checks everything of these classes by itself
 *   fields           as for `fieldsCodec`. Also `ref`: an address of a record in
 *                    another document, `part`, a resource in the same document with
 *                    fields of its own, `date-or-day`, and `value`, the only value
 *   required         fields that a new record always has
 *   filled           text fields that the module refuses when they are blank
 *   readRequired     fields without which the module does not read a record, if that is another list
 *   oneOf            groups of fields of which a record needs at least one
 *   readable         false if the module reads several kinds of data as one, or one kind in only one way
 *   parts            names of the shapes for `steps` and `items` fields
 *   titled           the predicate with the text that names a record in a list
 *   links            shape trees of other documents that belong to this one
 *   shacl            an existing SHACL shape to use instead of a generated one
 */
import * as N3 from 'n3';
import {bookmarkRdfCodec} from '../../bookmarks/native/src/index.js';
import {contactRdfCodec} from '../../contacts/native/src/index.js';
import {cardCodec, deckCodec} from '../../flashcards/native/src/codecs.js';
import {movieRdfCodec} from '../../movies/native.js';
import {recipeRdfCodec} from '../../recipes/native.js';
import {fieldMappings, CAL, ICAL} from '../../calendar/vanilla/src/schemas.js';

const RDFS = 'http://www.w3.org/2000/01/rdf-schema#';
const SCHEMA = 'https://schema.org/', HTTP_SCHEMA = 'http://schema.org/';
const DC = 'http://purl.org/dc/elements/1.1/', DCTERMS = 'http://purl.org/dc/terms/';
const VCARD = 'http://www.w3.org/2006/vcard/ns#', FOAF = 'http://xmlns.com/foaf/0.1/';
const WF = 'http://www.w3.org/2005/01/wf/flow#', UI = 'http://www.w3.org/ns/ui#';
const SM = 'https://solid-memo.com/ns/vocab/v1.ttl#';

const field = (predicates, as = 'text', options) => ({predicates: [predicates].flat(), as, ...options});
const many = {many: true};

function fromCodec(codec, definition) {
  const [first] = codec.types;
  return {types: [first], readTypes: codec.types, ...definition, fields: {...codec.fields, ...definition.fields}};
}

const bookmark = fromCodec(bookmarkRdfCodec(N3), {
  file: 'bookmark', name: 'Bookmark', module: 'bookmarks', label: 'Bookmarks',
  // The module leaves out an empty title.
  required: ['url'], titled: DCTERMS + 'title',
  // An ActivityStreams note is only a bookmark if it has a link.
  target: ['http://www.w3.org/2002/01/bookmark#Bookmark', 'http://www.w3.org/2002/01/bookmark#BookMark']
});

const recipe = fromCodec(recipeRdfCodec(N3), {
  file: 'recipe', name: 'Recipe', module: 'recipes', label: 'Recipes',
  required: ['title'], filled: ['title'], titled: SCHEMA + 'name', parts: {instructions: 'RecipeStep'}
});

const movie = fromCodec(movieRdfCodec(N3), {
  file: 'movie', name: 'Movie', module: 'movies', label: 'Movies',
  required: ['name'], filled: ['name'], titled: SCHEMA + 'name', parts: {watched: 'WatchAction'}
});

const contact = fromCodec(contactRdfCodec(N3), {
  file: 'contact', name: 'Contact', module: 'contacts', label: 'Contacts',
  required: ['name'], filled: ['name'], titled: VCARD + 'fn',
  parts: {emails: 'EmailAddress', phoneNumbers: 'PhoneNumber', webIds: 'WebId'}
});

const contactGroup = {
  file: 'contact-group', name: 'ContactGroup', module: 'contacts', label: 'Contact groups', types: [VCARD + 'Group'],
  fields: {name: field(VCARD + 'fn'), members: field(VCARD + 'hasMember', 'ref', many)},
  required: ['name'], titled: VCARD + 'fn', links: [{tree: 'Contact', via: VCARD + 'hasMember'}]
};

const addressBook = {
  file: 'address-book', name: 'AddressBook', module: 'contacts', types: [VCARD + 'AddressBook'],
  fields: {
    title: field(DC + 'title'),
    people: field(VCARD + 'nameEmailIndex', 'ref'),
    groups: field(VCARD + 'groupIndex', 'ref')
  },
  required: ['title', 'people', 'groups'], readRequired: ['people']
};

/** The addresses of a schema.org term, as Notepod and as the apps of solid-apps write it. */
const both = (...names) => names.flatMap(name => [HTTP_SCHEMA + name, SCHEMA + name]);
const note = {
  file: 'note', name: 'Note', module: 'notes', label: 'Notes', types: [HTTP_SCHEMA + 'TextDigitalDocument'],
  readTypes: both('TextDigitalDocument', 'TextDocument'),
  // Files have this class too, without a text.
  target: [],
  fields: {
    content: field(both('text')),
    title: field(both('headline', 'name')),
    mimeType: field(both('encodingFormat')),
    created: field(both('dateCreated'), 'date'),
    lastEdited: field(both('dateModified', 'datePublished'), 'date')
  },
  required: ['content'], titled: HTTP_SCHEMA + 'headline'
};

const timed = ['start', 'end', 'recurrenceId'];
const event = {
  file: 'event', name: 'Event', module: 'calendar', label: 'Events', types: [ICAL + 'Vevent'],
  readTypes: [ICAL + 'Vevent', SCHEMA + 'Event', HTTP_SCHEMA + 'Event'],
  fields: {
    ...Object.fromEntries(fieldMappings.map(mapping => [mapping.field,
      field([...new Set([mapping.rdf, mapping.schema, mapping.schemaHttp])], timed.includes(mapping.field) ? 'date-or-day' : 'text')])),
    ...Object.fromEntries(timed.map(name => [name + 'Timezone', field(CAL + name + 'Timezone')])),
    rules: field(ICAL + 'rrule', 'text', many),
    recurrence: field(CAL + 'recurrence'),
    sources: field(CAL + 'sources')
  },
  // Other apps leave out the UID. The address is the identity then.
  required: ['uid', 'start'], readRequired: ['start'], titled: ICAL + 'summary'
};

const chat = {
  file: 'chat', name: 'Chat', module: 'chats', label: 'Chats', types: ['http://www.w3.org/ns/pim/meeting#LongChat'],
  fields: {
    title: field(DC + 'title'),
    author: field(DC + 'author', 'ref'),
    created: field(DC + 'created', 'date'),
    participations: field(WF + 'participation', 'part', {many: true, part: {name: 'ChatParticipation', fields: {
      participant: field(WF + 'participant', 'ref'),
      startedAt: field(ICAL + 'dtstart', 'date'),
      backgroundColor: field(UI + 'backgroundColor')
    }, required: ['participant', 'startedAt']}}),
    sharedPreferences: field(UI + 'sharedPreferences', 'ref'),
    messages: field(WF + 'message', 'ref', many)
  },
  // `chats/rdflib` does not write the author and the date, `chats/ldo` does.
  required: ['title'], readRequired: [], titled: DC + 'title', links: [{tree: 'ChatMessage', via: WF + 'message'}]
};

/** Also a comment on an issue in a SolidOS tracker. Messages have no class. */
const chatMessage = {
  file: 'chat-message', name: 'ChatMessage', module: 'chats', label: 'Chat messages', types: [],
  fields: {
    content: field('http://rdfs.org/sioc/ns#content'),
    author: field(FOAF + 'maker', 'ref'),
    created: field(DCTERMS + 'created', 'date')
  },
  required: ['content', 'author', 'created'], titled: 'http://rdfs.org/sioc/ns#content'
};

/** As SolidFocus writes it. */
const task = {
  file: 'task', name: 'Task', module: 'tasks', label: 'Tasks', types: [SCHEMA + 'Action', ICAL + 'Vtodo'],
  readTypes: [SCHEMA + 'Action', ICAL + 'Vtodo', 'http://purl.org/vocab/lifecycle/schema#Task'],
  // A reaction in a chat is a schema:Action too.
  target: [ICAL + 'Vtodo', 'http://purl.org/vocab/lifecycle/schema#Task'],
  fields: {
    title: field([SCHEMA + 'name', ICAL + 'summary', RDFS + 'label']),
    description: field([SCHEMA + 'description', ICAL + 'description', RDFS + 'comment']),
    actionStatus: field(SCHEMA + 'actionStatus', 'choice', {choices: {
      open: SCHEMA + 'PotentialActionStatus', completed: SCHEMA + 'CompletedActionStatus'
    }}),
    status: field(ICAL + 'status'),
    priority: field(ICAL + 'priority', 'integer'),
    dueDate: field(ICAL + 'due', 'date'),
    completedAt: field(ICAL + 'completed', 'date')
  },
  required: ['title'], readRequired: [], titled: SCHEMA + 'name'
};

/** A column of Solid Kanban and Solid Tasks, with its cards. Those apps write every value as a plain text. */
const taskColumn = {
  file: 'task-column', name: 'TaskColumn', module: 'tasks', label: 'Task columns', types: [WF + 'Tracker'],
  fields: {
    title: field(DCTERMS + 'title'),
    created: field(DCTERMS + 'created'),
    initialState: field(WF + 'initialState'),
    cards: field(WF + 'issue', 'part', {many: true, part: {name: 'TaskCard', types: [ICAL + 'Vtodo'], fields: {
      title: field(ICAL + 'summary'),
      description: field(ICAL + 'description'),
      status: field(ICAL + 'status'),
      dueDate: field(ICAL + 'due'),
      created: field(DCTERMS + 'created'),
      modified: field(ICAL + 'lastModified')
    }, required: ['title']}})
  },
  required: ['title'], titled: DCTERMS + 'title', readable: false
};

/** A SolidOS tracker. Its issues are in the state store. */
const tracker = {
  file: 'tracker', name: 'Tracker', module: 'tasks', label: 'Issue trackers', types: [WF + 'Tracker'],
  fields: {
    title: field(DC + 'title'),
    author: field(DC + 'author', 'ref'),
    created: field(DC + 'created', 'date'),
    issueClass: field(WF + 'issueClass', 'ref'),
    initialState: field(WF + 'initialState', 'ref'),
    assigneeClass: field(WF + 'assigneeClass', 'ref'),
    stateStore: field(WF + 'stateStore', 'ref')
  },
  required: ['issueClass', 'stateStore'], titled: DC + 'title', readable: false,
  links: [{tree: 'TrackerIssues', via: WF + 'stateStore'}]
};

/** Its classes are the states of the tracker, which can be any. */
const issue = {
  file: 'issue', name: 'Issue', module: 'tasks', types: [],
  fields: {
    title: field(DC + 'title'),
    description: field(WF + 'description'),
    created: field(DCTERMS + 'created', 'date'),
    tracker: field(WF + 'tracker', 'ref'),
    comments: field(WF + 'message', 'ref', many)
  },
  required: ['title', 'created', 'tracker'], readable: false
};

const deck = fromCodec(deckCodec(N3), {
  file: 'deck', name: 'Deck', module: 'flashcards', label: 'Flashcard decks',
  types: [SM + 'Deck', 'http://www.w3.org/ns/dcat#Dataset'],
  fields: {
    formatVersion: field(SM + 'formatVersion', 'integer', {value: 6}),
    cards: field(SM + 'cardsDocument', 'ref'),
    reviews: field(SM + 'reviewsDocument', 'ref')
  },
  required: ['title', 'description', 'studyDirection', 'formatVersion', 'cards', 'reviews'], readRequired: ['title'],
  titled: DCTERMS + 'title', shacl: 'https://solid-memo.com/ns/shapes/deck/v6.ttl#inPod',
  links: [{tree: 'DeckCards', via: SM + 'cardsDocument'}, {tree: 'DeckReviews', via: SM + 'reviewsDocument'}]
});

const card = fromCodec(cardCodec(N3), {
  file: 'card', name: 'Card', module: 'flashcards', types: [SM + 'Card'],
  fields: {
    formatVersion: field(SM + 'formatVersion', 'integer', {value: 7}),
    // Only these two may have a text without a language.
    ...Object.fromEntries(['front', 'back'].map(side => [side, {...cardCodec(N3).fields[side], untagged: true}]))
  },
  required: ['formatVersion'], readRequired: [], oneOf: [['front', 'frontImage'], ['back', 'backImage']], shacl: 'https://solid-memo.com/ns/shapes/card/v7.ttl#shape'
});

/** The module only reads these two. Any address can be a person, so no class is asked for. */
const profile = {
  file: 'profile', name: 'Profile', module: 'profile', types: [],
  fields: {name: field(FOAF + 'name'), formattedName: field(VCARD + 'fn')}, required: [], readable: false
};

export const definitions = [
  addressBook, bookmark, card, chat, chatMessage, contact, contactGroup, deck, event, issue, movie, note, profile, recipe,
  task, taskColumn, tracker
];

/** Documents that belong to another one and hold more than one record, so that no shape fits them. */
export const plainTrees = [
  {name: 'DeckCards', label: 'Flashcards of a deck'},
  {name: 'DeckReviews', label: 'Study progress of a deck'},
  {name: 'TrackerIssues', label: 'Issues of a tracker'}
];
