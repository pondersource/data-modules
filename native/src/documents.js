// SPDX-License-Identifier: MIT
/**
 * RDF documents on Solid, LWS and NextGraph behind one small interface:
 *
 *   list(types)                      -> document addresses that may hold these classes
 *   read(address)                    -> {address, text, version, ownedPrefix?}
 *   create(write)                    -> address; write(address) returns the RDF text
 *   replace(document, text)          -> saves over a document that read() returned
 *   remove(document)                 -> deletes a document that read() returned
 *
 * `text` is N-Triples, N-Quads or Turtle. The caller owns sign-in and supplies
 * the backend's own fetch or session.
 */
export class NativeConflict extends Error {}

const RDF_TYPES = ['text/turtle', 'application/n-triples', 'application/n-quads'];
const ACCEPT = 'text/turtle, application/n-triples;q=0.9, application/n-quads;q=0.8';
const JSON_DOCUMENT = /\.(?:json|jsonld)$/i;

const SOLID = 'http://www.w3.org/ns/solid/terms#';
const LDP = 'http://www.w3.org/ns/ldp#';
const PREFERENCES = 'http://www.w3.org/ns/pim/space#preferencesFile';

function storageRoot(value, label) {
  const url = new URL(value);
  const loopback = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !loopback || url.username || url.password || url.search || url.hash) {
    throw Error('Choose an HTTPS ' + label + ' (or loopback HTTP)');
  }
  return url;
}

/** A document only holds named graphs if it uses the fourth N-Quads term. */
function writtenType(text, Parser) {
  let named = false;
  // Text that is not N-Quads is Turtle that a codec wrote in a shorter way.
  try { named = new Parser({format: 'N-Quads'}).parse(text).some(quad => quad.graph.termType !== 'DefaultGraph'); } catch {}
  // N-Triples is valid Turtle, which every Solid server accepts. N-Quads is not.
  return named ? 'application/n-quads' : 'text/turtle';
}

/** The reads and conditional writes that Solid and LWS have in common. */
function httpDocuments({fetch, Parser, owned}) {
  const request = async (address, init) => {
    // A browser may keep an old copy, and saving on top of that fails again and again.
    const response = await fetch(address, init.method ? init : {...init, cache: 'no-cache'});
    if (response.status === 412) throw new NativeConflict('This document changed elsewhere. Reload it before saving.');
    return response;
  };
  const condition = document => {
    if (!document.version || document.version.startsWith('W/')) {
      throw Error('The storage gave no usable version for this document, so it can not be changed safely');
    }
    return {'If-Match': document.version};
  };
  return {
    request,
    async read(address) {
      const url = owned(address);
      const response = await request(url, {headers: {Accept: ACCEPT}});
      if (!response.ok) throw Object.assign(Error('Could not read the document: ' + response.status), {status: response.status});
      return {address: url, text: await response.text(), version: response.headers.get('ETag')};
    },
    async replace(document, text) {
      if (JSON_DOCUMENT.test(new URL(document.address).pathname)) {
        throw Error('Another app keeps this document as JSON. Saving it as RDF could break that app.');
      }
      const response = await request(owned(document.address), {method: 'PUT', body: text,
        headers: {'Content-Type': writtenType(text, Parser), ...condition(document)}});
      if (!response.ok) throw Error('Could not save the document: ' + response.status);
    },
    async remove(document) {
      const response = await request(owned(document.address), {method: 'DELETE', headers: condition(document)});
      if (!response.ok) throw Error('Could not delete the document: ' + response.status);
    }
  };
}

/**
 * Documents in a Solid Pod. Existing data is found through the type indexes of
 * the signed-in person. New documents go to the container that is registered in
 * the private type index, or else to `container`, which is then registered
 * there so that other Solid apps can find them.
 */
