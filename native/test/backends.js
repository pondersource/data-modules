// SPDX-License-Identifier: MIT
/** Small in-memory stand-ins for the four backends. They check requests, they do not replace tests on real servers. */

/** The importing package supplies N3, as for the sources next to this directory. */
export function createBackends(N3) {
const SOLID = 'http://www.w3.org/ns/solid/terms#';
const POD = 'https://pod.example/';
const WEB_ID = POD + 'profile/card#me';

function solidServer(initial = {}) {
  let version = 0;
  const files = new Map(), requests = [];
  const put = (address, body) => files.set(address, {body, etag: '"' + ++version + '"'});
  put(POD + 'profile/card', `<#me> <${SOLID}privateTypeIndex> <${POD}settings/index.ttl> .`);
  put(POD + 'settings/index.ttl', `<> a <${SOLID}TypeIndex> .`);
  for (const [path, body] of Object.entries(initial)) put(POD + path, body);
  const fetch = async (input, init = {}) => {
    const address = String(input), method = init.method || 'GET', headers = new Headers(init.headers);
    requests.push({method, address, type: headers.get('Content-Type')});
    const file = files.get(address);
    if (method === 'GET' && address.endsWith('/')) {
      const inside = [...files.keys()].filter(item => item.startsWith(address) && item !== address);
      if (!inside.length) return new Response('', {status: 404});
      const children = new Set(inside.map(item => address + item.slice(address.length).replace(/\/.*/, '/')));
      return new Response([...children].map(item => `<> <http://www.w3.org/ns/ldp#contains> <${item}> .`).join('\n'));
    }
    if (method === 'GET') return file ? new Response(file.body, {headers: {ETag: file.etag}}) : new Response('', {status: 404});
    if (headers.get('If-None-Match') === '*' && file) return new Response('', {status: 412});
    if (headers.has('If-Match') && headers.get('If-Match') !== file?.etag) return new Response('', {status: 412});
    if (method === 'DELETE') { files.delete(address); return new Response(null, {status: 204}); }
    // As a real server does, refuse a document that is not in the declared format.
    new N3.Parser({baseIRI: address, format: headers.get('Content-Type')}).parse(init.body);
    put(address, init.body);
    return new Response(null, {status: file ? 204 : 201});
  };
  return {fetch, files, requests, put};
}

function lwsServer() {
  const container = 'https://lws.example/calendar/';
  const files = new Map(), requests = [];
  let version = 0;
  const fetch = async (input, init = {}) => {
    const address = String(input), method = init.method || 'GET', headers = new Headers(init.headers);
    requests.push({method, address});
    const file = files.get(address);
    if (address.startsWith(container) && new URL(address).pathname === new URL(container).pathname) {
      if (method === 'POST') {
        // The server, not the app, chooses the address.
        const created = container + 'r' + ++version;
        files.set(created, {body: init.body, format: headers.get('Content-Type'), etag: '"' + version + '"'});
        return new Response('', {status: 201, headers: {Location: new URL(created).pathname}});
      }
      const all = [...files], page = Number(new URL(address).searchParams.get('page') || 0);
      const items = all.slice(page, page + 1).map(([id, item]) => ({type: 'DataResource', id: new URL(id).pathname, mediaType: item.format}));
      const link = page + 1 < all.length ? {Link: `<${container}?page=${page + 1}>; rel="next"`} : {};
      return new Response(JSON.stringify({id: container, type: 'Container', items}),
        {headers: {'Content-Type': 'application/lws+json', ...link}});
    }
    if (!file) return new Response('', {status: 404});
    if (method === 'GET') return new Response(file.body, {headers: {ETag: file.etag}});
    if (headers.get('If-Match') !== file.etag) return new Response('', {status: 412});
    if (method === 'DELETE') files.delete(address);
    else files.set(address, {...file, body: init.body, etag: '"' + ++version + '"'});
    return new Response(null, {status: 204});
  };
  return {fetch, root: container, files, requests};
}

/** Understands only the statements that nextgraphDocuments writes. */
function nextgraphEngine() {
  const documents = new Map(), updates = [];
  let count = 0;
  const parse = text => new N3.Parser({format: 'N-Triples', blankNodePrefix: ''}).parse(text);
  const line = quad => new N3.Writer({format: 'N-Triples'}).quadsToString([quad]).trim();
  const ng = {
    async doc_create() {
      const address = `did:ng:o:doc${++count}:v:overlay`;
      documents.set(address, new Set());
      return address;
    },
    async sparql_update(session, sparql, address) {
      updates.push(sparql);
      const graph = documents.get(address);
      for (const [, action, target, body] of sparql.matchAll(/(INSERT|DELETE) DATA \{ GRAPH <([^>]+)> \{ ([\s\S]*?) \} \}(?= ;\n|$)/g)) {
        if (target !== address) throw Error('Wrong graph');
        for (const quad of parse(body)) graph[action === 'INSERT' ? 'add' : 'delete'](line(quad));
      }
    },
    async sparql_query(session, sparql, base, target) {
      if (sparql.startsWith('CONSTRUCT')) return [...documents.get(target)].map(item => item.replace(/ \.$/, ''));
      const types = [...sparql.matchAll(/<([^>]+)>/g)].map(match => match[1]);
      const found = [...documents].filter(([, graph]) => [...graph].some(item => types.some(type => item.includes('#type> <' + type + '>'))));
      return {results: {bindings: found.map(([value]) => ({g: {type: 'uri', value}}))}};
    }
  };
  return {ng, session: {session_id: 1, private_store_id: 'o:private'}, documents, updates};
}

/**
 * `inApp` behaves like the store that an app inside Atomic gets: `save()`
 * gives the resource, a query without pages stops at 500, a page has at most
 * 100, and a new resource without a parent goes under the app.
 */
function atomicStore({inApp = false, outcome = 'persisted'} = {}) {
  const rows = new Map();
  let count = 0;
  const resource = (subject, values) => { const self = {
    subject,
    get: property => values[property],
    async set(property, value) { values[property] = value; },
    remove(property) { delete values[property]; },
    async save() {
      if (outcome !== 'queued') rows.set(subject, {...values});
      return inApp ? self : outcome;
    },
    async destroy() { rows.delete(subject); }
  }; return self; };
  const store = {
    async getResource(subject) {
      if (!rows.has(subject)) throw Object.assign(Error('Not found'), {type: 'NotFound'});
      return resource(subject, {...rows.get(subject)});
    },
    async newResource({parent = inApp ? 'did:ad:app' : undefined, isA, propVals}) {
      return resource('did:ad:' + ++count, {
        'https://atomicdata.dev/properties/parent': parent, 'https://atomicdata.dev/properties/isA': isA, ...propVals
      });
    },
    async query({property, value, page, pageSize}) {
      const found = [...rows].filter(([, row]) => [row[property]].flat().includes(value)).map(([subject]) => subject);
      if (!inApp) return found;
      return page === undefined ? found.slice(0, 500) : found.slice(page * pageSize, (page + 1) * pageSize);
    }
  };
  return {store, rows};
}

return {solidServer, lwsServer, nextgraphEngine, atomicStore, POD, WEB_ID};
}
