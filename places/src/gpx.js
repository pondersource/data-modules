// SPDX-License-Identifier: MIT
/**
 * Reads and writes GPX 1.1, the file format of GPS devices and most route apps.
 * It reads GPX 1.0 too, which has the same elements for what is used here.
 */
import {checkPlace, checkRoute, distance} from './records.js';

/** A recording that goes on within this many meters is one route. A longer gap is not a line that was travelled. */
const GAP = 500;

const children = (node, name) => [...node.childNodes].filter(child => child.nodeType === 1 && child.localName === name);
const textOf = (node, name) => children(node, name)[0]?.textContent.trim() || undefined;
const given = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
/** An empty attribute is no position, but Number('') is 0. */
const number = text => text?.trim() ? Number(text) : undefined;

function position(node) {
  const elevation = number(textOf(node, 'ele'));
  return given({latitude: number(node.getAttribute('lat')), longitude: number(node.getAttribute('lon')),
    elevation: Number.isFinite(elevation) ? elevation : undefined});
}

function pointOf(node) {
  const time = textOf(node, 'time');
  return given({...position(node), time: time && !Number.isNaN(Date.parse(time)) ? new Date(time).toISOString() : undefined});
}

function join(segments) {
  const parts = [];
  for (const segment of segments.filter(points => points.length)) {
    const last = parts.at(-1);
    if (last && distance(last.at(-1), segment[0]) <= GAP) last.push(...segment);
    else parts.push([...segment]);
  }
  return parts;
}

/**
 * {places, routes, skipped}. A track with a gap becomes several routes, with a
 * number after the name. `skipped` counts what has no usable position. A
 * browser has a DOMParser; elsewhere, pass one. `name` is for routes without a name.
 */
export function fromGPX(text, {name = 'Route', DOMParser = globalThis.DOMParser} = {}) {
  let root;
  try { root = new DOMParser().parseFromString(text, 'text/xml').documentElement; } catch { /* Some parsers throw. */ }
  if (root?.localName !== 'gpx') throw Error('This is not a GPX file');
  const places = [], routes = [];
  let skipped = 0;
  const keep = (list, check, record) => { try { list.push(check(record)); } catch { skipped++; } };
  for (const node of children(root, 'wpt')) {
    const time = pointOf(node).time;
    keep(places, checkPlace, given({name: textOf(node, 'name') || 'Waypoint', description: textOf(node, 'desc') || textOf(node, 'cmt'),
      ...position(node), createdAt: time}));
  }
  const add = (node, segments) => {
    const title = textOf(node, 'name') || name, parts = join(segments);
    if (!parts.length) skipped++;
    parts.forEach((points, index) => keep(routes, checkRoute, given({name: parts.length > 1 ? title + ' (' + (index + 1) + ')' : title,
      description: textOf(node, 'desc') || textOf(node, 'cmt'), points, createdAt: points[0].time})));
  };
  for (const node of children(root, 'rte')) add(node, [children(node, 'rtept').map(pointOf)]);
  for (const node of children(root, 'trk')) add(node, children(node, 'trkseg').map(segment => children(segment, 'trkpt').map(pointOf)));
  return {places, routes, skipped};
}

const escape = text => String(text).replace(/[&<>"]/g, sign => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[sign])
  // XML has no place for these signs at all.
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
const element = (name, value) => value === undefined || value === '' ? '' : `<${name}>${escape(value)}</${name}>`;
const point = (name, {latitude, longitude, elevation, time}, more = '') =>
  `<${name} lat="${latitude}" lon="${longitude}">${element('ele', elevation)}${element('time', time)}${more}</${name}>`;

/** One file with all of these. An address and tags go into the comment, because GPX has no place for them. */
export function toGPX({places = [], routes = []}) {
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Ponder Source" xmlns="http://www.topografix.com/GPX/1/1">',
    ...places.map(place => point('wpt', {...checkPlace(place), time: place.createdAt},
      element('name', place.name) + element('cmt', [place.address, place.tags?.join(', ')].filter(Boolean).join('\n')) + element('desc', place.description))),
    ...routes.map(route => `<trk>${element('name', checkRoute(route).name)}${element('desc', route.description)}<trkseg>\n` +
      route.points.map(one => point('trkpt', one)).join('\n') + '\n</trkseg></trk>'),
    '</gpx>\n'].join('\n');
}