export function solidDocuments({fetch, root, webId, container}, {Parser}) {
  const pod = storageRoot(root, 'Solid Pod');
  if (!pod.pathname.endsWith('/')) throw Error('A Solid Pod address must end with a slash');
  const owned = value => {
    const url = new URL(value, pod);
    url.hash = '';
    if (!url.href.startsWith(pod.href) || url.username || url.password || url.search || /%(?:2f|5c)/i.test(url.pathname)) {
      throw Error('This document is outside the selected Pod');
    }
    return url.href;
  };
  const folder = owned(container);
  if (!folder.endsWith('/')) throw Error('Choose a container for new documents');
  const http = httpDocuments({fetch, Parser, owned});

  async function graph(address) {
    const response = await http.request(address, {headers: {Accept: 'text/turtle'}});
    if ([401, 403, 404].includes(response.status)) return undefined;
    if (!response.ok) throw Error('Could not read ' + address + ': ' + response.status);
    const quads = new Parser({baseIRI: address}).parse(await response.text());
    const objects = (subject, predicate) => quads
      .filter(quad => (!subject || quad.subject.value === subject) && quad.predicate.value === predicate)
      .map(quad => quad.object.value);
    return {address, quads, objects, version: response.headers.get('ETag')};
  }

  async function typeIndexes() {
    if (!webId) return [];
    const profile = await graph(webId.split('#')[0]);
    if (!profile) return [];
    const preferencesFile = profile.objects(webId, PREFERENCES)[0];
    const preferences = preferencesFile?.startsWith(pod.href) ? await graph(preferencesFile) : undefined;
    const find = name => [profile, preferences].flatMap(source => source?.objects(webId, SOLID + name) || []);
    const addresses = [
      ...find('privateTypeIndex').map(address => ({address, isPrivate: true})),
      ...find('publicTypeIndex').map(address => ({address, isPrivate: false}))
    ].filter(({address}) => address.startsWith(pod.href));
    const indexes = await Promise.all(addresses.map(async item => ({...item, graph: await graph(item.address)})));
    return indexes.filter(index => index.graph);
  }

  function registrations(index, types) {
    const {quads} = index.graph;
    return [...new Set(quads.filter(quad => quad.predicate.value === SOLID + 'forClass' && types.includes(quad.object.value))
      .map(quad => quad.subject.value))]
      .map(subject => ({
        instances: index.graph.objects(subject, SOLID + 'instance'),
        containers: index.graph.objects(subject, SOLID + 'instanceContainer')
      }));
  }

  async function children(address) {
    const listing = await graph(address);
    return (listing?.objects(undefined, LDP + 'contains') || []).filter(child => !child.endsWith('/'));
  }

  async function register(type, predicate = 'instanceContainer', target = folder) {
    const index = (await typeIndexes()).find(item => item.isPrivate);
    if (!index) return;
    const {address, version} = index.graph;
    if (!version || version.startsWith('W/')) return;
    const text = await (await http.request(address, {headers: {Accept: 'text/turtle'}})).text();
    const added = `\n<#${crypto.randomUUID()}> a <${SOLID}TypeRegistration> ; ` +
      `<${SOLID}forClass> <${type}> ; <${SOLID}${predicate}> <${target}> .\n`;
    const response = await http.request(address, {method: 'PUT', body: text + added,
      headers: {'Content-Type': 'text/turtle', 'If-Match': version}});
    if (!response.ok) throw Error('Could not register the data in the type index: ' + response.status);
  }

  return {
    kind: 'solid', folder,
    read: http.read, replace: http.replace, remove: http.remove,
    /** Resources of a class that are registered by themselves, such as an address book. */
    async instances(type, {containers = false} = {}) {
      const found = (await typeIndexes()).flatMap(index => registrations(index, [type])
        .flatMap(item => [...item.instances, ...(containers ? item.containers : [])].map(id => ({id, isPrivate: index.isPrivate}))));
      return found.filter(({id}) => id.startsWith(pod.href));
    },
    registerInstance: (type, id) => register(type, id.endsWith('/') ? 'instanceContainer' : 'instance', id),
    /** Makes a document at this address, which must be free. */
    async add(address, text) {
      const response = await http.request(owned(address), {method: 'PUT', body: text,
        headers: {'Content-Type': writtenType(text, Parser), 'If-None-Match': '*'}});
      if (!response.ok) throw Error('Could not create the document: ' + response.status);
    },
    async list(types) {
      const found = (await typeIndexes()).flatMap(index => registrations(index, types));
      const containers = new Set([folder, ...found.flatMap(item => item.containers)]);
      const inside = await Promise.all([...containers].filter(item => item.startsWith(pod.href)).map(children));
      const all = [...found.flatMap(item => item.instances), ...inside.flat()].filter(item => item.startsWith(pod.href));
      return [...new Set(all.map(item => item.split('#')[0]))];
    },
    async create(write, type) {
      // Use the private container that the person's other apps already use for this class.
      const registered = (await typeIndexes()).filter(index => index.isPrivate)
        .flatMap(index => registrations(index, [type]).flatMap(item => item.containers))
        .find(item => item.startsWith(pod.href) && item.endsWith('/'));
      const address = owned(new URL(crypto.randomUUID() + '.ttl', registered || folder));
      const text = write(address);
      const response = await http.request(address, {method: 'PUT', body: text,
        headers: {'Content-Type': writtenType(text, Parser), 'If-None-Match': '*'}});
      if (!response.ok) throw Error('Could not create the document: ' + response.status);
      // The data is saved. Without a registration it is only harder to find.
      if (!registered) {
        await register(type).catch(error => console.warn('Saved, but not registered for other apps: ' + error.message));
      }
      return address;
    }
  };
}

