// SPDX-License-Identifier: MIT
import {solidDocuments, lwsDocuments, nextgraphDocuments} from './documents.js';
import {rdfRecords, atomicRecords} from './records.js';

export {NativeConflict, solidDocuments, lwsDocuments, nextgraphDocuments} from './documents.js';
export {rdfRecords, atomicRecords, separate, isGone, CREATED_AT, atomicDate} from './records.js';
export {fieldsCodec} from './fields.js';
export {offlineRecords, memoryKeep, indexedDBKeep, inOrder} from './offline.js';
export {nativeSession, nativeConnection} from './session.js';

const READS = ['get', 'getAll'];

/** The RDF documents of a connection. `folder` is where new ones go in a Solid Pod. */
export function openDocuments(connection, folder, N3) {
  const backends = {
    solid: () => solidDocuments({container: new URL(folder, connection.root).href, ...connection}, N3),
    lws: () => lwsDocuments(connection, N3),
    nextgraph: () => nextgraphDocuments(connection, N3)
  };
  if (connection.backend === 'atomic') throw Error('Atomic has no published type for this data yet');
  if (!Object.hasOwn(backends, connection.backend)) throw Error('This storage has no data format of its own');
  return backends[connection.backend]();
}

/** The same records, of which every call asks for permission first. */
export function withPermission(records, permission) {
  return Object.fromEntries(Object.entries(records).map(([name, value]) => [name, typeof value !== 'function' ? value :
    async (...parameters) => {
      if (!permission(READS.includes(name) ? 'r' : 'rw')) throw Error('This app has no permission for this data');
      return value(...parameters);
    }]));
}

/**
 * Opens the records of one data type in a backend's own format.
 *
 * `connection` is one of:
 *   {backend: 'solid', fetch, root, webId, container?}
 *   {backend: 'lws', fetch, root}
 *   {backend: 'nextgraph', ng, session}
 *   {backend: 'atomic', store, table?, parent?}
 *
 * `type` has the module's `rdf` codec, its `atomic` codec if Atomic has a type for the data, and the `folder` for new
 * documents in a Solid Pod. With `solid(documents, N3)` it can wrap the documents of a Pod, for data that other Solid
 * apps spread over several documents. `permission('r' | 'rw')` is asked on every call.
 */
export function openNative(connection, type, {N3, permission = () => true}) {
  const {onUnreadable} = connection;
  if (connection.backend === 'atomic' && type.atomic) {
    return withPermission(atomicRecords({...connection, codec: type.atomic, onUnreadable}), permission);
  }
  const documents = openDocuments(connection, type.folder, N3);
  return withPermission(rdfRecords({documents: type.solid && documents.kind === 'solid' ? type.solid(documents, N3) : documents,
    codec: type.rdf, Parser: N3.Parser, Writer: N3.Writer, onUnreadable}), permission);
}
