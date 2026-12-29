// SPDX-License-Identifier: MIT
/** The LDO types at work: LDO reads what the modules write, and what LDO writes fits the shapes. */
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test} from 'node:test';
import {createLdoDataset, set} from '@ldo/ldo';
import {writtenRecords} from './records.js';
import {checker, parse} from './validate.js';

// LDO writes imports without an extension, for a bundler.
registerHooks({resolve: (specifier, context, next) => next(/\/ldo\/[^/]*$/.test(context.parentURL ?? '') && specifier.startsWith('./') ? specifier + '.ts' : specifier, context)});
const shapeType = async name => {
  const {definitions} = await import('../src/definitions.js'), {file} = definitions.find(item => item.name === name);
  return (await import(`../ldo/${file}.shapeTypes.ts`))[name + 'ShapeType'];
};
const made = writtenRecords();
const id = 'https://pod.test/record#it', time = '2026-01-02T03:04:05.000Z';
const quadsOf = dataset => [...dataset];
const sorted = values => [...values].sort();

test('LDO reads records of the modules with the field names of the modules', async () => {
  const open = async (type, by) => {
    const record = (await made).find(item => item.type === type && item.by.startsWith(by));
    return createLdoDataset(record.quads).usingType(await shapeType(type)).fromSubject(record.id);
  };
  const bookmark = await open('Bookmark', 'Bookmark with everything');
  assert.equal(bookmark.title, 'An "example"');
  assert.equal(bookmark.url['@id'], 'https://example.com/a?x=1#y');
  assert.deepEqual(sorted([...bookmark.tags].map(tag => tag['@id'] ?? tag)), ['To read', 'https://example.org/topic']);
  const contact = await open('Contact', 'Contact with everything');
  assert.deepEqual([contact.name, contact.organization], ['Ada', 'ACME']);
  assert.deepEqual([...contact.emails].map(email => email.value['@id']), ['mailto:ada@example.com']);
  assert.deepEqual([...contact.webIds].map(webId => webId.value), ['https://ada.example/card#me']);
  const recipe = await open('Recipe', 'Recipe with everything');
  assert.deepEqual([...recipe.instructions].sort((a, b) => a.position - b.position).map(step => step.text), ['Boil', 'Serve']);
  const event = await open('Event', 'Event with little');
  assert.deepEqual([event.uid, event.start], ['holiday', '2026-12-25']);
});

test('what LDO writes fits the shapes', async () => {
  const examples = {
    Bookmark: {type: {'@id': 'Bookmark'}, url: {'@id': 'https://example.com/'}, title: 'Example', tags: set('To read', {'@id': 'https://example.org/topic'}), createdAt: time},
    Contact: {type: {'@id': 'Individual'}, name: 'Ada', emails: set({'@id': id + '-mail', value: {'@id': 'mailto:ada@example.com'}})},
    Note: {type: {'@id': 'TextDigitalDocument'}, content: 'Milk', created: time},
    Event: {type: {'@id': 'Vevent'}, uid: 'meeting', title: 'Planning', start: time},
    Chat: {type: {'@id': 'LongChat'}, title: 'Friends'},
    ChatMessage: {content: 'Hi', author: {'@id': 'https://ada.example/card#me'}, created: time}
  };
  for (const [type, example] of Object.entries(examples)) {
    const dataset = createLdoDataset();
    dataset.usingType(await shapeType(type)).fromJson({'@id': id, ...example});
    const quads = quadsOf(dataset);
    assert.ok(await (await checker(type))(quads, id), type + ': ' + quads.map(({predicate, object}) => predicate.value + ' ' + object.value + ' ' + object.datatype?.value).join('\n'));
  }
});

test('the WebID of a contact stays a text and an email address a link, although both are a vcard:value', async () => {
  const dataset = createLdoDataset();
  dataset.usingType(await shapeType('Contact')).fromJson({'@id': id, type: {'@id': 'Individual'}, name: 'Ada',
    emails: set({'@id': id + '-mail', value: {'@id': 'mailto:ada@example.com'}}),
    webIds: set({'@id': id + '-web', type: {'@id': 'WebID'}, value: 'https://ada.example/card#me'})});
  assert.ok(await (await checker('Contact'))(quadsOf(dataset), id));
  assert.equal(quadsOf(dataset).find(({subject, predicate}) => subject.value.endsWith('-web') && predicate.value.endsWith('#value')).object.termType, 'Literal');
});

// A limit of LDO: one datatype for each predicate. If this fails, LDO may have become better: see the README.
test('LDO can not write an event that takes a whole day', async () => {
  const dataset = createLdoDataset();
  dataset.usingType(await shapeType('Event')).fromJson({'@id': id, type: {'@id': 'Vevent'}, uid: 'holiday', start: '2026-12-25'});
  const {object} = quadsOf(dataset).find(({predicate}) => predicate.value.endsWith('#dtstart'));
  assert.equal(object.datatype.value, 'http://www.w3.org/2001/XMLSchema#dateTime');
  assert.ok(!await (await checker('Event'))(quadsOf(dataset), id));
});
