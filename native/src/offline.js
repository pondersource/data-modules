// SPDX-License-Identifier: MIT
/**
 * Native records that also work without a connection. Everything is stored on
 * this device first and sent later, and nothing that a person wrote is dropped:
 *
 * - A record that was changed here and elsewhere, in the same field, becomes two
 *   records if the field is one of `keepBoth`. For other fields the last one wins.
 * - A record that was deleted elsewhere but changed here is made again.
 * - A record that was deleted here but changed elsewhere stays.
 * - What a storage refuses to save stays on this device, with its `error`. What it
 *   refuses to delete comes back, also with an `error`.
 *
 * A stored entry is {id, nativeId, base, local, deleted, tried, copyOf, error}. `base` is
 * the record as last read from the storage and `local` is what it should become.
 */
import {isGone} from './records.js';

const DATE = /^\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:\d\d)$/;
const ordered = value => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object' ?
  Object.fromEntries(Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => [key, ordered(value[key])])) :
  // A server may write the same time in another way.
  typeof value === 'string' && DATE.test(value) ? new Date(value).toISOString() : value;
const same = (one, other) => JSON.stringify(ordered(one)) === JSON.stringify(ordered(other));

const merge = (record, changes) =>
  Object.fromEntries(Object.entries({...record, ...changes}).filter(([, value]) => value !== undefined));

class ChangedTwice extends Error {}

/**
 * `records` is what a module's native() gives. `keep` stores the entries of this
 * account, see indexedDBKeep below. `identity` lists the fields that tell whether
 * two records are the same one, such as the text of a note. `unordered` lists the
 * fields with texts of which the order means nothing, such as tags. `asCopy(record)`
 * can change a record that becomes a second one. `onChange` is called
 * after every change, with {id, record, origin: 'device' | 'storage'}; `record` is
 * undefined for one that is gone. `unreadable()` returns the addresses that the
 * last getAll() skipped.
 */
