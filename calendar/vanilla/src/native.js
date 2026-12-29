// SPDX-License-Identifier: MIT
/**
 * Calendar codecs for the shared record API in `native/src/records.js`: RDF
 * for Solid, LWS and NextGraph, and the published Event class for Atomic.
 */
import {ICAL, SCHEMA, SOURCE_KEY} from './schemas.js';

const HTTP_SCHEMA = 'http://schema.org/';

/** The document already holds everything, so do not store a copy of it inside itself. */
function withoutRdf(sources) {
  const {rdf, ...rest} = sources || {};
  return rest;
}

export function calendarRdfCodec({fromRDF, toRDF}, {Parser, Writer, DataFactory}) {
  return {
    types: [ICAL + 'Vevent', SCHEMA + 'Event', HTTP_SCHEMA + 'Event'],
    read(text, options) {
      return fromRDF(text, options).map(event => ({
        id: event.sources.rdf.subject.value,
        record: {...event, sources: withoutRdf(event.sources)}
      }));
    },
    write(event, {id, text}) {
      const current = text === undefined ? undefined :
        fromRDF(text, {baseIRI: id.split('#')[0]}).find(item => item.sources.rdf.subject.value === id);
      if (text !== undefined && !current) throw Error('This document does not hold the event');
      // The document as it is now decides what is kept, not an older copy from the caller.
      const sources = current ? current.sources : withoutRdf(event.sources);
      const quads = new Parser({format: 'N-Quads', blankNodePrefix: ''}).parse(toRDF({...event, sources}, {id}));
      const graph = current ? sources.rdf.graph.value : '';
      const kept = withoutRdf(sources);
      return new Writer({format: 'N-Quads'}).quadsToString(quads.flatMap(quad => {
        const own = quad.predicate.value === SOURCE_KEY && quad.subject.value === id && quad.graph.value === graph;
        if (!own) return [quad];
        if (!Object.keys(kept).length) return [];
        return [DataFactory.quad(quad.subject, quad.predicate, DataFactory.literal(JSON.stringify(kept)), quad.graph)];
      }));
    }
  };
}

const ONTOLOGY = 'https://ontola.github.io/atomic-plugins/ontology/';
const calendarProperty = name => ONTOLOGY + 'properties/atomic-calendar-' + name;
const NAME = 'https://atomicdata.dev/properties/name';
const DAY = calendarProperty('day');
const END_DAY = calendarProperty('end-day');
const ALL_DAY = calendarProperty('all-day');
const START = calendarProperty('start');
const END = calendarProperty('end');
const LOCATION = calendarProperty('location');
const NOTES = calendarProperty('notes');
const RECURRENCE = calendarProperty('recurrence');
/**
 * The identity of a record in the calendar it came from, against duplicate
 * imports. This is where the UID goes; the class does not list it, but a row
 * may have more than its class.
 */
const SOURCE_ID = 'https://atomicdata.dev/work/v1/source-id';

/** The `calendarId` that Atomic's own Repeat control gives to a series. */
const NATIVE_SERIES = 'atomic';
/** A name is required by the class; an event without a title is valid elsewhere. */
const UNTITLED = 'Untitled event';

const DAY_MS = 86400000;
const pad = (number, length = 2) => String(number).padStart(length, '0');
const isDate = value => value.length === 10;
const hasOffset = value => /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
const addDays = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY_MS);
const compact = value => value.replace(/[-:]/g, '');

