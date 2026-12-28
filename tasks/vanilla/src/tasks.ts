import { parseSchemaTasks } from './schema-tasks.js';
import type { SchemaTask } from './schema-tasks.js';
import { expandJsonLd } from './expand.js';
import type { ExpandedNode } from './expand.js';
import {
  getJsonLdLinkField,
  getJsonLdId,
  getJsonLdDateField,
} from './jsonld.js';

const wf = 'http://www.w3.org/2005/01/wf/flow#';
const dc = 'http://purl.org/dc/elements/1.1/';
const dct = 'http://purl.org/dc/terms/';
const rdfs = 'http://www.w3.org/2000/01/rdf-schema#';
const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const owl = 'http://www.w3.org/2002/07/owl#';
const ui = 'http://www.w3.org/ns/ui#';

export type InterpretedComment = {
  uri: string;
  author: string;
  created: Date;
  text: string;
  issueUri: string;
};

export type InterpretedIssue = {
  uri: string;
  author?: string;
  title?: string;
  created?: Date;
  description: string;
  trackerIndexUri?: string;
  commentUris: string[];
  actionStatus?: string;
  priority?: number;
  dueDate?: Date;
  completedAt?: Date;
  completed?: boolean;
  /** The state class of an issue in a SolidOS tracker. */
  state?: string;
};

/** A state that issues of a tracker can be in. */
export type InterpretedState = {
  uri: string;
  label: string;
  closed: boolean;
};

export type InterpretedTracker = {
  indexUri: string;
  stateUri: string;
  author: string;
  created: Date;
  issueClass: string;
  initialState: string;
  assigneeClass: string;
  title?: string;
  /** The states of a SolidOS tracker, in the order it shows them. */
  states: InterpretedState[];
  /** The issues are iCalendar tasks inside the tracker's own document. */
  embedded: boolean;
};

export type Interpretation = {
  tracker?: InterpretedTracker;
  issues: {
    [uri: string]: InterpretedIssue;
  };
};

function lastWord(str: string): string {
  const slashParts = str.split('/');
  const hashParts = slashParts[slashParts.length - 1].split('#');
  return hashParts[hashParts.length - 1];
}

function links(node: ExpandedNode | undefined, predicate: string): string[] {
  const values = node?.[predicate];
  return Array.isArray(values)
    ? values.map(value => value['@id']).filter(id => typeof id === 'string')
    : [];
}

/** The members of an RDF list, written as `@list` or as first/rest nodes. */
function listMembers(
  nodes: ExpandedNode[],
  node: ExpandedNode | undefined,
  predicate: string,
): string[] {
  const value = node?.[predicate]?.[0];
  if (Array.isArray(value?.['@list'])) {
    return value['@list'].map(item => item['@id']);
  }
  const result: string[] = [];
  const seen = new Set<string>();
  let next: string | undefined = value?.['@id'];
  while (next && next !== rdf + 'nil' && !seen.has(next)) {
    seen.add(next);
    const cell = nodes.find(candidate => candidate['@id'] === next);
    result.push(...links(cell, rdf + 'first'));
    next = links(cell, rdf + 'rest')[0];
  }
  return result;
}

/** The states of a tracker: the classes its issue class is a union of. */
function readStates(
  nodes: ExpandedNode[],
  issueClass: string | undefined,
): InterpretedState[] {
  const find = (uri: string): ExpandedNode | undefined =>
    nodes.find(node => node['@id'] === uri);
  const isA = (uri: string, target: string, seen = new Set<string>()): boolean =>
    uri === target ||
    (!seen.has(uri) &&
      links(find(uri), rdfs + 'subClassOf').some(parent =>
        isA(parent, target, new Set([...seen, uri])),
      ));
  const uris = issueClass
    ? listMembers(nodes, find(issueClass), owl + 'disjointUnionOf')
    : [];
  const position = (uri: string): number => {
    const order = Number(find(uri)?.[ui + 'sortOrder']?.[0]?.['@value']);
    return Number.isFinite(order) ? order : Infinity;
  };
  return (uris.length ? uris : [wf + 'Open', wf + 'Closed'])
    .map((uri, index) => ({ uri, index, order: position(uri) }))
    .sort((a, b) =>
      a.order === b.order ? a.index - b.index : a.order - b.order,
    )
    .map(({ uri }) => ({
      uri,
      label:
        getJsonLdAnyString(find(uri), rdfs + 'label') ??
        decodeURIComponent(lastWord(uri)),
      closed: isA(uri, wf + 'Closed'),
    }));
}

function getJsonLdAnyString(
  node: ExpandedNode | undefined,
  predicate: string,
): string | undefined {
  const values = node?.[predicate];
  const value = Array.isArray(values)
    ? values.find(item => typeof item?.['@value'] === 'string')
    : undefined;
  return value?.['@value'];
}

