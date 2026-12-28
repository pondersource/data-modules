// SPDX-License-Identifier: MIT
/**
 * Movies as schema.org data on Solid, LWS and NextGraph, as Media Kraken writes
 * them. Each time that a movie was watched is in the document of the movie.
 * Atomic has no published type for movies yet.
 */
import {openNative} from '../native/src/index.js';
import {fieldsCodec, soukai} from '../native/src/fields.js';

const SCHEMA = 'https://schema.org/', DCTERMS = 'http://purl.org/dc/terms/';
const field = (name, options) => ({predicates: [SCHEMA + name], ...options});
const createdAt = {predicates: [DCTERMS + 'created', ...soukai.createdAt], as: 'date'};
const isMoment = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && !Number.isNaN(Date.parse(value));

function checkMovie(movie) {
  if (typeof movie.name !== 'string' || !movie.name.trim()) throw Error('A movie needs a name');
  if (movie.sameAs !== undefined && !(Array.isArray(movie.sameAs) && movie.sameAs.every(item => typeof item === 'string'))) {
    throw Error('The other pages about a movie must be a list of addresses');
  }
  if (movie.watched !== undefined && !Array.isArray(movie.watched)) throw Error('The times that a movie was watched must be a list');
  return movie;
}

/** Only for what is written: a wrong date of another app must not hide its movie. */
function checkDates(movie) {
  if (movie.published && !(/^\d{4}-\d\d-\d\d$/.test(movie.published) && !Number.isNaN(Date.parse(movie.published)))) {
    throw Error('The release date must be a day, such as 2001-12-18');
  }
  for (const item of movie.watched || []) {
    for (const name of ['startTime', 'endTime', 'createdAt']) {
      if (item[name] && !isMoment(item[name])) throw Error('The ' + name + ' must be a date with a time');
    }
  }
}

export function movieRdfCodec(N3) {
  const codec = fieldsCodec({
    types: [SCHEMA + 'Movie'],
    fields: {
      name: field('name'),
      description: field('description'),
      published: field('datePublished', {as: 'day'}),
      image: field('image', {as: 'link'}),
      sameAs: field('sameAs', {as: 'link', many: true}),
      watched: {items: {type: SCHEMA + 'WatchAction', of: SCHEMA + 'object', fields: {
        endTime: field('endTime', {as: 'date'}),
        startTime: field('startTime', {as: 'date'}),
        createdAt
      }}},
      createdAt,
      updatedAt: {predicates: [DCTERMS + 'modified', ...soukai.updatedAt], as: 'date'}
    },
    partOf: soukai.partOf,
    checkChange: soukai.checkChange,
    check: checkMovie
  }, N3);
  return {
    ...codec,
    read: (text, options) => codec.read(text, options).map(({id, record, error}) =>
      error ? {id, error} : {id, record: {...record, sameAs: record.sameAs || [], watched: record.watched || []}}),
    write(movie, options) {
      checkMovie(movie);
      checkDates(movie);
      const now = new Date().toISOString();
      return codec.write({...movie,
        // Media Kraken shows this date as the day on which the movie was watched.
        watched: movie.watched?.map(item => item.id ? item : {...item, createdAt: item.createdAt || item.endTime || item.startTime || now}),
        createdAt: movie.createdAt || (options.text === undefined ? now : undefined), updatedAt: now}, options);
    }
  };
}

/** See `native/README.md` for `connection`. */
export function createNativeMovies(N3) {
  const type = {rdf: movieRdfCodec(N3), folder: 'movies/'};
  return (connection, {permission} = {}) => openNative(connection, type, {N3, permission});
}
