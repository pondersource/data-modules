// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeCalendar, fromICalendar} from '../src/index.js';
import * as N3 from 'n3';
import {createBackends} from '../../../native/test/backends.js';

const {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID} = createBackends(N3);

const ICAL = 'http://www.w3.org/2002/12/cal/ical#';
const TERM = 'https://ontola.github.io/atomic-plugins/ontology/properties/atomic-calendar-';
const EVENT = 'https://ontola.github.io/atomic-plugins/ontology/classes/event-v1';
const NAME = 'https://atomicdata.dev/properties/name';
const SOURCE_ID = 'https://atomicdata.dev/work/v1/source-id';
const IS_A = 'https://atomicdata.dev/properties/isA';
const zone = {timeZone: 'Europe/Amsterdam'};
const meeting = {uid: 'meeting', title: 'Planning', location: 'Utrecht',
  start: {value: '2026-11-24T09:00:00', timezone: 'Europe/Amsterdam'}, end: {value: '2026-11-24T10:30:00', timezone: 'Europe/Amsterdam'}};
const holiday = {uid: 'holiday', title: 'Holiday', start: {value: '2026-12-25'}, end: {value: '2026-12-27'}};

const backends = {
  solid: () => { const server = solidServer(); return {server, connection: {backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID}}; },
  lws: () => { const server = lwsServer(); return {server, connection: {backend: 'lws', fetch: server.fetch, root: server.root}}; },
  nextgraph: () => { const server = nextgraphEngine(); return {server, connection: {backend: 'nextgraph', ng: server.ng, session: server.session}}; },
  atomic: () => { const server = atomicStore(); return {server, connection: {backend: 'atomic', store: server.store, parent: 'did:ad:drive'}}; }
};

for (const [backend, make] of Object.entries(backends)) {
  test('events can be made, listed, changed and deleted in the own format of ' + backend, async () => {
    const calendar = nativeCalendar(make().connection, zone);
    assert.equal(calendar.backend, backend);
    const id = await calendar.create(meeting), other = await calendar.create(holiday);
    const all = await calendar.getAll();
    assert.deepEqual(Object.keys(all).sort(), [id, other].sort());
    assert.equal(all[id].title, 'Planning');
    assert.deepEqual(all[other].start, holiday.start);
    assert.deepEqual(all[other].end, holiday.end);
    const changed = await calendar.update(id, {title: 'Planning together', location: undefined});
    assert.equal(changed.title, 'Planning together');
    assert.equal((await calendar.get(id)).location, undefined);
    assert.equal((await calendar.get(id)).start.value.slice(0, 19), '2026-11-24T09:00:00');
    await calendar.delete(id);
    assert.deepEqual(Object.keys(await calendar.getAll()), [other]);
    await assert.rejects(calendar.get(id));
  });
}

