/**
 * Boards of SolidOS trackers: the states of the tracker are the columns, and
 * the issues are in its state document. https://github.com/SolidOS/issue-pane
 */
import { ATTEMPTS, BoardConflict } from './boards.js';
import type { BoardStore, Fetcher, TaskChanges } from './boards.js';
import { readNodes } from './document.js';
import type { ExpandedNode } from './expand.js';
import { fetchTracker, turtleIri, turtleLiteral } from './tasks.js';
import type { InterpretedState, Interpretation } from './tasks.js';

const wf = 'http://www.w3.org/2005/01/wf/flow#';
const dc = 'http://purl.org/dc/elements/1.1/';
const dct = 'http://purl.org/dc/terms/';
const xsd = 'http://www.w3.org/2001/XMLSchema#';

type Snapshot = Interpretation & { etag?: string; nodes: ExpandedNode[] };
type Patch = { deletes: string[]; inserts: string[] };

/** An RDF term as the server gave it, so that deleting it matches exactly. */
function term(value: Record<string, unknown>): string {
  if (typeof value['@id'] === 'string') return turtleIri(value['@id']);
  if (typeof value['@value'] !== 'string') {
    throw new Error('This value cannot be changed safely');
  }
  const text = turtleLiteral(value['@value']);
  if (value['@language']) return `${text}@${value['@language']}`;
  const type = value['@type'] as string;
  return type && type !== xsd + 'string' ? `${text}^^${turtleIri(type)}` : text;
}

const typesOf = (node: ExpandedNode): string[] =>
  [node['@type'] ?? []].flat() as string[];

