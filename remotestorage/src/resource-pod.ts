// SPDX-FileCopyrightText: 2026 Anton Wiklund and Solid Memo contributors
//
// SPDX-License-Identifier: MIT

import type { ResourceStore, StoredResource } from "./resource-types.ts";
import { TripleLines, triplesOf } from "./rdf-lines.js";
import { Parser, DataFactory, Writer } from 'n3';
import { expandedJsonLd } from './expanded-jsonld.js';

const LDP = "http://www.w3.org/ns/ldp#";
const PIM_STORAGE = "http://www.w3.org/ns/pim/space#Storage";
const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";

export interface LocalPodDeps {
  /** The pod's root container, ending in "/": it serves nothing outside it. */
  root: string;
  store: ResourceStore;
  /** A new, never used ETag (a quoted string). */
  newEtag: () => string;
}

/** How often a write is tried again on a version that arrived meanwhile. */
const ATTEMPTS = 5;

/** A request to the pod, as handle takes it. */
interface PodRequest {
  url: string;
  method: string;
  headers: Headers;
  body: BodyInit | null;
}

/**
 * A Solid pod kept on this device, as a fetch (docs/guest-mode.md): the
 * guest's pod, which the app's Solid adapters read and write as they do
 * any server's. It speaks the part of the Solid Protocol they use:
 *
 * - GET and HEAD of documents, files and containers (an `ldp:contains`
 *   listing), with ETags and 304 for `If-None-Match` naming the current one;
 * - PUT of Turtle or any other file, creating missing containers above it,
 *   and of a container (a URL ending in "/");
 * - PATCH with a SPARQL Update of `INSERT DATA` and `DELETE DATA` blocks,
 *   which also creates a missing document;
 * - DELETE of a document or an empty container;
 * - `If-Match` and `If-None-Match: *` on every write (412 when not met),
 *   and a container's ETag changes when what it contains does;
 * - the root is a `pim:Storage` (Link header). There is no access control:
 *   no `rel="acl"` link is given.
 *
 * Every request runs exclusively on the store, so a check and the write
 * it guards are never interleaved with another tab's.
 *
 * Another device's version can still arrive during a write. It is never
 * replaced unseen: a PATCH is applied to it, and a PUT, a DELETE, or a PATCH
 * of a document that is gone by then is answered with 412.
 */