test('a document on Solid, LWS or NextGraph holds plain RDF, without a copy of itself', async () => {
  for (const backend of ['solid', 'lws']) {
    const {server, connection} = backends[backend]();
    const calendar = nativeCalendar(connection);
    await calendar.update(await calendar.create(meeting), {title: 'Changed'});
    const text = [...server.files].at(backend === 'solid' ? -1 : 0)[1].body;
    assert.match(text, /ical#Vevent/);
    assert.doesNotMatch(text, /calendar\/sources/);
  }
  const {server, connection} = backends.nextgraph();
  const calendar = nativeCalendar(connection), id = await calendar.create(meeting);
  await calendar.update(id, {title: 'Changed'});
  assert.equal(server.updates.at(-1).match(/summary/g).length, 2, 'only the title is removed and added');
  assert.doesNotMatch(server.updates.at(-1), /dtstart/);
});

test('Solid: new events use the registered container, and a first one registers it', async () => {
  const fresh = solidServer(), first = nativeCalendar({backend: 'solid', fetch: fresh.fetch, root: POD, webId: WEB_ID});
  assert.ok((await first.create(meeting)).startsWith(POD + 'calendar/'));
  await first.create(holiday);
  const index = fresh.files.get(POD + 'settings/index.ttl').body;
  assert.equal(index.match(/instanceContainer/g).length, 1);
  assert.match(index, /ical#Vevent/);

  const solid = 'http://www.w3.org/ns/solid/terms#';
  const used = solidServer({'settings/index.ttl':
    `<#a> <${solid}forClass> <${ICAL}Vevent> ; <${solid}instanceContainer> <${POD}agenda/> .`});
  const second = nativeCalendar({backend: 'solid', fetch: used.fetch, root: POD, webId: WEB_ID});
  assert.ok((await second.create(meeting)).startsWith(POD + 'agenda/'));
});

test('an event of another app keeps its unknown data and its own way of writing times', async () => {
  const server = solidServer({'calendar/other.ttl': `@prefix s: <https://schema.org/> .
    <#party> a s:Event ; s:name "Feest"@nl ; s:startDate "2026-05-26T13:00" ; s:organizer <https://example.org/me> ;
      s:location [ a s:Place ; s:name "Park" ] .`});
  const calendar = nativeCalendar({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID});
  const id = POD + 'calendar/other.ttl#party';
  assert.equal((await calendar.getAll())[id].start.value, '2026-05-26T13:00:00');
  await calendar.update(id, {title: 'Groot feest'});
  const {body} = server.files.get(POD + 'calendar/other.ttl');
  assert.match(body, /"Groot feest"@nl/);
  assert.match(body, /"2026-05-26T13:00"/);
  assert.match(body, /organizer/);
  assert.match(body, /"Park"/);
});

test('a broken document is skipped and reported, and JSON-LD files of other apps are not overwritten', async () => {
  const server = solidServer({'calendar/broken.ttl': 'this is not RDF',
    'calendar/calendar.jsonld': `<#a> a <${ICAL}Vevent> ; <${ICAL}dtstart> "2026-05-26" .`});
  const skipped = [];
  const calendar = nativeCalendar({backend: 'solid', fetch: server.fetch, root: POD, webId: WEB_ID,
    onUnreadable: address => skipped.push(address)});
  assert.equal(Object.keys(await calendar.getAll()).length, 1);
  assert.deepEqual(skipped, [POD + 'calendar/broken.ttl']);
  await assert.rejects(calendar.update(POD + 'calendar/calendar.jsonld#a', {title: 'x'}), /JSON/);
});

test('changes made elsewhere are never overwritten, and other data is never deleted', async () => {
  const {server, connection} = backends.solid();
  let interfere = false;
  const fetch = async (address, init) => {
    if (interfere && init?.method === 'PUT') { interfere = false; server.put(String(address), server.files.get(String(address)).body); }
    return server.fetch(address, init);
  };
  const calendar = nativeCalendar({...connection, fetch}), id = await calendar.create(meeting);
  interfere = true;
  await assert.rejects(calendar.update(id, {title: 'Late'}), {message: /changed elsewhere/});
  const address = id.split('#')[0];
  server.put(address, server.files.get(address).body + '\n<#note> <https://schema.org/text> "Keep me" .');
  await assert.rejects(calendar.delete(id), /other data/);
});

test('NextGraph refuses addresses that would end a SPARQL statement early', async () => {
  const {connection, server} = backends.nextgraph();
  const calendar = nativeCalendar(connection);
  await assert.rejects(calendar.get('did:ng:o:x> } } ; DROP ALL #'), /Invalid NextGraph/);
  const id = await calendar.create({...meeting, title: 'Quote " } } ; DROP ALL ; \\ \n end'});
  assert.equal((await calendar.get(id)).title, 'Quote " } } ; DROP ALL ; \\ \n end');
  assert.equal(server.documents.size, 1);
});

test('Atomic rows use the published Event class with exact times, in one table', async () => {
  const {server, connection} = backends.atomic(), calendar = nativeCalendar(connection, zone);
  const [id, day] = await Promise.all([calendar.create(meeting), calendar.create(holiday)]);
  const {'https://atomicdata.dev/properties/parent': table, ...row} = server.rows.get(id);
  assert.deepEqual(row, {[IS_A]: [EVENT], [NAME]: 'Planning', [SOURCE_ID]: meeting.uid, [TERM + 'day']: '2026-11-24', [TERM + 'location']: 'Utrecht',
    [TERM + 'start']: '2026-11-24T09:00:00+01:00', [TERM + 'end']: '2026-11-24T10:30:00+01:00',
    [TERM + 'recurrence']: {calendarId: 'atomic', event: {id: meeting.uid, start: {dateTime: '2026-11-24T09:00:00+01:00', timeZone: 'Europe/Amsterdam'},
      end: {dateTime: '2026-11-24T10:30:00+01:00'}}}});
  const read = await calendar.get(id);
  assert.deepEqual([read.uid, read.start, read.end, read.recurrence], [meeting.uid, meeting.start, meeting.end, undefined]);
  assert.equal(server.rows.get(table)['https://atomicdata.dev/properties/classtype'], EVENT);
  assert.equal(server.rows.size, 3, 'two events and one table');
  assert.deepEqual([server.rows.get(day)[TERM + 'all-day'], server.rows.get(day)[TERM + 'end-day']], [true, '2026-12-27']);
  await nativeCalendar(connection, zone).create(holiday);
  assert.equal(server.rows.size, 4, 'the table is found again');
});

test('Atomic: inside an app, without a parent and with more rows than one query gives', async () => {
  const {store, rows} = atomicStore({inApp: true}), calendar = nativeCalendar({backend: 'atomic', store}, zone);
  const id = await calendar.create(meeting);
  await calendar.update(id, {title: 'Changed'});
  const row = rows.get(id), table = row['https://atomicdata.dev/properties/parent'];
  assert.equal(rows.get(table)['https://atomicdata.dev/properties/parent'], 'did:ad:app');
  for (let i = 0; i < 520; i++) rows.set('did:ad:more' + i, {...row});
  assert.equal(Object.keys(await calendar.getAll()).length, 521);
  assert.equal((await calendar.getAll())[id].title, 'Changed');
});

test('Atomic: a save for later is kept, a save that is not stored is an error', async () => {
  const calendar = outcome => nativeCalendar({backend: 'atomic', store: atomicStore({outcome}).store, parent: 'did:ad:drive'}, zone);
  assert.ok(await calendar('offline').create(meeting));
  await assert.rejects(calendar('queued').create(meeting), /did not save/);
});

test('Atomic series keep wall time in their zone, and read back as they were', async () => {
  const {server, connection} = backends.atomic(), calendar = nativeCalendar(connection, zone);
  const recurrence = {rules: ['FREQ=WEEKLY;UNTIL=20270401'], dates: [], excludedDates: [{value: '2026-12-01T09:00:00', timezone: 'Europe/Amsterdam'}]};
  const id = await calendar.create({...meeting, end: undefined, duration: 'P1DT1H', recurrence});
  const {event, calendarId} = server.rows.get(id)[TERM + 'recurrence'];
  assert.equal(calendarId, 'atomic');
  assert.deepEqual(event.recurrence, ['RRULE:FREQ=WEEKLY;UNTIL=20270401T215959Z', 'EXDATE;TZID=Europe/Amsterdam:20261201T090000']);
  assert.deepEqual(event.start, {dateTime: '2026-11-24T09:00:00+01:00', timeZone: 'Europe/Amsterdam'});
  assert.equal(server.rows.get(id)[TERM + 'end-day'], '2026-11-25');
  const read = await calendar.get(id);
  assert.deepEqual(read.start, meeting.start);
  assert.deepEqual(read.end, {value: '2026-11-25T10:00:00', timezone: 'Europe/Amsterdam'});
  assert.deepEqual(read.recurrence.excludedDates, recurrence.excludedDates);
  const before = JSON.stringify(server.rows.get(id)[TERM + 'recurrence']);
  await calendar.update(id, {title: 'Weekly'});
  assert.equal(JSON.stringify(server.rows.get(id)[TERM + 'recurrence']), before);
});

test('Atomic: a series of another calendar can be renamed but not changed', async () => {
  const {server, connection} = backends.atomic();
  server.rows.set('did:ad:google', {[IS_A]: [EVENT], [NAME]: 'Standup', [TERM + 'day']: '2026-11-24', [TERM + 'start']: '2026-11-24T09:00:00+01:00',
    [TERM + 'end']: '2026-11-24T09:15:00+01:00', [TERM + 'recurrence']: {calendarId: 'work', event: {id: 'g1', recurrence: ['RRULE:FREQ=DAILY'],
      start: {dateTime: '2026-11-24T09:00:00+01:00', timeZone: 'Europe/Amsterdam'}, end: {dateTime: '2026-11-24T09:15:00+01:00'}}}});
  const calendar = nativeCalendar(connection, zone);
  await calendar.update('did:ad:google', {title: 'Daily'});
  assert.equal(server.rows.get('did:ad:google')[TERM + 'recurrence'].calendarId, 'work');
  await assert.rejects(calendar.update('did:ad:google', {recurrence: {rules: ['FREQ=WEEKLY']}}), /another calendar/);
});

test('Atomic: clock changes, moved days and unstorable events', async () => {
  const {server, connection} = backends.atomic(), calendar = nativeCalendar(connection, zone);
  const at = async value => server.rows.get(await calendar.create({uid: 'x', start: {value}}))[TERM + 'start'];
  assert.equal(await at('2026-03-29T02:30:00'), '2026-03-29T03:30:00+02:00', 'skipped hour');
  assert.equal(await at('2026-10-25T02:30:00'), '2026-10-25T02:30:00+02:00', 'first of the repeated hour');
  assert.equal(await at('2026-10-25T12:00:00Z'), '2026-10-25T12:00:00Z');
  const id = await calendar.create(meeting);
  server.rows.get(id)[TERM + 'day'] = '2026-11-26';
  assert.deepEqual((await calendar.get(id)).start, {value: '2026-11-26T09:00:00', timezone: 'Europe/Amsterdam'});
  const flight = {uid: 'f', title: 'Flight', start: {value: '2026-06-01T10:00:00', timezone: 'Europe/Amsterdam'}, end: {value: '2026-06-01T12:00:00', timezone: 'America/New_York'}};
  const {start, end} = await calendar.get(await calendar.create(flight));
  assert.deepEqual({start, end}, {start: flight.start, end: flight.end});
  const moment = server.rows.get(await calendar.create({...flight, end: flight.start}));
  assert.equal(moment[TERM + 'recurrence'], undefined, 'Atomic refuses a payload without a length');
  const before = {[IS_A]: [EVENT], [NAME]: 'Made in Atomic', [TERM + 'day']: '2026-01-01'};
  server.rows.set('did:ad:theirs', before);
  assert.equal((await calendar.update('did:ad:theirs', {title: 'Renamed'})).uid, 'did:ad:theirs');
  assert.deepEqual(server.rows.get('did:ad:theirs'), {...before, [NAME]: 'Renamed'});
  await assert.rejects(calendar.create({...meeting, recurrenceId: meeting.start}), /changed occurrence/);
  assert.equal(server.rows.get(await calendar.create({uid: 'y', start: {value: '2026-01-01'}}))[NAME], 'Untitled event');
});

test('an imported iCalendar event can be stored on every backend', async () => {
  const [event] = fromICalendar('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//x//EN\r\nBEGIN:VEVENT\r\nUID:ics\r\nDTSTAMP:20260101T000000Z\r\n' +
    'SUMMARY:Imported\r\nDTSTART:20260601T080000Z\r\nDURATION:PT45M\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
  for (const [backend, make] of Object.entries(backends)) {
    const calendar = nativeCalendar(make().connection, zone), read = await calendar.get(await calendar.create(event));
    assert.equal(read.start.value, '2026-06-01T08:00:00Z', backend);
    if (backend === 'atomic') assert.equal(read.end.value, '2026-06-01T08:45:00Z');
    else assert.equal(read.duration, 'PT45M', backend);
  }
});

test('permissions are checked for reading and for writing', async () => {
  const {connection} = backends.atomic();
  const calendar = nativeCalendar(connection, {permission: mode => mode === 'r'});
  assert.deepEqual(await calendar.getAll(), {});
  await assert.rejects(calendar.create(meeting), /no permission/);
  assert.throws(() => nativeCalendar({backend: 'dropbox'}), /no data format/i);
});