function interpretState(
  state: ExpandedNode[],
  tracker: InterpretedTracker,
): Interpretation['issues'] {
  const issues: Interpretation['issues'] = {};
  const states = new Set([
    ...tracker.states.map(({ uri }) => uri),
    wf + 'Open',
    wf + 'Closed',
  ]);
  for (const entry of state) {
    const types = [entry['@type'] ?? []].flat() as string[];
    // SolidOS can write a state's superclass too, so the tracker's own go first.
    const own =
      tracker.states.find(({ uri }) => types.includes(uri))?.uri ??
      types.find(type => states.has(type));
    if (!own && !links(entry, wf + 'tracker').includes(tracker.indexUri)) {
      // Comments, and whatever else apps keep in this document.
      continue;
    }
    const uri = entry['@id'] as string;
    issues[uri] = {
      uri,
      title: getJsonLdAnyString(entry, dc + 'title'),
      created: getJsonLdDateField(entry, dct + 'created'),
      description: getJsonLdAnyString(entry, wf + 'description'),
      trackerIndexUri: tracker.indexUri,
      commentUris: links(entry, wf + 'message'),
      state: own,
      completed:
        tracker.states.find(candidate => candidate.uri === own)?.closed ??
        own === wf + 'Closed',
    };
  }
  return issues;
}

function interpretTask(task: SchemaTask): InterpretedIssue {
  return {
    uri: task.uri,
    title: task.name,
    description: task.description ?? '',
    actionStatus: task.actionStatus,
    priority: task.priority,
    dueDate: task.dueDate,
    completedAt: task.completedAt,
    completed: task.completed,
    commentUris: [],
  };
}

async function getJsonLd(
  uri: string,
  authenticatedFetcher: typeof globalThis.fetch,
): Promise<ExpandedNode[]> {
  const res = await authenticatedFetcher(uri, {
    headers: {
      Accept: 'application/ld+json',
    },
  });
  if (!res.ok) throw new Error(`Reading ${uri} failed: HTTP ${res.status}`);
  return expandJsonLd(await res.json(), uri.split('#')[0]);
}

/**
 * Reads a tracker: a SolidOS one, which keeps its issues in a state document,
 * or one with the issues in its own document, as Solid Tasks and Kanban write.
 */
export async function fetchTracker(
  uri: string,
  authenticatedFetcher: typeof globalThis.fetch,
): Promise<Interpretation> {
  const index = await getJsonLd(uri, authenticatedFetcher);
  const isTracker = (node: ExpandedNode): boolean =>
    [node['@type'] ?? []].flat().includes(wf + 'Tracker');
  const node =
    index.find(candidate => candidate['@id'] === uri) ??
    index.find(isTracker);
  const stateUri = links(node, wf + 'stateStore')[0];
  if (!node || (!stateUri && !isTracker(node))) {
    throw new Error('No tracker found at ' + uri);
  }

  const issueClass = links(node, wf + 'issueClass')[0];
  const word = (predicate: string): string | undefined => {
    const value =
      links(node, predicate)[0] ?? getJsonLdAnyString(node, predicate);
    return value === undefined ? undefined : lastWord(value);
  };
  const tracker: InterpretedTracker = {
    indexUri: getJsonLdId(node),
    stateUri: stateUri ?? uri.split('#')[0],
    author: getJsonLdLinkField(node, dc + 'author'),
    created: getJsonLdDateField(node, dc + 'created'),
    issueClass: word(wf + 'issueClass'),
    initialState: word(wf + 'initialState'),
    assigneeClass: word(wf + 'assigneeClass'),
    title:
      getJsonLdAnyString(node, dc + 'title') ??
      getJsonLdAnyString(node, dct + 'title'),
    states: stateUri ? readStates(index, issueClass) : [],
    embedded: !stateUri,
  };

  if (!stateUri) {
    const own = new Set(links(node, wf + 'issue'));
    const tasks = parseSchemaTasks(index).filter(task => own.has(task.uri));
    return {
      tracker,
      issues: Object.fromEntries(
        tasks.map(task => [
          task.uri,
          { ...interpretTask(task), trackerIndexUri: tracker.indexUri },
        ]),
      ),
    };
  }

  const state = await getJsonLd(stateUri, authenticatedFetcher);
  return { tracker, issues: interpretState(state, tracker) };
}

