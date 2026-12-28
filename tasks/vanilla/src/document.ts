import { Parser } from 'n3';
import { expandJsonLd } from './expand.js';
import type { ExpandedNode } from './expand.js';

const rdfType = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const string = 'http://www.w3.org/2001/XMLSchema#string';

/** What to ask for: some servers have no JSON-LD of a Turtle document. */
export const rdfAccept = 'application/ld+json, text/turtle;q=0.9';

function parseTurtle(text: string, base: string): ExpandedNode[] {
  const nodes = new Map<string, ExpandedNode>();
  const name = (term: { termType: string; value: string }): string =>
    term.termType === 'BlankNode' ? '_:' + term.value : term.value;
  for (const quad of new Parser({ baseIRI: base }).parse(text)) {
    const id = name(quad.subject);
    const node = nodes.get(id) ?? { '@id': id };
    nodes.set(id, node);
    const { object } = quad;
    const isType = quad.predicate.value === rdfType;
    const key = isType ? '@type' : quad.predicate.value;
    let value: unknown;
    if (isType) value = name(object);
    else if (object.termType !== 'Literal') value = { '@id': name(object) };
    else {
      value = {
        '@value': object.value,
        ...(object.language
          ? { '@language': object.language }
          : object.datatype.value === string
            ? {}
            : { '@type': object.datatype.value }),
      };
    }
    ((node[key] ??= []) as unknown[]).push(value);
  }
  return [...nodes.values()];
}

/** The nodes of an RDF document, whichever way the server wrote it. */
export async function readNodes(
  response: Response,
  url: string,
): Promise<ExpandedNode[]> {
  const base = url.split('#')[0];
  const type = response.headers.get('Content-Type') ?? '';
  return /turtle|n-triples/.test(type)
    ? parseTurtle(await response.text(), base)
    : expandJsonLd(await response.json(), base);
}
