// SPDX-License-Identifier: MIT
import {Parser} from 'n3';
/** RDF resources are retained losslessly inside the owning remoteStorage scope. */
export function createResourceStore(client, scope) {
  client.declareType('rdf-resource', {
    type:'object', required:['url','resource'],
    properties:{url:{type:'string'},resource:{type:'object',required:['kind','etag'],
      properties:{kind:{enum:['container','rdf','file']},etag:{type:'string'}}}}
  });
  const legacyPath = url => '_rs/resources/' + encodeURIComponent(url);
  const compactPath = async url => {
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));
    return '_rs/resources/url-' + [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  };
  // Keep existing paths; use bounded names for new records. The complete URL
  // remains inside the same atomic record, with no separately updated index.
  const locate = async url => {
    const compact = await compactPath(url);
    const current = await client.getObject(compact);
    const legacy = legacyPath(url);
    const listing = await client.getListing('_rs/resources/') || {};
    const old = Object.prototype.hasOwnProperty.call(listing,legacy.slice('_rs/resources/'.length)) ? await client.getObject(legacy) : undefined;
    for(const record of [current,old])if(record && record.url!==url)throw Error('Resource identity does not match its storage key');
    if(current && old && JSON.stringify(current)!==JSON.stringify(old))throw Error('Conflicting resource copies need attention');
    return {path:old?legacy:compact,record:old||current,duplicate:current&&old?compact:undefined};
  };
  // What other devices changed, by record path. rs.js announces a version just
  // before its cache holds it, so for a moment a read still gives the old one.
  const announced = new Map();
  let writing = 0;
  const etagOf = value => value?.resource?.etag ?? null;
  client.on?.('change',({origin,relativePath,oldValue,newValue}={})=>{
    if(origin!=='remote'&&origin!=='conflict'||!relativePath?.startsWith('_rs/resources/'))return;
    const before = etagOf(oldValue), last = announced.get(relativePath);
    announced.set(relativePath,{
      etag:etagOf(newValue),
      replaced:[...(last?.etag===before?last.replaced:[]),before],
      // Only a write needs the version itself, to put it back.
      deleted:newValue===undefined,record:writing?newValue:undefined
    });
  });
  const locateLatest = async url => {
    for(let attempt=0;;attempt++) {
      const found = await locate(url);
      const news = announced.get(found.path);
      if(!news)return found;
      if(etagOf(found.record)===news.etag||!news.replaced.includes(etagOf(found.record))||attempt===100) {
        // Only forget the announcement that this read was compared with.
        if(announced.get(found.path)===news)announced.delete(found.path);
        else continue;
        return found;
      }
      await new Promise(resolve=>setTimeout(resolve,10));
    }
  };
  /** Whether a write would replace another version than the caller has seen. */
  const isUnseen = (record,seen) => seen!==undefined && etagOf(record)!==seen;
  /** Runs `write` with the record at the URL, unless that is not the `seen` version.
   * If another device's version slipped in just before the write, it is put back. */
  const writeOver = async (url,seen,write) => {
    writing++;
    try { return await writeUnlessUnseen(url,seen,write); } finally { writing--; }
  };
  const writeUnlessUnseen = async (url,seen,write) => {
    const existing = await locateLatest(url), {path} = existing;
    if(isUnseen(existing.record,seen))return false;
    await write(existing);
    const news = announced.get(path);
    announced.delete(path);
    // News about versions older than the seen one is only late (conflicts are).
    if(seen===undefined||!news?.replaced.includes(seen))return true;
    if(news.deleted)await client.remove(path);
    else await client.storeObject('rdf-resource',path,news.record);
    return false;
  };
  let queue = Promise.resolve();
  return {
    /** Read a record without its folder listing. maxAge is BaseClient's: false
     * reads only what this device has, 0 asks the server and rejects if it can't. */
    async peek(url,maxAge) {
      for(const path of [await compactPath(url),legacyPath(url)]) {
        const record=await client.getObject(path,maxAge);
        if(!record)continue;
        if(record.url!==url)throw Error('Resource identity does not match its storage key');
        return record.resource;
      }
    },
    async get(url) {
      const {record} = await locateLatest(url);
      if (!record) return undefined;
      const resource = {...record.resource};
      if(!['container','rdf','file'].includes(resource.kind)||typeof resource.etag!=='string')throw Error('Invalid module resource record');
      if(resource.kind==='rdf'||resource.kind==='container'&&resource.triples!==undefined) {
        if(!Array.isArray(resource.triples)||resource.triples.some(line=>typeof line!=='string'))throw Error('Invalid stored RDF statements');
        // Validate before serving HTTP200. Some upstream readers treat a later
        // parser exception as an absent index and would create a replacement.
        new Parser({baseIRI:url}).parse(resource.triples.join('\n'));
      }
      if (resource.kind === 'file') resource.bytes = Uint8Array.from(atob(resource.base64), c=>c.charCodeAt(0));
      delete resource.base64;
      return resource;
    },
    /** `seen` is the etag of the version that this one is based on, or null when
     * there was none. If the record is another version by now, it is kept and the
     * answer is false. Without `seen`, any version is replaced. */
    async set(url, value, seen) {
      const resource = {...value};
      if (resource.kind === 'file') {
        // Chunked conversion avoids exceeding the argument stack for recipe images.
        let text = '';
        for (let i=0;i<resource.bytes.length;i+=8192) text+=String.fromCharCode(...resource.bytes.slice(i,i+8192));
        resource.base64=btoa(text); delete resource.bytes;
      }
      return writeOver(url,seen,async existing=>{
        if(existing.duplicate)throw Error('Duplicate resource copies must be reconciled before editing');
        await client.storeObject('rdf-resource',existing.path,{...existing.record,url,resource});
      });
    },
    /** `seen` and the answer are those of `set`. */
    async delete(url, seen) {
      return writeOver(url,seen,async existing=>{
        await client.remove(existing.path);
        if(existing.duplicate)await client.remove(existing.duplicate);
      });
    },
    async urls() {
      const urls=[];
      for(const name of Object.keys(await client.getListing('_rs/resources/') || {}).filter(name=>!name.endsWith('/'))) {
        if(/^url-[0-9a-f]{64}$/.test(name)) {
          const record=await client.getObject('_rs/resources/'+name);
          if(!record || typeof record.url!=='string' || (await compactPath(record.url))!=='_rs/resources/'+name)throw Error('Invalid compact resource identity');
          urls.push(record.url);
        } else urls.push(decodeURIComponent(name));
      }
      return [...new Set(urls)];
    },
    async clear() {
      for (const url of await this.urls()) await this.delete(url);
    },
    exclusive(work) {
      const run=queue.then(()=>globalThis.navigator?.locks
        ? navigator.locks.request('rs-data-module:'+scope,work) : work());
      queue=run.catch(()=>undefined);
      return run;
    }
  };
}