export async function fetchContainer(
  uri: string,
  authenticatedFetcher: typeof globalThis.fetch,
): Promise<Interpretation> {
  const jsonld = await getJsonLd(uri, authenticatedFetcher);
  const members = jsonld.flatMap(entry => {
    const values = entry['http://www.w3.org/ns/ldp#contains'];
    return Array.isArray(values) ? values.map(value => value['@id']).filter(value => typeof value === 'string') : [];
  });
  const docs = members.length ? members : jsonld.map(entry => entry['@id'] as string);
  const ret: Interpretation = {
    issues: {},
  };
  await Promise.all(docs.map(async docUri => {
    if ((docUri === uri) || (docUri === `${uri}index.ttl`) || (docUri === `${uri}state.ttl`)) {
      return;
    }
    const docContents = await getJsonLd(docUri, authenticatedFetcher);
    for (const task of parseSchemaTasks(docContents)) {
      ret.issues[task.uri] = interpretTask(task);
    }
  }));
  return ret;
}

export async function fetchContainerAndTracker(
  uri: string,
  authenticatedFetcher: typeof globalThis.fetch,
): Promise<Interpretation> {
  const ret = await fetchTracker(`${uri}index.ttl#this`, authenticatedFetcher);
  const fromContainer = await fetchContainer(uri, authenticatedFetcher);
  Object.keys(fromContainer.issues).forEach(key => {
    ret.issues[key] = fromContainer.issues[key];
  });
  return ret;
}


function turtleLiteral(value: string): string {
  if (typeof value !== 'string') throw new TypeError('Expected text');
  return JSON.stringify(value);
}

function turtleIri(value: string): string {
  if (typeof value !== 'string' || /[<>"{}|^\x60\\\u0000-\u0020]/u.test(value)) {
    throw new TypeError('Expected an absolute IRI without Turtle delimiters');
  }
  try {
    new URL(value);
  } catch {
    throw new TypeError('Expected an absolute IRI');
  }
  return '<' + value + '>';
}

function assertStateStore(localState: Interpretation): void {
  turtleIri(localState.tracker?.stateUri);
  // A SolidOS issue in such a document would be unreadable to its own apps.
  if (localState.tracker.embedded) {
    throw new Error('This tracker keeps iCalendar tasks, not SolidOS issues');
  }
}

export async function addIssue(
  localState: Interpretation,
  { title, description }: { title: string; description: string },
  authenticatedFetcher: typeof globalThis.fetch,
): Promise<string> {
  assertStateStore(localState);
  const id = `${localState.tracker.stateUri}#Iss${globalThis.crypto.randomUUID()}`;
  const inserts = [
    `<${id}> a <http://www.w3.org/2005/01/wf/flow#Open>.`,
    `<${id}> <http://www.w3.org/2005/01/wf/flow#tracker> ${turtleIri(localState.tracker.indexUri)}.`,
    `<${id}> <http://purl.org/dc/elements/1.1/title> ${turtleLiteral(title)}.`,
    `<${id}> <http://www.w3.org/2005/01/wf/flow#description> ${turtleLiteral(description)}.`,
    `<${id}> <http://purl.org/dc/terms/created> "${new Date().toISOString()}"^^<http://www.w3.org/2001/XMLSchema#dateTime>.`,
  ];
  const body = `@prefix solid: <http://www.w3.org/ns/solid/terms#>.
<>
  a solid:InsertDeletePatch;
  solid:inserts {
  ${inserts.join('\n')}
}.`;
  const response = await authenticatedFetcher(localState.tracker.stateUri, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'text/n3',
    },
    body,
  });
  if (!response.ok) throw new Error('Task update failed: HTTP ' + response.status);
  return id;
}

export async function addComment(
  localState: Interpretation,
  {
    issueUri,
    author,
    text,
  }: { issueUri: string; author: string; text: string },
  authenticatedFetcher: typeof globalThis.fetch,
): Promise<string> {
  assertStateStore(localState);
  const id = `${localState.tracker.stateUri}#Msg${globalThis.crypto.randomUUID()}`;
  const inserts = [
    `${turtleIri(issueUri)} <http://www.w3.org/2005/01/wf/flow#message> <${id}>.`,
    `<${id}> <http://xmlns.com/foaf/0.1/maker> ${turtleIri(author)}.`,
    `<${id}> <http://rdfs.org/sioc/ns#content> ${turtleLiteral(text)}.`,
    `<${id}> <http://purl.org/dc/terms/created> "${new Date().toISOString()}"^^<http://www.w3.org/2001/XMLSchema#dateTime>.`,
  ];
  const body = `@prefix solid: <http://www.w3.org/ns/solid/terms#>.
<>
  a solid:InsertDeletePatch;
  solid:inserts {
  ${inserts.join('\n')}
}.`;
  const response = await authenticatedFetcher(localState.tracker.stateUri, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'text/n3',
    },
    body,
  });
  if (!response.ok) throw new Error('Task update failed: HTTP ' + response.status);
  return id;
}
