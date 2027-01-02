// SPDX-License-Identifier: MIT
/**
 * Keeps native records in step with the storage that a person connected in
 * remoteStorage.js. Other storages, such as remoteStorage itself or Dropbox,
 * have no data format of their own; `current` is then undefined.
 */
import {indexedDBKeep, offlineRecords} from './offline.js';

const BACKENDS = ['solid', 'lws', 'nextgraph', 'atomic'];

/** What a module's native() needs, and a name for this account. */
export async function nativeConnection(remoteStorage, backends = BACKENDS) {
  const {backend} = remoteStorage;
  if (!backends.includes(backend)) return undefined;
  if (backend === 'solid') {
    const session = remoteStorage.solid.getSession(), root = remoteStorage.solid.getPodURL();
    if (!session?.info.isLoggedIn || !root) return undefined;
    const {webId} = session.info;
    return {account: JSON.stringify([backend, webId, root]), connection: {backend, webId, root, async fetch(...request) {
      const response = await session.fetch(...request);
      // Otherwise a login that ended would look like an empty storage.
      if (response.status === 401) throw Error('Your Solid login has ended. Connect again.');
      return response;
    }}};
  }
  const connection = await remoteStorage[backend].getNativeConnection();
  const place = {lws: () => connection.root, nextgraph: () => connection.session.private_store_id, atomic: () => connection.parent};
  return {account: JSON.stringify([backend, place[backend]()]), connection};
}

/**
 * `open(connection)` gives the records, such as `connection => nativeNotes(connection, {N3})`.
 * `name` keeps the data types of one app apart. The other options are those of
 * offlineRecords. The account is remembered until the person disconnects, so that its
 * records are there at once when the page opens. `backends` leaves out storages for which
 * the module has no format. `onStatus({connected, syncing, unsent, errors, error})` is for the page.
 */
export function nativeSession(remoteStorage, {name, open, identity, keepBoth, unordered, asCopy, onChange, onStatus = () => {},
  backends, every = 300000, keepFor = indexedDBKeep, storage = globalThis.localStorage}) {
  const remembered = 'native-records:' + name;
  let current, generation = 0, timer, soon;

  async function report() {
    const mine = current;
    const entries = mine ? await mine.records.list() : [];
    if (mine !== current) return;
    onStatus({connected: Boolean(mine?.live), syncing: Boolean(mine?.running), unsent: await mine?.records.unsent() ?? 0,
      errors: entries.filter(entry => entry.error).map(({id, error}) => ({id, error})), error: mine?.error});
  }

  /** The records of an account on this device. They can be used before, and without, a connection. */
  function select(backend, account) {
    const mine = {backend, account, live: undefined, skipped: []};
    const remote = method => async (...parameters) => {
      if (!mine.live) throw Error('Not connected');
      if (method === 'getAll') mine.skipped = [];
      return mine.live[method](...parameters);
    };
    const locks = globalThis.navigator?.locks;
    mine.records = offlineRecords({
      records: Object.fromEntries(['get', 'getAll', 'create', 'update', 'delete'].map(method => [method, remote(method)])),
      keep: keepFor(account), identity, keepBoth, unordered, asCopy, unreadable: () => mine.skipped,
      ...(locks && {exclusive: task => locks.request('native ' + account, task)}),
      onChange(event) {
        if (mine !== current) return;
        if (event.origin === 'device') sendSoon();
        tabs?.postMessage({account, event: {...event, origin: 'storage'}});
        onChange?.(event);
      }
    });
    return mine;
  }

  /** `all` also reads what other apps and devices changed, which takes a request for each record. */
  function sync(all = true) {
    const mine = current;
    if (!mine?.live) return Promise.resolve();
    // A change that comes in meanwhile needs one more round.
    if (mine.running) { mine.again = true; mine.all ||= all; return mine.running; }
    mine.all = all;
    mine.running = (async () => {
      do {
        const complete = mine.all;
        mine.again = mine.all = false;
        try {
          await (complete ? mine.records.sync() : mine.records.send());
          mine.error = undefined;
        } catch (error) { mine.error = error.message; }
      } while (mine.again && !mine.error && mine === current);
    })().finally(() => { mine.running = undefined; return report(); });
    report();
    return mine.running;
  }
  const sendSoon = () => { clearTimeout(soon); soon = setTimeout(() => sync(false), 1000); };

  async function leave() {
    const mine = current;
    current = undefined;
    storage?.removeItem(remembered);
    // A sync that is still running would bring the records back.
    if (mine) { mine.live = undefined; await mine.running; await mine.records.clear(); }
  }

  async function connected() {
    const turn = ++generation;
    let found, failure;
    try { found = await nativeConnection(remoteStorage, backends); } catch (error) { failure = error.message; }
    if (turn !== generation) return;
    if (failure) { onStatus({connected: false, syncing: false, unsent: 0, errors: [], error: failure}); return; }
    const account = found && name + ' ' + found.account;
    if (current && current.account !== account) await leave();
    if (turn !== generation) return;
    if (!found) { await report(); return; }
    const {backend} = found.connection;
    const mine = current ||= select(backend, account);
    mine.live = open({...found.connection, onUnreadable(address, error) {
      mine.skipped.push(address);
      console.warn('Skipped ' + address + ': ' + error.message);
    }});
    storage?.setItem(remembered, JSON.stringify({backend, account}));
    clearInterval(timer);
    // None of these storages tells about changes that other apps make.
    timer = setInterval(returned, every);
    await sync();
  }

  async function disconnected() {
    generation++;
    clearInterval(timer); clearTimeout(soon);
    await leave();
    await report();
  }

  const returned = () => { if (!globalThis.document?.hidden) sync(); };
  const listeners = [['connected', connected], ['disconnected', disconnected]];
  for (const [event, listener] of listeners) remoteStorage.on(event, listener);
  globalThis.addEventListener?.('online', returned);
  // Other tabs share the records on this device, so tell them what changed.
  const tabs = globalThis.BroadcastChannel && globalThis.document ? new BroadcastChannel(remembered) : undefined;
  if (tabs) tabs.onmessage = ({data}) => { if (current?.account === data.account) onChange?.(data.event); };
  globalThis.document?.addEventListener('visibilitychange', returned);

  const last = JSON.parse(storage?.getItem(remembered) || 'null');
  if (last && last.backend === remoteStorage.backend) current = select(last.backend, last.account);
  const ready = remoteStorage.connected ? connected() : report();

  return {
    /** The records of the account: list, get, create, update, delete and adopt. Undefined for other storages. */
    get current() { return current?.records; },
    get backend() { return current?.backend; },
    ready, sync: () => sync(),
    close() {
      generation++;
      clearInterval(timer); clearTimeout(soon);
      current = undefined;
      for (const [event, listener] of listeners) remoteStorage.removeEventListener(event, listener);
      globalThis.removeEventListener?.('online', returned);
      tabs?.close();
      globalThis.document?.removeEventListener('visibilitychange', returned);
    }
  };
}
