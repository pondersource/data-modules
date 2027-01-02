// SPDX-License-Identifier: MIT
/**
 * Places in the own format of Solid, LWS and NextGraph, and routes in that of Solid and LWS.
 *
 * A place is a schema.org Place with its latitude and longitude. A route follows the
 * specification of VIADE (http://arquisoft.github.io/viadeSpec/), which the student
 * apps of the University of Oviedo share: a viade:Route with an ordered list of points.
 * Its points have no time, so that uses the GPX vocabulary which the specification refers to.
 */
import {openNative} from '../../native/src/index.js';
import {decimal, fieldsCodec} from '../../native/src/fields.js';
import {checkPlace, checkRoute} from './records.js';

const SCHEMA = 'https://schema.org/', HTTP_SCHEMA = 'http://schema.org/';
const VIADE = 'http://arquisoft.github.io/viadeSpec/';
const WGS84 = 'http://www.w3.org/2003/01/geo/wgs84_pos#';
const DCTERMS = 'http://purl.org/dc/terms/';
const GPX = 'https://www.w3.org/ns/pim/gpx#';
const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const XSD = 'http://www.w3.org/2001/XMLSchema#';

/** Apps use both addresses of schema.org. The first one is for new data. */
const names = (first, second) => (...terms) => terms.flatMap(term => [first + term, second + term]);
const ofPlace = names(SCHEMA, HTTP_SCHEMA), ofRoute = names(HTTP_SCHEMA, SCHEMA);
const dates = {
  createdAt: {predicates: [DCTERMS + 'created', ...ofPlace('dateCreated')], as: 'date'},
  updatedAt: {predicates: [DCTERMS + 'modified', ...ofPlace('dateModified')], as: 'date'}
};
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const given = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
const POSITION = ['latitude', 'longitude', 'elevation'];

/** Sets both dates, as the other modules do. */
function dated(record, text) {
  const now = new Date().toISOString();
  return {...record, createdAt: record.createdAt || (text === undefined ? now : undefined), updatedAt: now};
}

export function placeRdfCodec(N3) {
  const codec = fieldsCodec({
    types: ofPlace('Place'),
    fields: {
      name: {predicates: ofPlace('name')},
      description: {predicates: ofPlace('description')},
      latitude: {predicates: [...ofPlace('latitude'), WGS84 + 'lat'], as: 'decimal'},
      longitude: {predicates: [...ofPlace('longitude'), WGS84 + 'long'], as: 'decimal'},
      elevation: {predicates: [...ofPlace('elevation'), WGS84 + 'alt'], as: 'decimal'},
      address: {predicates: ofPlace('address')},
      tags: {predicates: ofPlace('keywords'), many: true},
      ...dates
    },
    shared: true
  }, N3);

  /** Many sites and apps put the position in a resource of its own. */
  function linked(id, text, baseIRI) {
    const quads = new N3.Parser({baseIRI, blankNodePrefix: ''}).parse(text), links = [...ofPlace('geo'), WGS84 + 'location'];
    for (const {object} of quads.filter(quad => quad.subject.value === id && links.includes(quad.predicate.value))) {
      const found = Object.fromEntries(POSITION.map(name => [name, quads.find(quad => quad.subject.equals(object) &&
        codec.fields[name].predicates.includes(quad.predicate.value))?.object.value])
        .filter(([, value]) => value !== undefined).map(([name, value]) => [name, Number(value)]));
      if (found.latitude !== undefined && found.longitude !== undefined) return found;
    }
    return undefined;
  }

  return {
    ...codec,
    read: (text, options) => codec.read(text, options).flatMap(({id, record, error}) => {
      if (error) return [{id, error}];
      const place = record.latitude === undefined ? {...record, ...linked(id, text, options.baseIRI)} : record;
      // Most places of other apps, such as the venue of an event, are only a name.
      if (place.latitude === undefined) return [];
      try { return [{id, record: checkPlace({...place, name: place.name || place.address || 'Unnamed place'})}]; } catch (failure) { return [{id, error: failure}]; }
    }),
    write(place, options) {
      let {...record} = checkPlace(place);
      if (options.text !== undefined) {
        const position = linked(options.id, options.text, options.id.split('#')[0]);
        const own = codec.read(options.text, {baseIRI: options.id.split('#')[0]}).find(({id}) => id === options.id)?.record;
        if (position && own?.latitude === undefined) {
          if (POSITION.some(name => position[name] !== record[name])) throw Error('Another app keeps the position of this place. Change it there.');
          for (const name of POSITION) delete record[name];
        }
      }
      return codec.write(dated(record, options.text), options);
    }
  };
}