export function offlineRecords({records, keep, identity, keepBoth = identity, unordered = [], asCopy = record => record,
  onChange = () => {},
  unreadable = () => [], exclusive = inOrder()}) {
  const visible = entry => !entry || entry.deleted ? undefined : entry.local || entry.base;
  const unsent = entry => Boolean(entry.local || entry.deleted);
  const sorted = (name, value) => unordered.includes(name) && Array.isArray(value) ? [...value].sort() : value;
  const equal = (one, other, name) => same(sorted(name, one[name]), sorted(name, other[name]));
  const isSame = (one, other) => identity.every(name => equal(one, other, name));
  /** The fields that differ. A field that was removed is there as undefined. */
  const difference = (before, after) => Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(name => !equal(before, after, name)).map(name => [name, after[name]]));
  const newId = () => 'new:' + crypto.randomUUID();

  async function change(id, update, origin) {
    let before;
    const entry = await keep.change(id, current => { before = visible(current); return update(current); });
    if (!same(before ?? null, visible(entry) ?? null)) onChange({id, record: visible(entry), origin});
    return entry;
  }

  /** The storage now holds `stored`. What was changed on top of `sent` in the meantime is still to be sent. */
  const settle = (id, nativeId, sent, stored) => change(id, entry => {
    if (!entry) return undefined;
    const later = entry.local ? difference(sent, entry.local) : {};
    return {id, nativeId, base: stored, ...(entry.deleted && {deleted: true}),
      ...(Object.keys(later).length && {local: merge(stored, later)})};
  }, 'storage');

  /** An earlier attempt did save this one. What was changed since then is still to be sent. */
  const recognise = (id, nativeId, stored) => change(id, entry => entry && {id, nativeId, base: stored, local: entry.local,
    ...(entry.deleted && {deleted: true})}, 'storage');

  async function sendNew(entry) {
    const {id, local, tried} = entry;
    if (!local) return;
    let nativeId;
    if (tried) {
      // An earlier attempt may have saved it without us hearing about it.
      const known = new Set((await keep.all()).map(item => item.nativeId));
      nativeId = Object.entries(await records.getAll()).find(([key, record]) => !known.has(key) && isSame(record, local))?.[0];
    }
    if (nativeId) {
      await recognise(id, nativeId, await records.get(nativeId));
      await sendChanges(await keep.get(id));
      return;
    }
    await keep.change(id, current => current && {...current, tried: true});
    nativeId = await records.create(local);
    // From here on a new attempt would make a second one.
    await keep.change(id, current => current && {...current, nativeId, base: local});
    await settle(id, nativeId, local, await records.get(nativeId));
  }

  async function sendChanges({id, nativeId, base, local}) {
    const mine = difference(base, local);
    try {
      const stored = await records.update(nativeId, current => {
        const theirs = difference(base, current);
        if (keepBoth.some(name => name in mine && name in theirs && !equal(mine, theirs, name))) throw new ChangedTwice();
        return mine;
      });
      await settle(id, nativeId, local, stored);
    } catch (error) {
      if (error instanceof ChangedTwice) {
        // The person may be editing this one, so it keeps their text and is saved as a new record.
        const theirs = await records.get(nativeId), other = 'other:' + nativeId;
        await change(other, () => ({id: other, nativeId, base: theirs}), 'storage');
        await change(id, entry => entry && {id, local: asCopy(entry.local || local), copyOf: nativeId}, 'storage');
        await sendNew({id, local: (await keep.get(id)).local});
      } else if (isGone(error)) {
        await change(id, entry => entry && {id, local: entry.local || local}, 'storage');
        await sendNew({id, local: (await keep.get(id)).local});
      } else throw error;
    }
  }

  async function sendDelete({id, nativeId, base}) {
    try {
      if (!Object.keys(difference(base, await records.get(nativeId))).length) await records.delete(nativeId);
      else {
        await change(id, () => ({id, nativeId, base}), 'storage');
        return;
      }
    } catch (error) { if (!isGone(error)) throw error; }
    await change(id, () => undefined, 'storage');
  }

  async function receive() {
    const stored = await records.getAll();
    const skipped = unreadable();
    const known = new Set();
    for (const entry of await keep.all()) {
      const {id, nativeId} = entry;
      if (!nativeId) continue;
      known.add(nativeId);
      if (nativeId in stored) {
        // Changes that are not sent yet are compared with the older base when they are sent.
        await change(id, current => current && !unsent(current) ? {id, nativeId, base: stored[nativeId]} : current, 'storage');
      } else if (!unsent(entry) && !skipped.some(address => nativeId.split('#')[0] === address.split('#')[0])) {
        // A list can be incomplete, so ask for the record itself before hiding it.
        try { await records.get(nativeId); } catch (error) {
          if (isGone(error)) await change(id, current => current && unsent(current) ? current : undefined, 'storage');
        }
      }
    }
    for (const [nativeId, base] of Object.entries(stored)) {
      if (known.has(nativeId)) continue;
      // This may be one of ours, of which the answer got lost when it was made.
      const mine = (await keep.all()).find(entry => entry.tried && !entry.nativeId && entry.local && isSame(base, entry.local));
      if (mine) await recognise(mine.id, nativeId, base);
      else await change(nativeId, current => current || {id: nativeId, nativeId, base}, 'storage');
    }
  }

  async function run(all) {
    const failed = new Map();
    for (const entry of (await keep.all()).filter(unsent)) {
      try {
        // An attempt to save it may have worked after all, so look in the storage before forgetting it.
        if (entry.deleted && !entry.nativeId) all = true;
        else if (entry.deleted) await sendDelete(entry);
        else await (entry.nativeId ? sendChanges(entry) : sendNew(entry));
      } catch (error) {
        failed.set(entry.id, error.message);
      }
    }
    if (!all && !failed.size) return;
    // This throws when there is no connection. If it works, then the storage itself refused those records.
    await receive();
    for (const entry of (await keep.all()).filter(item => item.deleted && !failed.has(item.id))) {
      await (entry.nativeId ? sendDelete(entry) : change(entry.id, () => undefined, 'storage'));
    }
    for (const [id, error] of failed) {
      await change(id, current => {
        if (!current) return undefined;
        const {deleted, ...rest} = current;
        return {...rest, error};
      }, 'storage');
    }
  }

  const list = async () => (await keep.all()).filter(visible).map(entry => ({
    id: entry.id, nativeId: entry.nativeId, record: visible(entry), unsent: unsent(entry),
    ...(entry.copyOf && {copyOf: entry.copyOf}), ...(entry.error && {error: entry.error})
  }));

  return {
    /** [{id, nativeId, record, unsent, error?, copyOf?}]. `id` stays the same on this device; other devices know `nativeId`. */
    list,
    async get(id) { return visible(await keep.get(id)); },
    async create(record) {
      const id = newId();
      await change(id, () => ({id, local: structuredClone(record)}), 'device');
      return id;
    },
    async update(id, changes) {
      return visible(await change(id, entry => {
        if (!visible(entry)) throw Error('This record no longer exists');
        const {error, ...rest} = entry;
        return {...rest, local: merge(visible(entry), structuredClone(changes))};
      }, 'device'));
    },
    async delete(id) {
      // One that was never sent can go at once, unless an attempt is not finished.
      await change(id, entry => entry && (entry.nativeId || entry.tried) ? {...entry, deleted: true} : undefined, 'device');
    },
    /** Gives up a change that was not sent, such as one that the storage refuses. One that was never saved is then gone. */
    async revert(id) {
      await change(id, ({nativeId, base} = {}) => nativeId && {id, nativeId, base}, 'device');
    },
    /** How many changes are waiting, deleted records included. */
    async unsent() { return (await keep.all()).filter(unsent).length; },
    /** Sends what is waiting. Rejects without a connection. */
    send: () => exclusive(() => run(false)),
    /** Sends what is waiting and then reads what is new. Rejects without a connection. */
    sync: () => exclusive(() => run(true)),
    /**
     * Stores a record from elsewhere, and resolves with its id once it was read
     * back complete. The caller may only then delete the original. It rejects,
     * and leaves no copy, if the storage can not hold a field. `except` names the
     * fields that the caller keeps in another way.
     */
    async adopt(record, {except = []} = {}) {
      const wanted = merge(record, Object.fromEntries(except.map(name => [name, undefined])));
      const holds = found => found && Object.keys(wanted).every(name => equal(found, wanted, name));
      const saved = (await keep.all()).find(entry => entry.nativeId && !unsent(entry) && holds(entry.base));
      if (saved) return saved.id;
      const id = newId();
      await exclusive(async () => {
        await keep.change(id, () => ({id, local: structuredClone(wanted)}));
        const drop = async () => {
          const {nativeId} = await keep.get(id) || {};
          if (nativeId) await records.delete(nativeId);
          await keep.change(id, () => undefined);
        };
        try {
          await sendNew({id, local: wanted});
          const {base} = await keep.get(id);
          const lost = Object.keys(wanted).filter(name => !equal(base, wanted, name));
          if (lost.length) throw Object.assign(Error('This storage can not hold: ' + lost.join(', ')), {lost});
        } catch (error) {
          await drop();
          throw error;
        }
      });
      onChange({id, record: visible(await keep.get(id)), origin: 'device'});
      return id;
    },
    /** Forgets what is safely stored elsewhere, for when a person disconnects. Unsent changes stay for the next time. */
    async clear() {
      for (const entry of await keep.all()) await keep.change(entry.id, current => current && unsent(current) ? current : undefined);
    }
  };
}

