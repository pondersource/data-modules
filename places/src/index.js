// SPDX-License-Identifier: MIT
/**
 * The remoteStorage.js module for places and routes. It saves one JSON document for
 * each, which works on every storage: `places/places/<id>.json` and `places/routes/<id>.json`.
 */
import * as N3 from 'n3';
import {checkPlace, checkRoute, distance, routeLength} from './records.js';
import {fromGPX, toGPX} from './gpx.js';
import {createNativePlaces, createNativeRoutes} from './native.js';

export {checkPlace, checkRoute, distance, routeLength} from './records.js';
export {fromGPX, toGPX} from './gpx.js';
export {createNativePlaces, createNativeRoutes, placeRdfCodec, routeRdfCodec} from './native.js';

const text = {type: 'string'}, number = {type: 'number'};
const position = {
  latitude: {type: 'number', minimum: -90, maximum: 90},
  longitude: {type: 'number', minimum: -180, maximum: 180},
  elevation: number
};
const described = {name: {type: 'string', minLength: 1}, description: text, createdAt: text, updatedAt: text};
export const placeSchema = {
  type: 'object', required: ['name', 'latitude', 'longitude'],
  properties: {...described, ...position, address: text, tags: {type: 'array', items: text}}
};
export const routeSchema = {
  type: 'object', required: ['name', 'points'],
  properties: {...described, points: {type: 'array', minItems: 2,
    items: {type: 'object', required: ['latitude', 'longitude'], properties: {...position, time: text}}}}
};

/** An emptied field is left out. */
const filled = record => Object.fromEntries(Object.entries(record)
  .filter(([, value]) => value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)));

function collection(client, {type, folder, check}) {
  const fileOf = id => folder + encodeURIComponent(id) + '.json';
  const open = ({'@context': schema, ...record}) => check(record);
  const save = (id, record) => client.storeObject(type, fileOf(id), check(filled(record)));
  const api = {
    /** From this device. Syncing brings the rest, and then `onChange` is called. */
    async getAll() {
      const result = {};
      for (const [file, value] of Object.entries(await client.getAll(folder, false) || {})) {
        if (!file.endsWith('.json') || !value || typeof value !== 'object') continue;
        // One broken record must not hide the others.
        try { result[decodeURIComponent(file.slice(0, -5))] = open(value); } catch (error) { console.warn('Skipped ' + folder + file + ': ' + error.message); }
      }
      return result;
    },
    async get(id) {
      const value = await client.getObject(fileOf(id), false);
      return value ? open(value) : undefined;
    },
    async create(record, id = crypto.randomUUID()) {
      const now = new Date().toISOString();
      await save(id, {...record, createdAt: record.createdAt || now, updatedAt: now});
      return id;
    },
    /** A field that is undefined in `changes` is removed. */
    async update(id, changes) {
      const before = await api.get(id);
      if (!before) throw Error('It was deleted in the meantime');
      await save(id, {...before, ...changes, updatedAt: new Date().toISOString()});
      return api.get(id);
    },
    delete: id => client.remove(fileOf(id))
  };
  return api;
}

export const Places = {name: 'places', builder(client) {
  client.declareType('place', placeSchema);
  client.declareType('route', routeSchema);
  const permission = mode => client.storage?.access ? client.storage.access.checkPermission('places', mode) : true;
  const openPlaces = createNativePlaces(N3), openRoutes = createNativeRoutes(N3);
  return {exports: {
    places: collection(client, {type: 'place', folder: 'places/', check: checkPlace}),
    routes: collection(client, {type: 'route', folder: 'routes/', check: checkRoute}),
    // In the own format of a storage, so that other apps there can use them too.
    nativePlaces: connection => openPlaces(connection, {permission}),
    nativeRoutes: connection => openRoutes(connection, {permission}),
    fromGPX, toGPX, distance, routeLength,
    onChange(callback) {
      client.on('change', callback);
      return () => client.removeEventListener('change', callback);
    }
  }};
}};