export function routeRdfCodec(N3) {
  const codec = fieldsCodec({
    types: [VIADE + 'Route'],
    fields: {name: {predicates: ofRoute('name')}, description: {predicates: ofRoute('description')}, ...dates},
    shared: true
  }, N3);
  const POINTS = VIADE + 'points';
  const fields = {latitude: ofRoute('latitude'), longitude: ofRoute('longitude'), elevation: ofRoute('elevation'), time: [GPX + 'time']};

  /**
   * The points of a route, and the statements that describe them. `plain` is false when
   * these also say something that a point here has no place for, such as a name.
   */
  function pointsOf(id, quads) {
    const about = new Map();
    for (const quad of quads) {
      if (!about.has(quad.subject.value)) about.set(quad.subject.value, []);
      about.get(quad.subject.value).push(quad);
    }
    const of = node => about.get(node.value) || [];
    const link = of({value: id}).find(quad => quad.predicate.value === POINTS);
    const points = [], used = new Set(link ? [link] : []), seen = new Set();
    let plain = true;
    for (let node = link?.object; node && node.value !== RDF + 'nil';) {
      if (seen.has(node.value)) throw Error('The list of points goes round in a circle');
      seen.add(node.value);
      const first = of(node).find(quad => quad.predicate.value === RDF + 'first');
      const rest = of(node).find(quad => quad.predicate.value === RDF + 'rest');
      if (!first || !rest) throw Error('The list of points is not complete');
      if (node.termType !== 'BlankNode' || first.object.termType !== 'BlankNode' || of(node).length !== 2) plain = false;
      used.add(first).add(rest);
      const point = {};
      for (const quad of of(first.object)) {
        const name = Object.keys(fields).find(key => fields[key].includes(quad.predicate.value));
        if (!name || point[name] !== undefined) { plain = false; continue; }
        point[name] = name === 'time' ? quad.object.value : Number(quad.object.value);
        used.add(quad);
      }
      points.push(given({latitude: point.latitude, longitude: point.longitude, elevation: point.elevation, time: point.time}));
      node = rest.object;
    }
    return {points, used, plain};
  }

  /** Short Turtle: as separate triples a long route takes several times as much room. */
  function listOf(points) {
    // Turtle reads a bare number with a point as a decimal.
    const number = value => decimal(value) + (Number.isInteger(value) ? '.0' : '');
    return points.map(({latitude, longitude, elevation, time}) => '[ s:latitude ' + number(latitude) + '; s:longitude ' + number(longitude) +
      (elevation === undefined ? '' : '; s:elevation ' + number(elevation)) + (time === undefined ? '' : `; g:time "${time}"^^x:dateTime`) + ' ]').join('\n');
  }

  const parse = (text, baseIRI) => new N3.Parser({baseIRI, blankNodePrefix: ''}).parse(text);
  return {
    ...codec,
    read(text, options) {
      const quads = parse(text, options.baseIRI);
      return codec.read(text, options).map(({id, record, error}) => {
        if (error) return {id, error};
        try { return {id, record: checkRoute({...record, name: record.name || 'Unnamed route', points: pointsOf(id, quads).points})}; } catch (failure) { return {id, error: failure}; }
      });
    },
    write(route, options) {
      const {points, ...record} = checkRoute(route);
      const base = options.id.split('#')[0];
      const quads = parse(codec.write(dated(record, options.text), options), base);
      const before = pointsOf(options.id, quads);
      const print = list => new N3.Writer({format: 'N-Quads'}).quadsToString(list);
      const unchanged = same(before.points, points.map(({latitude, longitude, elevation, time}) => given({latitude, longitude, elevation, time})));
      if (!before.plain || quads.some(quad => quad.graph.termType !== 'DefaultGraph')) {
        if (!unchanged) throw Error('Another app keeps more about these points. Change them there.');
        return print(quads);
      }
      // A label from an earlier save could be one that a reader gives to an unnamed node.
      const labels = new Map(), {blankNode, quad: statement} = N3.DataFactory;
      const label = term => {
        if (term.termType !== 'BlankNode') return term;
        if (!labels.has(term.value)) labels.set(term.value, blankNode('kept' + labels.size));
        return labels.get(term.value);
      };
      const others = quads.filter(quad => !before.used.has(quad)).map(quad => statement(label(quad.subject), quad.predicate, label(quad.object)));
      return `@prefix s: <${HTTP_SCHEMA}>.\n@prefix x: <${XSD}>.\n@prefix g: <${GPX}>.\n${print(others)}<${options.id}> <${POINTS}> (\n${listOf(points)}\n).\n`;
    }
  };
}

/** `connection` and `permission` as in `native/README.md`. Atomic has no published type for these yet. */
export function createNativePlaces(N3) {
  const type = {rdf: placeRdfCodec(N3), folder: 'places/'};
  return (connection, {permission} = {}) => openNative(connection, type, {N3, permission});
}

export function createNativeRoutes(N3) {
  const type = {rdf: routeRdfCodec(N3), folder: 'routes/'};
  return (connection, {permission} = {}) => {
    // It saves each change as single triples, and a route can have tens of thousands of them in unnamed nodes.
    if (connection.backend === 'nextgraph') throw Error('Routes are not saved in the own format of NextGraph');
    return openNative(connection, type, {N3, permission});
  };
}