/** Runs one task at a time in this page. */
export function inOrder() {
  let last = Promise.resolve();
  return task => {
    const result = last.then(task);
    last = result.catch(() => {});
    return result;
  };
}

/** Entries of one account in memory, for tests and for a browser without IndexedDB. */
export function memoryKeep() {
  const entries = new Map();
  return {
    all: async () => structuredClone([...entries.values()]),
    get: async id => structuredClone(entries.get(id)),
    async change(id, update) {
      const next = update(structuredClone(entries.get(id)));
      if (next) entries.set(id, structuredClone(next));
      else entries.delete(id);
      return structuredClone(next);
    }
  };
}

/** Entries of one account in IndexedDB. Each change is one transaction, so that two open tabs do not undo each other's. */
export function indexedDBKeep(account, {name = 'native-records', indexedDB = globalThis.indexedDB} = {}) {
  let opening;
  const open = () => opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('entries');
    request.onsuccess = () => {
      // Another tab may want a newer version, or the browser may drop the connection.
      request.result.onversionchange = () => { request.result.close(); opening = undefined; };
      request.result.onclose = () => { opening = undefined; };
      resolve(request.result);
    };
    request.onerror = () => { opening = undefined; reject(request.error); };
  });
  async function transaction(mode, work) {
    const database = await open();
    return new Promise((resolve, reject) => {
      const running = database.transaction('entries', mode);
      let result, failure;
      running.oncomplete = () => resolve(result);
      running.onabort = () => reject(failure || running.error);
      work(running.objectStore('entries'), value => { result = value; }, error => { failure = error; running.abort(); });
    });
  }
  return {
    all: () => transaction('readonly', (entries, done) => {
      const range = globalThis.IDBKeyRange.bound([account], [account, []]);
      entries.getAll(range).onsuccess = event => done(event.target.result);
    }),
    get: id => transaction('readonly', (entries, done) => {
      entries.get([account, id]).onsuccess = event => done(event.target.result);
    }),
    change: (id, update) => transaction('readwrite', (entries, done, fail) => {
      entries.get([account, id]).onsuccess = event => {
        try {
          const next = update(event.target.result);
          if (next) entries.put(next, [account, id]);
          else entries.delete([account, id]);
          done(next || undefined);
        } catch (error) { fail(error); }
      };
    })
  };
}
