// SPDX-License-Identifier: MIT
import * as N3 from 'n3';
import {nativeSession} from '../native/src/session.js';
import {nativeNotes} from './native.js';

/** Notes in the own format of the storage that is connected. See `nativeSession` in `native/README.md`. */
export function notesSession(remoteStorage, options) {
  return nativeSession(remoteStorage, {
    name: 'notes', identity: ['content'], open: connection => nativeNotes(connection, {N3}), ...options
  });
}
