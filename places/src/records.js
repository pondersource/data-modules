// SPDX-License-Identifier: MIT
/**
 * The records of this module.
 *
 * A place: `name`, `latitude` and `longitude` in degrees (WGS 84), and optionally
 * `description`, `address`, `tags`, `elevation` in meters, `createdAt` and `updatedAt`.
 *
 * A route: `name` and `points`, in the order in which they are travelled, and optionally
 * `description`, `createdAt` and `updatedAt`. A point has `latitude` and `longitude`,
 * and optionally `elevation` and `time`.
 */
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/;

function checkPosition({latitude, longitude, elevation}, what) {
  if (!isNumber(latitude) || Math.abs(latitude) > 90) throw Error(what + ' needs a latitude from -90 to 90');
  if (!isNumber(longitude) || Math.abs(longitude) > 180) throw Error(what + ' needs a longitude from -180 to 180');
  if (elevation !== undefined && !isNumber(elevation)) throw Error('An elevation is a number of meters');
}

function checkName({name, description}, what) {
  if (typeof name !== 'string' || !name.trim()) throw Error(what + ' needs a name');
  if (description !== undefined && typeof description !== 'string') throw Error('A description is a text');
}

export function checkPlace(place) {
  checkName(place, 'A place');
  checkPosition(place, 'A place');
  const {tags = [], address} = place;
  if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string' || !tag.trim())) throw Error('Tags must be a list of texts');
  if (address !== undefined && typeof address !== 'string') throw Error('An address is a text');
  return place;
}

export function checkRoute(route) {
  checkName(route, 'A route');
  if (!Array.isArray(route.points) || route.points.length < 2) throw Error('A route needs at least two points');
  for (const point of route.points) {
    checkPosition(point, 'A point');
    if (point.time !== undefined && !TIME.test(point.time)) throw Error('"' + point.time + '" is not a time');
  }
  return route;
}

const radians = degrees => degrees * Math.PI / 180;

/** Meters between two positions, over the surface of a sphere. */
export function distance(from, to) {
  const half = (name) => Math.sin(radians(to[name] - from[name]) / 2) ** 2;
  const share = half('latitude') + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * half('longitude');
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(share)));
}

/** The length of a route in meters. */
export const routeLength = ({points}) => points.slice(1).reduce((sum, point, index) => sum + distance(points[index], point), 0);
