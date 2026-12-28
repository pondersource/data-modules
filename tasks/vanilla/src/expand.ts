/**
 * Expands the JSON-LD that task apps write, without fetching anything.
 *
 * Servers that keep JSON-LD as it was saved hand out compact documents. This
 * covers their usual shape: an inline `@context` of prefixes and terms, and
 * nodes nested in each other. Anything else that would change the meaning of a
 * document, such as a remote context, is refused instead of guessed at.
 */
export type ExpandedNode = Record<string, unknown>;

type Term = { iri?: string; type?: string };
export type Context = { terms: Map<string, Term>; vocab?: string };

function expandIri(context: Context, value: string): string | undefined {
  if (value.startsWith('@')) return value;
  const colon = value.indexOf(':');
  if (colon > 0) {
    const prefix = context.terms.get(value.slice(0, colon))?.iri;
    return prefix && !value.startsWith('//', colon + 1)
      ? prefix + value.slice(colon + 1)
      : value;
  }
  return context.vocab ? context.vocab + value : undefined;
}

/** The IRI of a property or type as written in the document. */
export function expandTerm(context: Context, name: string): string | undefined {
  return context.terms.has(name)
    ? context.terms.get(name).iri
    : expandIri(context, name);
}

export function readContext(source: unknown, parent?: Context): Context {
  const context: Context = {
    terms: new Map(parent?.terms),
    vocab: parent?.vocab,
  };
  for (const part of source === undefined ? [] : [source].flat()) {
    if (!part || typeof part !== 'object') {
      throw new Error('Remote JSON-LD contexts are not supported');
    }
    const definitions = Object.entries(part);
    for (const [name, definition] of definitions) {
      if (name === '@vocab') context.vocab = definition;
      else if (name === '@version') continue;
      else if (name.startsWith('@')) {
        throw new Error('Unsupported JSON-LD context keyword: ' + name);
      } else if (typeof definition === 'string') {
        context.terms.set(name, { iri: definition });
      } else if (definition === null) {
        context.terms.set(name, {});
      } else {
        const other = Object.keys(definition).find(
          (key) => !['@id', '@type'].includes(key),
        );
        if (other)
          throw new Error('Unsupported JSON-LD term keyword: ' + other);
        context.terms.set(name, {
          iri: definition['@id'] ?? name,
          type: definition['@type'],
        });
      }
    }
    // Terms may use prefixes that are defined later in the same context.
    for (const [name] of definitions) {
      const term = context.terms.get(name);
      if (!term) continue;
      for (const key of ['iri', 'type'] as const) {
        if (term[key]) term[key] = expandIri(context, term[key]) ?? term[key];
      }
    }
  }
  return context;
}

function resolve(value: string, context: Context, base: string): string {
  if (value.startsWith('_:')) return value;
  const iri = value.includes(':') ? expandIri(context, value) : value;
  return URL.canParse(iri, base) ? new URL(iri, base).href : iri;
}

function expandValue(
  value: unknown,
  term: Term | undefined,
  context: Context,
  base: string,
  nodes: ExpandedNode[],
): unknown {
  if (typeof value !== 'object') {
    if (term?.type === '@id' && typeof value === 'string') {
      return { '@id': resolve(value, context, base) };
    }
    return term?.type
      ? { '@value': value, '@type': term.type }
      : { '@value': value };
  }
  if ('@value' in value) {
    const type = value['@type'];
    return typeof type === 'string'
      ? { ...value, '@type': expandTerm(context, type) ?? type }
      : value;
  }
  if ('@list' in value) {
    return {
      '@list': [value['@list']]
        .flat()
        .map((item) => expandValue(item, term, context, base, nodes)),
    };
  }
  return { '@id': expandNode(value, context, base, nodes) };
}

/** Adds a node, and the nodes in it, to `nodes`. Returns its identifier. */
function expandNode(
  source: object,
  parent: Context,
  base: string,
  nodes: ExpandedNode[],
): string {
  const context =
    '@context' in source ? readContext(source['@context'], parent) : parent;
  const names = Object.keys(source).filter((name) => name !== '@context');
  const node: ExpandedNode = {};
  const existing = names.find((name) => expandTerm(context, name) === '@id');
  const id = existing
    ? resolve(source[existing], context, base)
    : '_:n' + nodes.length;
  node['@id'] = id;
  // A mere reference to another node is not a node of its own.
  if (names.some((name) => name !== existing)) nodes.push(node);

  for (const name of names) {
    const predicate = expandTerm(context, name);
    if (!predicate || predicate === '@id') continue;
    if (predicate === '@type') {
      node['@type'] = [source[name]]
        .flat()
        .map((type) => expandTerm(context, type) ?? type);
    } else if (predicate.startsWith('@')) {
      if (predicate !== '@graph') {
        throw new Error('Unsupported JSON-LD keyword: ' + predicate);
      }
      for (const item of [source[name]].flat()) {
        expandNode(item, context, base, nodes);
      }
    } else if (predicate.includes(':')) {
      const values = [source[name]]
        .flat()
        .filter((value) => value !== null && value !== undefined)
        .map((value) =>
          expandValue(value, context.terms.get(name), context, base, nodes),
        );
      node[predicate] = [...((node[predicate] as unknown[]) ?? []), ...values];
    }
  }
  return id;
}

/** The nodes of a JSON-LD document in expanded, flat form. */
export function expandJsonLd(document: unknown, base: string): ExpandedNode[] {
  if (!document || typeof document !== 'object') {
    throw new TypeError('Expected a JSON-LD document');
  }
  const nodes: ExpandedNode[] = [];
  const context: Context = { terms: new Map() };
  for (const item of [document].flat()) expandNode(item, context, base, nodes);
  // Servers may describe one node in several places.
  const merged = new Map<unknown, ExpandedNode>();
  for (const node of nodes) {
    const known = merged.get(node['@id']);
    if (!known) merged.set(node['@id'], node);
    else {
      for (const [key, values] of Object.entries(node)) {
        if (key === '@id') continue;
        known[key] = [
          ...((known[key] as unknown[]) ?? []),
          ...(values as unknown[]),
        ];
      }
    }
  }
  return [...merged.values()];
}