export function solidOsBoard({
  fetch,
  tracker,
}: {
  fetch: Fetcher;
  /** The tracker itself, such as `<pod>/tasks/index.ttl#this`. */
  tracker: string;
}): BoardStore {
  async function load(): Promise<Snapshot> {
    const responses = new Map<string, Response>();
    const state = await fetchTracker(tracker, async (input, init) => {
      const response = await fetch(input, init);
      responses.set(String(input), response.clone());
      return response;
    });
    if (state.tracker.embedded) {
      throw new Error('This tracker is a column of a Solid Kanban board');
    }
    const { stateUri } = state.tracker;
    const response = responses.get(stateUri);
    return {
      ...state,
      etag: response.headers.get('ETag') ?? undefined,
      nodes: await readNodes(response, stateUri),
    };
  }

  /** Sends a change, made again when the document changed in the meantime. */
  async function edit(change: (snapshot: Snapshot) => Patch): Promise<void> {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const snapshot = await load();
      const { deletes, inserts } = change(snapshot);
      if (!deletes.length && !inserts.length) return;
      const clause = (name: string, lines: string[]): string =>
        lines.length
          ? `;\n  solid:${name} {\n    ${lines.join('\n    ')}\n  }`
          : '';
      const response = await fetch(snapshot.tracker.stateUri, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'text/n3',
          ...(snapshot.etag ? { 'If-Match': snapshot.etag } : {}),
        },
        body: `@prefix solid: <http://www.w3.org/ns/solid/terms#>.
<> a solid:InsertDeletePatch${clause('deletes', deletes)}${clause('inserts', inserts)}.`,
      });
      if (response.ok) return;
      // 409 is for a statement to delete that is no longer there.
      if (response.status !== 412 && response.status !== 409) {
        throw new Error('Task update failed: HTTP ' + response.status);
      }
    }
    throw new BoardConflict('This tracker keeps changing; try again');
  }

  function nodeOf({ nodes, issues }: Snapshot, id: string): ExpandedNode {
    const node = issues[id] && nodes.find((item) => item['@id'] === id);
    if (!node) throw new BoardConflict('This task is no longer on the board');
    return node;
  }

  function statements(node: ExpandedNode, predicate: string): string[] {
    const values = (node[predicate] ?? []) as Record<string, unknown>[];
    return values.map(
      (value) =>
        `${turtleIri(node['@id'] as string)} <${predicate}> ${term(value)}.`,
    );
  }

  const typed = (id: string, type: string): string =>
    `${turtleIri(id)} a ${turtleIri(type)}.`;

  function stateNamed(snapshot: Snapshot, uri: string): InterpretedState {
    const state = snapshot.tracker.states.find((item) => item.uri === uri);
    if (!state) throw new Error('This tracker has no such state: ' + uri);
    return state;
  }

  /** Issues can carry wf:Open or wf:Closed next to a state of the tracker. */
  function toState(
    snapshot: Snapshot,
    node: ExpandedNode,
    state: InterpretedState,
  ): Patch {
    const id = node['@id'] as string;
    const own = snapshot.tracker.states.map(({ uri }) => uri);
    const general = [wf + 'Open', wf + 'Closed'];
    const types = typesOf(node).filter(
      (type) => own.includes(type) || general.includes(type),
    );
    const wanted = new Set([state.uri]);
    if (types.some((type) => general.includes(type) && !own.includes(type))) {
      wanted.add(state.closed ? general[1] : general[0]);
    }
    return {
      deletes: types
        .filter((type) => !wanted.has(type))
        .map((t) => typed(id, t)),
      inserts: [...wanted]
        .filter((t) => !types.includes(t))
        .map((t) => typed(id, t)),
    };
  }

  function startState({
    tracker: { states, initialState },
  }: Snapshot): InterpretedState {
    return (
      states.find(({ uri }) => uri.endsWith('#' + initialState)) ??
      states.find(({ closed }) => !closed) ??
      states[0]
    );
  }

  /** The state for a task that is finished or opened again. */
  function stateFor(snapshot: Snapshot, done: boolean): InterpretedState {
    const start = startState(snapshot);
    const state =
      !done && !start.closed
        ? start
        : snapshot.tracker.states.find(({ closed }) => closed === done);
    if (!state) {
      throw new Error(`This tracker has no ${done ? 'closed' : 'open'} state`);
    }
    return state;
  }

  function refuse({ dueDate }: TaskChanges): void {
    if (dueDate !== undefined) {
      throw new Error('Due dates are not supported in SolidOS trackers yet');
    }
  }

  const store: BoardStore = {
    async read() {
      const { tracker: found, issues } = await load();
      const rank = new Map(found.states.map(({ uri }, index) => [uri, index]));
      return {
        title: found.title,
        ordered: false,
        columns: found.states.map(({ uri, label, closed }) => ({
          id: uri,
          title: label,
          closed,
        })),
        tasks: Object.values(issues)
          .map((issue) => ({
            id: issue.uri,
            title: issue.title ?? '',
            column: rank.has(issue.state) ? issue.state : undefined,
            done: issue.completed,
            description: issue.description,
          }))
          .sort(
            (a, b) =>
              (rank.get(a.column) ?? rank.size) -
              (rank.get(b.column) ?? rank.size),
          ),
      };
    },

    async addTask({ column, done, title, description, dueDate }) {
      refuse({ dueDate });
      const name = '#Iss' + globalThis.crypto.randomUUID();
      let id: string;
      await edit((snapshot) => {
        const { stateUri, indexUri } = snapshot.tracker;
        id = stateUri + name;
        const state = column
          ? stateNamed(snapshot, column)
          : done === undefined
            ? startState(snapshot)
            : stateFor(snapshot, done);
        if (done !== undefined && state.closed !== done) {
          throw new Error('In this tracker the column says whether it is done');
        }
        const now = new Date().toISOString();
        const inserts = [
          typed(id, state.uri),
          `<${id}> <${wf}tracker> ${turtleIri(indexUri)}.`,
          `<${id}> <${dc}title> ${turtleLiteral(title)}.`,
          `<${id}> <${dct}created> "${now}"^^<${xsd}dateTime>.`,
        ];
        if (description !== undefined) {
          inserts.push(
            `<${id}> <${wf}description> ${turtleLiteral(description)}.`,
          );
        }
        return { deletes: [], inserts };
      });
      return id;
    },

    async updateTask(id, changes) {
      refuse(changes);
      await edit((snapshot) => {
        const node = nodeOf(snapshot, id);
        const patch: Patch = { deletes: [], inserts: [] };
        for (const [name, predicate] of [
          ['title', dc + 'title'],
          ['description', wf + 'description'],
        ] as const) {
          if (!(name in changes)) continue;
          const old = statements(node, predicate);
          const next =
            changes[name] === undefined
              ? []
              : [`<${id}> <${predicate}> ${turtleLiteral(changes[name])}.`];
          patch.deletes.push(...old.filter((line) => !next.includes(line)));
          patch.inserts.push(...next.filter((line) => !old.includes(line)));
        }
        const { done } = changes;
        if (done !== undefined && snapshot.issues[id].completed !== done) {
          const move = toState(snapshot, node, stateFor(snapshot, done));
          patch.deletes.push(...move.deletes);
          patch.inserts.push(...move.inserts);
        }
        return patch;
      });
    },

    async moveTask(id, { column }) {
      if (column !== undefined) {
        await edit((snapshot) =>
          toState(snapshot, nodeOf(snapshot, id), stateNamed(snapshot, column)),
        );
      }
      return id;
    },

    async removeTask(id) {
      await edit((snapshot) => {
        const node = nodeOf(snapshot, id);
        const messages = snapshot.issues[id].commentUris
          .map((uri) => snapshot.nodes.find((item) => item['@id'] === uri))
          .filter((message) => message !== undefined);
        return {
          deletes: [node, ...messages].flatMap((item) => [
            ...typesOf(item).map((type) => typed(item['@id'] as string, type)),
            ...Object.keys(item)
              .filter((key) => !key.startsWith('@'))
              .flatMap((predicate) => statements(item, predicate)),
          ]),
          inserts: [],
        };
      });
    },
  };
  return store;
}
