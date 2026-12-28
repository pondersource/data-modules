// SPDX-License-Identifier: MIT
import {solidDocuments, lwsDocuments, nextgraphDocuments} from './documents.js';
import {rdfRecords, atomicRecords} from './records.js';

export {NativeConflict, solidDocuments, lwsDocuments, nextgraphDocuments} from './documents.js';
export {rdfRecords, atomicRecords} from './records.js';
export {fieldsCodec} from './fields.js';

const READS = ['get', 'getAll'];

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
  const rdf = documents => rdfRecords({documents, codec: type.rdf, Parser: N3.Parser, Writer: N3.Writer, onUnreadable});
  const backends = {
    solid: () => {
      const documents = solidDocuments({container: new URL(type.folder, connection.root).href, ...connection}, N3);
      return rdf(type.solid ? type.solid(documents, N3) : documents);
    },
    lws: () => rdf(lwsDocuments(connection, N3)),
    nextgraph: () => rdf(nextgraphDocuments(connection, N3)),
    atomic: () => atomicRecords({...connection, codec: type.atomic, onUnreadable})
  };
  if (!Object.hasOwn(backends, connection.backend)) throw Error('This storage has no data format of its own');
  if (connection.backend === 'atomic' && !type.atomic) throw Error('Atomic has no published type for this data yet');
  const records = backends[connection.backend]();
  return Object.fromEntries(Object.entries(records).map(([name, value]) => [name, typeof value !== 'function' ? value :
    async (...parameters) => {
      if (!permission(READS.includes(name) ? 'r' : 'rw')) throw Error('This app has no permission for this data');
      return value(...parameters);
    }]));
}
