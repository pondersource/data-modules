// SPDX-License-Identifier: MIT
export const PLACES = 'https://pondersource.com/ns/places/';
export const ATOMIC = 'https://atomicdata.dev/properties/';
export const LEGACY_PREFIX = 'marco-place/v1:';
const fields = { geohash:'geohash', osmId:'osmId', osmType:'osmType', osmTags:'osmTags', tags:'tags' };

function validate(place) {
  if (typeof place.title !== 'string' || !place.title.trim()) throw new TypeError('Place needs a title');
  if (!Number.isFinite(place.lat) || Math.abs(place.lat)>90 ||
      !Number.isFinite(place.lon) || Math.abs(place.lon)>180) throw new RangeError('Invalid coordinates');
  return place;
}

export function decodeLegacyPlace(row) {
  const raw = row[ATOMIC+'description'];
  if (typeof raw !== 'string' || !raw.startsWith(LEGACY_PREFIX)) return undefined;
  const data = JSON.parse(raw.slice(LEGACY_PREFIX.length));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('Invalid legacy place');
  return validate({...data,id:row['@id'],title:row[ATOMIC+'name'],description:data.description ?? data.notes ?? ''});
}

// List IDs must be mapped to actual resource URIs by the owning store.
// Never invent a URI or silently drop a list membership.
export function encodeAtomicPlace(place, {resolveList} = {}) {
  validate(place);
  const {id,title,description,lat,lon,listIds,list,...rest} = place;
  const refs = listIds ?? (list ? [list] : []);
  if (!Array.isArray(refs)) throw new TypeError('Expected list IDs');
  const lists = refs.map(ref=>{
    const uri = resolveList ? resolveList(ref) : ref;
    if (typeof uri !== 'string' || !/^https?:\/\/[^\s]+$/.test(uri)) throw new TypeError('List needs a resource URI');
    return uri;
  });
  const result = {
    ...(id ? {'@id':id}:{}),
    [ATOMIC+'isA']:[PLACES+'Place'],
    [ATOMIC+'name']:title,
    [PLACES+'latitude']:lat,
    [PLACES+'longitude']:lon,
    [PLACES+'lists']:lists
  };
  if (description !== undefined) result[ATOMIC+'description'] = description;
  for (const [field,property] of Object.entries(fields)) {
    if (rest[field] !== undefined) result[PLACES+property] = field==='osmId' ? String(rest[field]) : rest[field];
    delete rest[field];
  }
  delete rest._listIds;
  if (Object.keys(rest).length) result[PLACES+'sources'] = rest;
  return result;
}

export function decodeAtomicPlace(row, {resolveList} = {}) {
  if (!row[ATOMIC+'isA']?.includes(PLACES+'Place')) return undefined;
  const refs = row[PLACES+'lists'] ?? [];
  if (!Array.isArray(refs)) throw new TypeError('Invalid list references');
  const place = {
    ...row[PLACES+'sources'],
    id:row['@id'],title:row[ATOMIC+'name'],
    description:row[ATOMIC+'description'] ?? '',
    lat:row[PLACES+'latitude'],lon:row[PLACES+'longitude'],
    listIds:refs.map(ref=>resolveList ? resolveList(ref) : ref)
  };
  for (const [field,property] of Object.entries(fields)) if (row[PLACES+property] !== undefined) place[field]=row[PLACES+property];
  return validate(place);
}