export function createLocalPod({ root, store, newEtag }: LocalPodDeps): typeof globalThis.fetch {
  return async (input, init) => {
    const url = withoutFragment(String(input instanceof Request ? input.url : input));
    let method = (init?.method ?? "GET").toUpperCase();
    let headers = new Headers(init?.headers);
    let body = init?.body ?? null;
    if (!url.startsWith(root)) return answer(url, 404);
    if (input instanceof Request) {
      const request = new Request(input, init);
      method = request.method;
      headers = request.headers;
      const type = (headers.get('Content-Type') || '').toLowerCase();
      body = request.body === null ? null : method === 'PATCH' || type.startsWith('text/turtle')
        ? await request.text() : await request.arrayBuffer();
    }
    try {
      return await store.exclusive(() => handle({ url, method, headers, body }));
    } catch (cause) {
      // Match fetch's rejected-request contract. An integrity/storage failure
      // must not be mistaken for an absent document by an RDF reader.
      if (cause instanceof TypeError || (cause instanceof Error && cause.name === 'AbortError')) throw cause;
      const error = new TypeError('The module storage request failed');
      Object.defineProperty(error, 'cause', { value: cause });
      throw error;
    }
  };

  async function handle(request: PodRequest, attempt = 1): Promise<Response> {
    const { url, method, headers } = request;
    const current = await store.get(url);
    if (method === "GET" || method === "HEAD") return read(url, method, headers, current);
    if (method === "POST") {
      if (!url.endsWith("/") || current?.kind !== "container") return answer(url,409);
      const container = /<http:\/\/www\.w3\.org\/ns\/ldp#(?:Basic)?Container>/.test(headers.get("Link") || "");
      const slug = encodeURIComponent(headers.get("Slug") || crypto.randomUUID());
      const target = url + slug + (container ? "/" : "");
      const result = await handle({...request,url:target,method:"PUT"});
      return result.ok ? answer(target,201,null,{Location:target}) : result;
    }
    if (method !== "PUT" && method !== "PATCH" && method !== "DELETE") return answer(url, 405);
    const ifMatch = headers.get("If-Match");
    if (ifMatch !== null && ifMatch !== current?.etag) return answer(url, 412);
    if (headers.get("If-None-Match") === "*" && current !== undefined) return answer(url, 412);

    if (method === "DELETE") return remove(url, current);

    if (url.endsWith("/")) {
      if (method === "PATCH") {
        if (!current || current.kind !== "container" || typeof request.body !== "string") return answer(url, 409);
        const triples = await patched(url, current.triples ?? [], request.body);
        if (!triples) return answer(url, 400);
        if ((await store.set(url, {...current,triples,etag:newEtag()}, current.etag)) === false)
          return overtaken(request, current, attempt);
        return answer(url,205);
      }
      if (method !== "PUT" || current !== undefined) return answer(url, 409);
      const triples = typeof request.body === "string" ? await parsed(url,request.body) : [];
      if (!triples) return answer(url,400);
      const created = await create(url, { kind: "container", etag: newEtag(), triples:[...triples] });
      return answer(url, created ? 201 : 412);
    }

    const next = await written(request, current);
    if (next instanceof Response) return next;
    if (current === undefined) {
      if (!(await create(url, next))) return overtaken(request, current, attempt);
      return answer(url, 201);
    }
    if ((await store.set(url, next, current.etag)) === false) return overtaken(request, current, attempt);
    return answer(url, 205);
  }

  /** Another device's version arrived during the write, and is kept. */
  async function overtaken(
    request: PodRequest,
    current: StoredResource | undefined,
    attempt: number,
  ): Promise<Response> {
    const gone = current !== undefined && (await store.get(request.url)) === undefined;
    return request.method !== "PATCH" || gone || attempt === ATTEMPTS
      ? answer(request.url, 412)
      : handle(request, attempt + 1);
  }

  /** A GET or HEAD of the resource. */
  async function read(
    url: string,
    method: string,
    headers: Headers,
    current: StoredResource | undefined,
  ): Promise<Response> {
    if (current === undefined) return answer(url, 404);
    if (headers.get("If-None-Match") === current.etag)
      return answer(url, 304, null, { ETag: current.etag });
    let { body, contentType } = await representationOf(url, current);
    if(current.kind!=='file' && headers.get('Accept')?.includes('application/ld+json')) {
      body=JSON.stringify(expandedJsonLd(String(body),url));contentType='application/ld+json';
    }
    return answer(url, 200, method === "HEAD" ? null : body, {
      "Content-Type": contentType,
      ETag: current.etag,
      Link: linksOf(url, current),
      'Accept-Patch':'application/sparql-update, text/n3',
      'WAC-Allow':'user="read write append"',
      'MS-Author-Via':'SPARQL',
    });
  }

  /** A DELETE of a document or an empty container; never of the root. */
  async function remove(url: string, current: StoredResource | undefined): Promise<Response> {
    if (current === undefined) return answer(url, 404);
    if (url === root) return answer(url, 405);
    if (current.kind === "container" && (await childrenOf(url)).length > 0) return answer(url, 409);
    if ((await store.delete(url, current.etag)) === false) return answer(url, 412);
    await touch(parentOf(url)!);
    return answer(url, 205);
  }

  /** The document a PUT or PATCH leaves; the error answer when it leaves none. */
  async function written(
    request: PodRequest,
    current: StoredResource | undefined,
  ): Promise<StoredResource | Response> {
    const { url, method, headers } = request;
    const contentType = headers.get("Content-Type") ?? "";
    const mediaType = contentType.split(';')[0].trim().toLowerCase();
    const text = typeof request.body === "string" ? request.body : null;
    if (method === "PATCH") {
      if ((mediaType!=="application/sparql-update" && mediaType!=="text/n3") || text === null)
        return answer(url, 415);
      if (current !== undefined && current.kind !== "rdf") return answer(url, 409);
      const triples = mediaType==='text/n3'
        ? await n3Patched(url,current?.triples ?? [],text)
        : await patched(url, current?.triples ?? [], text);
      if (triples === null) return answer(url, 400);
      return { kind: "rdf", etag: newEtag(), triples };
    }
    if (mediaType==="text/turtle") {
      const triples = await parsed(url, text ?? "");
      if (triples === null) return answer(url, 400);
      return { kind: "rdf", etag: newEtag(), triples: [...triples] };
    }
    return { kind: "file", etag: newEtag(), contentType, bytes: await bytesOf(request.body) };
  }

  /** Store a new resource, and any container missing above it; their containers change. False when it is there by now. */
  async function create(url: string, resource: StoredResource): Promise<boolean> {
    const parent = url === root ? null : parentOf(url);
    if (parent !== null) {
      if ((await store.get(parent)) === undefined)
        await create(parent, { kind: "container", etag: newEtag() });
      else await touch(parent);
    }
    return (await store.set(url, resource, null)) !== false;
  }

  /** What a container (which is there: it contains something) contains changed: it gets a new ETag. */
  async function touch(container: string): Promise<void> {
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const current = await store.get(container);
      if (current === undefined) return;
      if ((await store.set(container, { ...current, etag: newEtag() }, current.etag)) !== false) return;
    }
  }

  async function childrenOf(container: string): Promise<string[]> {
    return (await store.urls()).filter((candidate) => parentOf(candidate) === container).sort();
  }

  async function representationOf(
    url: string,
    resource: StoredResource,
  ): Promise<{ body: BodyInit; contentType: string }> {
    if (resource.kind === "file")
      return { body: resource.bytes as Uint8Array<ArrayBuffer>, contentType: resource.contentType };
    if (resource.kind === "rdf")
      return { body: resource.triples.join("\n"), contentType: "text/turtle" };
    const lines = [
      ...(resource.triples ?? []),
      `<${url}> <${RDF_TYPE}> <${LDP}Container> .`,
      `<${url}> <${RDF_TYPE}> <${LDP}BasicContainer> .`,
      ...(await childrenOf(url)).flatMap((child) => [
        `<${url}> <${LDP}contains> <${child}> .`,
        ...(child.endsWith('/')?[`<${child}> <${RDF_TYPE}> <${LDP}Container> .`, `<${child}> <${RDF_TYPE}> <${LDP}BasicContainer> .`]:[])
      ]),
    ];
    return { body: lines.join("\n"), contentType: "text/turtle" };
  }

  function linksOf(url: string, resource: StoredResource): string {
    const types = [`${LDP}Resource`];
    if (resource.kind === "container") types.push(`${LDP}Container`, `${LDP}BasicContainer`);
    if (url === root) types.push(PIM_STORAGE);
    return types.map((type) => `<${type}>; rel="type"`).concat(resource.kind === "container" ? [`<${url}>; rel="describedBy"`] : []).join(", ");
  }
}

