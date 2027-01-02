# Places and routes

A data module for places (a pin on a map, with notes) and routes (a walk, ride or trip as a line on a map).
It works with remoteStorage.js on every storage, and directly on a Solid Pod or LWS storage.

```js
import {Places} from '@pondersource/places-module';

const remoteStorage = new RemoteStorage({modules: [Places]});
remoteStorage.access.claim('places', 'rw');
const {places, routes, fromGPX, toGPX} = remoteStorage.places;

const id = await places.create({name: 'Café', latitude: 52.09, longitude: 5.12, description: 'Good cake', tags: ['coffee']});
await places.update(id, {address: 'Oudegracht 1'});

const found = fromGPX(await file.text(), {name: 'Walk'});
for (const route of found.routes) await routes.create(route);
```

`places` and `routes` both have `getAll()`, `get(id)`, `create(record)`, `update(id, changes)` and `delete(id)`.
See [records.js](./src/records.js) for the fields. Positions are in degrees (WGS 84), elevations in meters.

## Data formats

| Storage | Places | Routes |
| --- | --- | --- |
| Any, through remoteStorage.js | `places/places/<id>.json` | `places/routes/<id>.json` |
| Solid, LWS: `nativePlaces`, `nativeRoutes` | `schema:Place` | `viade:Route` |
| NextGraph: `nativePlaces` | `schema:Place` | as JSON only |
| Atomic | as JSON only: no published type yet | as JSON only |

* A place has `schema:latitude` and `schema:longitude`. The module also reads a position in `schema:geo`
  and the WGS 84 vocabulary of W3C. A `schema:Place` without a position is left out.
* A route follows the [VIADE specification](https://github.com/Arquisoft/viadeSpec): `viade:points` is an RDF
  list of points with a latitude, longitude and elevation. The time of a point is `gpx:time`, which VIADE does
  not have. What another app keeps with a route, such as comments and photos, stays as it is.

## GPX

`fromGPX(text)` gives `{places, routes, skipped}`. Waypoints become places; tracks and planned routes become
routes. Parts of a track that lie less than 500 meters apart are joined. A longer gap starts a new route, so
that no line is drawn where nobody went. `toGPX({places, routes})` writes one file.