/** Documents in a W3C Linked Web Storage container. The server picks the address. */
export function lwsDocuments({fetch, root}, {Parser}) {
  const container = storageRoot(root, 'LWS container').href;
  const owned = value => {
    const url = new URL(value, container);
    url.hash = '';
    if (url.origin !== new URL(container).origin || url.username || url.password) {
      throw Error('This document is outside the selected storage');
    }
    return url.href;
  };
  const http = httpDocuments({fetch, Parser, owned});

  function nextPage(response, address) {
    const next = /<([^>]+)>\s*;[^,]*\brel="?next"?/i.exec(response.headers.get('Link') || '');
    return next ? owned(new URL(next[1], address)) : undefined;
  }

  return {
    kind: 'lws',
    read: http.read, replace: http.replace, remove: http.remove,
    async list() {
      const found = [], visited = new Set();
      for (let address = container; address;) {
        if (visited.has(address)) throw Error('The storage returned a repeating list');
        visited.add(address);
        const response = await http.request(address, {headers: {Accept: 'application/lws+json'}});
        if (!response.ok) throw Error('Could not list the storage: ' + response.status);
        const page = await response.json();
        for (const item of page.items || []) {
          const format = String(item.format || item.mediaType || '').split(';')[0].trim().toLowerCase();
          if (RDF_TYPES.includes(format)) found.push(owned(new URL(item.id, address)));
        }
        address = nextPage(response, address);
      }
      return found;
    },
    async create(write) {
      // The address is unknown until the server answers, so refer to the document itself.
      const placeholder = 'urn:uuid:' + crypto.randomUUID();
      const text = write(placeholder).replaceAll('<' + placeholder, '<');
      const response = await http.request(container, {method: 'POST', body: text,
        headers: {'Content-Type': 'text/turtle', Slug: crypto.randomUUID() + '.ttl'}});
      const location = response.headers.get('Location');
      if (response.status !== 201 || !location) throw Error('Could not create the document: ' + response.status);
      return owned(new URL(location, container));
    }
  };
}

/**
 * Graph documents in a NextGraph private store: one document per record, stored
 * as ordinary triples. Only changed triples are written, so that edits made at
 * the same time on another device merge.
 */
export function nextgraphDocuments({ng, session}, {Parser, Writer}) {
  const store = 'did:ng:' + session.private_store_id;
  const document = value => {
    const address = String(value).split('#')[0];
    if (!/^did:ng:[A-Za-z0-9:_-]+$/.test(address)) throw Error('Invalid NextGraph document address');
    return address;
  };
  const lines = text => {
    const quads = new Parser({blankNodePrefix: ''}).parse(text);
    if (quads.some(quad => quad.graph.termType !== 'DefaultGraph')) throw Error('A NextGraph document holds one graph');
    // The lines become part of a SPARQL update, so an address may not end early.
    if (quads.some(quad => [quad.subject, quad.predicate, quad.object, quad.object.datatype]
      .some(term => term?.termType === 'NamedNode' && /[\s<>"{}|^`\\]/.test(term.value)))) throw Error('Invalid address in RDF');
    return new Map(quads.map(quad => [new Writer({format: 'N-Triples'}).quadsToString([quad]).trim(), quad]));
  };
  const block = (address, statements) => `{ GRAPH <${address}> { ${statements.join('\n')} } }`;
  async function change(address, before, after) {
    const old = lines(before), next = lines(after);
    const removed = [...old].filter(([line]) => !next.has(line));
    const added = [...next].filter(([line]) => !old.has(line)).map(([line]) => line);
    if (removed.some(([, quad]) => quad.subject.termType === 'BlankNode' || quad.object.termType === 'BlankNode')) {
      throw Error('An unnamed part of this document can not be changed');
    }
    const steps = [];
    if (removed.length) steps.push('DELETE DATA ' + block(address, removed.map(([line]) => line)));
    if (added.length) steps.push('INSERT DATA ' + block(address, added));
    if (steps.length) await ng.sparql_update(session.session_id, steps.join(' ;\n'), address);
  }
  return {
    kind: 'nextgraph',
    async list(types) {
      const values = types.map(type => '<' + new URL(type).href + '>').join(' ');
      const found = await ng.sparql_query(session.session_id,
        `SELECT DISTINCT ?g WHERE { GRAPH ?g { ?s a ?type } VALUES ?type { ${values} } }`, undefined, store);
      return found.results.bindings.map(row => document(row.g.value));
    },
    async read(value) {
      const address = document(value);
      const triples = await ng.sparql_query(session.session_id,
        `CONSTRUCT { ?s ?p ?o } WHERE { GRAPH <${address}> { ?s ?p ?o } }`, undefined, address);
      if (!triples.length) throw Object.assign(Error('This NextGraph document is empty or was deleted'), {gone: true});
      // The engine names blank nodes itself: did:ng:o:<document>:u:<node>.
      return {address, text: triples.map(triple => triple + ' .').join('\n'), ownedPrefix: address.split(':v:')[0] + ':u:'};
    },
    async create(write) {
      const address = document(await ng.doc_create(session.session_id, 'Graph', 'data:graph', 'store', undefined));
      await change(address, '', write(address));
      return address;
    },
    replace: (current, text) => change(current.address, current.text, text),
    // NextGraph has no call to delete a document, so an empty one stays behind.
    remove: current => change(current.address, current.text, '')
  };
}