/** The triples of a Turtle document; null when it does not parse. */
async function parsed(url: string, turtle: string): Promise<TripleLines | null> {
  try {
    return await triplesOf(url, turtle);
  } catch {
    return null;
  }
}

/**
 * The document's triples with the update applied, block by block, each
 * line once (TripleLines); null when it is not one this pod applies.
 */
async function patched(
  url: string,
  triples: readonly string[],
  update: string,
): Promise<string[] | null> {
  const blocks = dataBlocks(update);
  if (blocks === null) return null;
  const result = new TripleLines(triples);
  for (const { operation, data } of blocks) {
    const changed = await parsed(url, data);
    if (changed === null) return null;
    for (const triple of changed) {
      if (operation === "INSERT") result.add(triple);
      else result.delete(triple);
    }
  }
  return [...result];
}

/** Ground InsertDeletePatch used by the Solid tasks writer. Conditions and
 * variable matching are deliberately rejected instead of silently ignored. */
async function n3Patched(url: string, triples: readonly string[], update: string): Promise<string[] | null> {
  try {
    const quads = new Parser({baseIRI:url,format:'N3'}).parse(update);
    const solid='http://www.w3.org/ns/solid/terms#';
    const root=quads.filter(q=>q.graph.termType==='DefaultGraph');
    const patches=root.filter(q=>q.predicate.value===RDF_TYPE && q.object.value===solid+'InsertDeletePatch');
    if(patches.length!==1 || root.some(q=>![RDF_TYPE,solid+'inserts',solid+'deletes'].includes(q.predicate.value)))return null;
    const result=new TripleLines(triples);
    for(const link of root.filter(q=>q.predicate.value===solid+'deletes'||q.predicate.value===solid+'inserts')) {
      const contents=quads.filter(q=>q.graph.equals(link.object));
      if(contents.some(q=>[q.subject,q.predicate,q.object].some(t=>t.termType==='Variable'||t.termType==='BlankNode')))return null;
      // Use the same RDF serializer as the resource store for term fidelity.
      const writer=new Writer({format:'N-Triples'});
      writer.addQuads(contents.map(q=>DataFactory.quad(q.subject,q.predicate,q.object)));
      const text=await new Promise<string>((resolve,reject)=>writer.end((error,text)=>error?reject(error):resolve(text)));
      for(const line of text.split('\n').filter(Boolean)) {
        if(link.predicate.value===solid+'deletes')result.delete(line);else result.add(line);
      }
    }
    return [...result];
  } catch {return null;}
}

