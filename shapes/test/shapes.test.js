// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as N3 from 'n3';
import {definitions} from '../src/definitions.js';
import {generate} from '../src/generate.js';
import {column, otherRecords} from './others.js';
import {writtenRecords} from './records.js';
import {checker, load, parse, shexCheck} from './validate.js';
import {calendarShape, CAL} from '../../calendar/vanilla/src/schemas.js';

const {namedNode, literal, quad} = N3.DataFactory;
const XSD = 'http://www.w3.org/2001/XMLSchema#';
const checks = {};
const fits = async ({type, quads, id}, kind) => (await (checks[kind + type] ??= checker(type, kind)))(quads, id);
const hasReadable = type => definitions.find(({name}) => name === type).readable !== false;
const records = await writtenRecords();
records.push({type: 'TaskColumn', by: 'column of Solid Kanban', ...await column()});

test('the files are up to date with the definitions', async () => {
  for (const [path, text] of Object.entries(generate())) {
    if (!path.startsWith('.')) assert.equal(await load(path), text, `Run npm run build: ${path} is old`);
  }
});

for (const record of records) {
  test('what the module writes fits its shapes: ' + record.by, async () => {
    assert.ok(await fits(record, 'written'));
    if (hasReadable(record.type)) assert.ok(await fits(record, 'readable'));
  });
}

test('data of other apps that the modules read fits the readable shapes', async () => {
  const others = await otherRecords();
  assert.ok(others.length > 40);
  for (const record of others) {
    assert.ok(await fits(record, 'readable'), record.by);
    await fits(record, 'written'); // Only that SHACL and ShEx agree.
  }
});

test('a record without a required field, or with another kind of value, does not fit', async () => {
  for (const record of records) {
    const {fields, required = [], shacl} = definitions.find(({name}) => name === record.type);
    for (const [key, {predicates}] of Object.entries(fields)) {
      if (!predicates) continue;
      const own = ({subject, predicate}) => subject.value === record.id && predicate.value === predicates[0];
      if (!record.quads.some(own)) continue;
      const without = {...record, quads: record.quads.filter(item => !own(item))};
      if (required.includes(key)) assert.ok(!await fits(without, 'written'), `${record.by} without ${key}`);
      else if (!shacl) assert.ok(await fits(without, 'written'), `${record.by} without ${key}`);
      const wrong = {...record, quads: record.quads.map(item => own(item) ? quad(item.subject, item.predicate, literal('x', namedNode(XSD + 'hexBinary'))) : item)};
      assert.ok(!await fits(wrong, 'written'), `${record.by} with a wrong ${key}`);
      if (hasReadable(record.type)) { await fits(without, 'readable'); await fits(wrong, 'readable'); }
    }
  }
});

test('the readable shapes ask for what the module can not do without', async () => {
  const data = (type, text) => ({type, quads: parse(`@prefix b: <http://www.w3.org/2002/01/bookmark#> . @prefix s: <https://schema.org/> .
    @prefix h: <http://schema.org/> . @prefix i: <http://www.w3.org/2002/12/cal/ical#> . @prefix a: <https://www.w3.org/ns/activitystreams#> .\n` + text), id: 'https://pod.test/a'});
  for (const [type, text, expected] of [
    ['Bookmark', '<https://pod.test/a> a b:Bookmark ; b:recalls <https://example.com/> .', true],
    ['Bookmark', '<https://pod.test/a> a b:Bookmark ; b:title "No address" .', false],
    ['Bookmark', '<https://pod.test/a> a s:Recipe ; b:recalls <https://example.com/> .', false],
    ['Note', '<https://pod.test/a> a s:TextDocument ; s:text "Text" .', true],
    ['Note', '<https://pod.test/a> a h:TextDigitalDocument .', false],
    ['Event', '<https://pod.test/a> a s:Event ; s:name "No UID" ; s:startDate "2026-12-25" .', true],
    ['Event', '<https://pod.test/a> a s:Event ; s:name "No start" .', false]
  ]) assert.equal(await fits(data(type, text), 'readable'), expected, text);
});

test('several tags fit, as a text and as a link', async () => {
  const tagged = tags => ({type: 'Bookmark', id: 'https://pod.test/a', quads: parse(`@prefix b: <http://www.w3.org/2002/01/bookmark#> .
    <https://pod.test/a> a b:Bookmark ; b:recalls <https://example.com/> ; b:hasTopic ${tags} .`)});
  for (const tags of ['"One"', '"One", "Two", <https://example.org/three>']) {
    for (const kind of ['written', 'readable']) assert.ok(await fits(tagged(tags), kind), tags);
  }
  assert.ok(!await fits(tagged('4'), 'written'));
});

test('events fit the ShEx shape that the calendar already had', () => {
  const check = shexCheck(calendarShape, CAL + 'VEvent'), events = records.filter(({type}) => type === 'Event');
  assert.ok(events.length);
  for (const {quads, id} of events) assert.ok(check(quads, id));
});