/** The wall clock time in a zone, as if it were UTC, in milliseconds. */
function wallClock(ms, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric'
  }).formatToParts(ms).map(part => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

/** The instant of a local time. A time that is skipped by a clock change moves on, a repeated one is the first. */
function zonedInstant(local, zone) {
  const wall = Date.parse(local + 'Z');
  const offsets = [wall - DAY_MS, wall + DAY_MS].map(ms => wallClock(ms, zone) - ms);
  const exact = offsets.map(offset => wall - offset).filter(ms => wallClock(ms, zone) === wall);
  return exact.length ? Math.min(...exact) : wall - offsets[0];
}

function withOffset(ms, zone) {
  const wall = wallClock(ms, zone), offset = Math.round((wall - ms) / 60000);
  return new Date(wall).toISOString().slice(0, 19) + (offset < 0 ? '-' : '+') +
    pad(Math.floor(Math.abs(offset) / 60)) + ':' + pad(Math.abs(offset) % 60);
}

const localTime = (value, zone) => new Date(wallClock(Date.parse(value), zone)).toISOString().slice(0, 19);
const utc = ms => new Date(ms).toISOString().slice(0, 19) + 'Z';

/**
 * Rows of the published `event-v1` class, which Atomic's calendar view and
 * Calendar app also use. Next to the fields of that class, a row has the UID.
 * The name of a time zone is in the payload for a series, which Atomic also
 * reads without one. There is no place yet for a changed occurrence of a series.
 *
 * `timeZone` gives the zone for times without one; the default is the zone of
 * the person using the app.
 */
export function calendarAtomicCodec({validateEvent}, ICALJS, {timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone} = {}) {
  const zoneOf = time => time.timezone || timeZone;
  const instant = time => hasOffset(time.value) ? Date.parse(time.value) : zonedInstant(time.value, zoneOf(time));
  const exact = time => hasOffset(time.value) ? time.value : withOffset(instant(time), zoneOf(time));

  function endOf(event) {
    if (event.end || !event.duration) return event.end;
    const duration = ICALJS.Duration.fromString(event.duration), {start} = event;
    const sign = duration.isNegative ? -1 : 1;
    const days = sign * (duration.weeks * 7 + duration.days);
    const seconds = sign * (duration.hours * 3600 + duration.minutes * 60 + duration.seconds);
    const moved = addDays(start.value.slice(0, 10), days) + start.value.slice(10);
    if (isDate(start.value)) {
      if (seconds) throw Error('The duration of an all-day event must be in whole days');
      return {value: moved};
    }
    const ms = instant({...start, value: moved}) + seconds * 1000;
    if (!hasOffset(start.value)) return {value: withOffset(ms, zoneOf(start))};
    const offset = start.value.slice(19);
    if (offset === 'Z') return {value: utc(ms)};
    const minutes = (offset[0] === '-' ? -1 : 1) * (Number(offset.slice(1, 3)) * 60 + Number(offset.slice(4)));
    return {value: new Date(ms + minutes * 60000).toISOString().slice(0, 19) + offset};
  }

  /** The recurrence lines that Atomic's calendar expands. */
  function recurrenceLines({rules = [], dates = [], excludedDates = []}, allDay, zone) {
    const rule = text => 'RRULE:' + text.replace(/UNTIL=([^;]+)/, (part, until) => {
      const date = until.slice(0, 4) + '-' + until.slice(4, 6) + '-' + until.slice(6, 8);
      if (allDay) return 'UNTIL=' + compact(date);
      if (until.endsWith('Z')) return part;
      const time = until.length > 8 ? until.slice(9, 11) + ':' + until.slice(11, 13) + ':' + until.slice(13, 15) : '23:59:59';
      return 'UNTIL=' + compact(utc(zonedInstant(date + 'T' + time, zone)));
    });
    const line = name => time => {
      if (isDate(time.value) !== allDay) throw Error('Dates in a series must be of the same kind as its start');
      if (allDay) return name + ';VALUE=DATE:' + compact(time.value);
      return hasOffset(time.value) ? name + ':' + compact(utc(Date.parse(time.value))) :
        name + ';TZID=' + (time.timezone || zone) + ':' + compact(time.value);
    };
    return [...rules.map(rule), ...dates.map(line('RDATE')), ...excludedDates.map(line('EXDATE'))];
  }

  function readLines(lines) {
    const recurrence = {rules: [], dates: [], excludedDates: []};
    for (const line of lines) {
      if (line.startsWith('RRULE:')) { recurrence.rules.push(line.slice(6)); continue; }
      const match = /^(EXDATE|RDATE)((?:;[^:]*)?):(.+)$/.exec(line);
      if (!match) throw Error('Unsupported recurrence: ' + line);
      const timezone = /;TZID=([^;:]+)/.exec(match[2])?.[1];
      recurrence[match[1] === 'RDATE' ? 'dates' : 'excludedDates'].push(...match[3].split(',').map(text => ({
        value: text.replace(/^(\d{4})(\d{2})(\d{2})/, '$1-$2-$3').replace(/T(\d{2})(\d{2})(\d{2})/, 'T$1:$2:$3'),
        ...(timezone ? {timezone} : {})
      })));
    }
    return recurrence;
  }

  function payloadOf(get) {
    const value = get(RECURRENCE);
    const payload = typeof value === 'string' ? JSON.parse(value) : value;
    return payload?.event ? payload : undefined;
  }

  return {
    class: ONTOLOGY + 'classes/event-v1',
    title: 'Events',
    properties: [NAME, DAY, END_DAY, ALL_DAY, START, END, LOCATION, NOTES, RECURRENCE, SOURCE_ID],

    /** A synchronized event with a payload belongs to its provider, so do not turn it into one of Atomic's own. */
    checkChange(property, get) {
      const payload = property === RECURRENCE ? payloadOf(get) : undefined;
      if (payload && payload.calendarId !== NATIVE_SERIES) {
        throw Error('This event comes from another calendar. Change it there.');
      }
    },

    read(get, {id}) {
      const day = get(DAY);
      if (typeof day !== 'string') throw Error('This event has no day');
      const series = payloadOf(get)?.event;
      if (series?.status === 'cancelled') throw Error('This occurrence was cancelled');
      const start = get(START), end = get(END);
      const event = {uid: get(SOURCE_ID) || id, title: get(NAME)};
      if (get(ALL_DAY) === true || typeof start !== 'string') {
        event.start = {value: day};
        const endDay = get(ALL_DAY) === true ? get(END_DAY) : undefined;
        if (typeof endDay === 'string' && endDay > day) event.end = {value: endDay};
      } else {
        // Moving the row to another day moves the event, as in Atomic's own calendar view.
        const shift = daysBetween(start.slice(0, 10), day);
        const zone = series?.start?.timeZone;
        const time = (text, zone) => {
          const value = zone ? localTime(text, zone) : text.replace(/\.\d+/, '');
          return {value: addDays(value.slice(0, 10), shift) + value.slice(10), ...(zone ? {timezone: zone} : {})};
        };
        event.start = time(start, zone);
        if (typeof end === 'string') event.end = time(end, series?.end?.timeZone || zone);
      }
      if (typeof get(LOCATION) === 'string') event.location = get(LOCATION);
      if (typeof get(NOTES) === 'string') event.description = get(NOTES);
      if (series?.recurrence?.length) event.recurrence = readLines(series.recurrence);
      if (series?.originalStartTime) {
        const {date, dateTime} = series.originalStartTime;
        event.recurrenceId = {value: date || dateTime.replace(/\.\d+/, '')};
      }
      return validateEvent(event);
    },

    write(event) {
      validateEvent(event);
      if (event.recurrenceId) throw Error('Atomic can not store a changed occurrence of a series yet');
      const allDay = isDate(event.start.value), end = endOf(event);
      const row = {[NAME]: event.title || UNTITLED, [DAY]: event.start.value.slice(0, 10), [SOURCE_ID]: event.uid};
      if (allDay) {
        row[ALL_DAY] = true;
        if (end) row[END_DAY] = end.value;
      } else {
        row[START] = exact(event.start);
        if (end) {
          row[END] = exact(end);
          const lastDay = row[END].slice(0, 10);
          if (lastDay > row[DAY]) row[END_DAY] = lastDay;
        }
      }
      if (event.location) row[LOCATION] = event.location;
      if (event.description) row[NOTES] = event.description;
      const {rules, dates, excludedDates} = event.recurrence || {};
      const repeats = Boolean(rules?.length || dates?.length || excludedDates?.length);
      const named = time => time?.timezone && !hasOffset(time.value) ? time.timezone : undefined;
      // Atomic does not show a payload of an event that has no length.
      const keepsZone = !allDay && named(event.start) && !(end && Date.parse(row[END]) <= Date.parse(row[START]));
      if (repeats || keepsZone) {
        const {value} = event.start;
        if (!allDay && hasOffset(value) && !value.endsWith('Z')) throw Error('A series needs a named time zone');
        const zone = value.endsWith('Z') ? 'UTC' : zoneOf(event.start);
        // Without an end, Atomic shows an hour, or one day.
        const until = allDay ? {date: row[END_DAY] || addDays(value, 1)} :
          {dateTime: row[END] || withOffset(Date.parse(row[START]) + 3600000, zone),
            ...(named(end) && named(end) !== zone && {timeZone: named(end)})};
        row[RECURRENCE] = {calendarId: NATIVE_SERIES, event: {
          id: event.uid,
          start: allDay ? {date: value} : {dateTime: row[START], timeZone: zone},
          end: until,
          ...(repeats && {recurrence: recurrenceLines(event.recurrence, allDay, zone)})
        }};
      }
      return row;
    }
  };
}