/**
 * The `INSERT DATA { … }` and `DELETE DATA { … }` blocks of a SPARQL
 * Update, in order, each with its triples as written; null for any other
 * update. Braces inside IRIs, strings and comments do not end a block.
 */
export function dataBlocks(update: string): DataBlock[] | null {
  const blocks: DataBlock[] = [];
  let at = 0;
  for (;;) {
    while (at < update.length && /[\s;]/.test(update[at]!)) at++;
    if (at === update.length) return blocks;
    const opening = /^(INSERT|DELETE)\s+DATA\s*\{/i.exec(update.slice(at));
    if (opening === null) return null;
    const start = at + opening[0].length;
    const end = blockEnd(update, start);
    if (end === null) return null;
    blocks.push({
      operation: opening[1]!.toUpperCase() as "INSERT" | "DELETE",
      data: update.slice(start, end),
    });
    at = end + 1;
  }
}

interface DataBlock {
  operation: "INSERT" | "DELETE";
  data: string;
}

/**
 * Where the block whose triples start at `from` ends: the index of its
 * closing brace, past IRIs, strings and comments; null when it never ends.
 */
function blockEnd(update: string, from: number): number | null {
  let quote: string | null = null;
  for (let at = from; at < update.length; at++) {
    const c = update[at]!;
    if (quote !== null) {
      if (c === "\\") at++;
      else if (update.startsWith(quote, at)) {
        at += quote.length - 1;
        quote = null;
      }
    } else if (c === "<") {
      at = update.indexOf(">", at);
      if (at === -1) return null;
    } else if (c === '"' || c === "'") {
      quote = update.startsWith(c.repeat(3), at) ? c.repeat(3) : c;
      at += quote.length - 1;
    } else if (c === "#") {
      const end = update.indexOf("\n", at);
      at = end === -1 ? update.length : end;
    } else if (c === "}") return at;
  }
  return null;
}

/** The container a resource is in; null for the root of its origin. */
export function parentOf(url: string): string | null {
  const path = new URL(url).pathname;
  if (path === "/") return null;
  const trimmed = url.endsWith("/") ? url.slice(0, -1) : url;
  return trimmed.slice(0, trimmed.lastIndexOf("/") + 1);
}

function withoutFragment(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}

async function bytesOf(body: BodyInit | null): Promise<Uint8Array> {
  return new Uint8Array(await new Response(body).arrayBuffer());
}

function answer(
  url: string,
  status: number,
  body: BodyInit | null = null,
  headers: Record<string, string> = {},
): Response {
  const response = new Response(status === 304 || status === 204 || status === 205 ? null : body, {
    status,
    headers: {'Accept-Patch':'application/sparql-update, text/n3','WAC-Allow':'user="read write append"','MS-Author-Via':'SPARQL',...headers},
  });
  Object.defineProperty(response, "url", { value: url });
  return response;
}
