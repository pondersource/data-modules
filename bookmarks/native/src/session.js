// SPDX-License-Identifier: MIT
import * as N3 from 'n3';
import {nativeSession} from '../../../native/src/session.js';
import {createNativeBookmarks} from './index.js';

/** Bookmarks in the own format of the storage that is connected. See `nativeSession` in `native/README.md`. */
export function bookmarksSession(remoteStorage, options) {
  return nativeSession(remoteStorage, {
    name: 'bookmarks', identity: ['url', 'title'], keepBoth: ['url', 'title', 'description', 'tags'], unordered: ['tags'],
    open: createNativeBookmarks(N3), ...options
  });
}
