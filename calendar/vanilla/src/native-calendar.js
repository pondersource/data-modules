// SPDX-License-Identifier: MIT
import {openNative} from '../../../native/src/index.js';
import {calendarRdfCodec, calendarAtomicCodec} from './native.js';

/** Calendar events in the own format of Solid, LWS, NextGraph or Atomic. */
export function createNativeCalendar(codecs, ICALJS, N3) {
  return (connection, {permission, timeZone} = {}) => openNative(connection, {
    rdf: calendarRdfCodec(codecs, N3),
    atomic: calendarAtomicCodec(codecs, ICALJS, {timeZone}),
    folder: 'calendar/'
  }, {N3, permission});
}
