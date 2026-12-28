/**
 * Boards of Solid Kanban and Solid Tasks: a container with one JSON-LD file
 * per column, each a wf:Tracker with its cards in it.
 * https://github.com/solid-apps/kanban, https://github.com/solid-apps/tasks
 *
 * Those apps read the JSON as it is, and the order of the cards is the order
 * in the file. So this edits the JSON that is there, instead of its RDF.
 */
import { ATTEMPTS, BoardConflict } from './boards.js';
import type { BoardStore, BoardTask, Fetcher, TaskChanges } from './boards.js';
import { rdfAccept, readNodes } from './document.js';
import { expandJsonLd, expandTerm, readContext } from './expand.js';
import type { Context } from './expand.js';

const wf = 'http://www.w3.org/2005/01/wf/flow#';
const ical = 'http://www.w3.org/2002/12/cal/ical#';
const dct = 'http://purl.org/dc/terms/';
const schema = 'https://schema.org/';
const ldp = 'http://www.w3.org/ns/ldp#';

/** The context these apps write, and look their fields up by. */
const CONTEXT = {
  ical,
  wf,
  dct,
  summary: 'ical:summary',
  status: 'ical:status',
  created: 'dct:created',
  modified: 'ical:lastModified',
  title: 'dct:title',
  initialState: 'wf:initialState',
  issue: 'wf:issue',
  Tracker: 'wf:Tracker',
  Vtodo: 'ical:Vtodo',
};

type Json = Record<string, unknown>;
type Column = { url: string; etag: string | null; doc: Json; context: Context };
type Card = BoardTask & {
  url: string;
  raw: Json;
  context: Context;
  /** The same card in other columns, left there by an unfinished move. */
  copies: Card[];
};

const keyOf = (context: Context, node: Json, iri: string): string | undefined =>
  Object.keys(node).find((key) => expandTerm(context, key) === iri);

/** How to write an IRI in this document: a term, a prefixed name, or in full. */
function compact(context: Context, iri: string): string {
  const entries = [...context.terms];
  const term = entries.find(([, { iri: own }]) => own === iri);
  if (term) return term[0];
  const prefix = entries.find(
    ([, { iri: own }]) => /[#/]$/.test(own ?? '') && iri.startsWith(own),
  );
  return prefix ? `${prefix[0]}:${iri.slice(prefix[1].iri.length)}` : iri;
}

function textOf(context: Context, node: Json, iri: string): string | undefined {
  const value = [node[keyOf(context, node, iri)]].flat()[0];
  const plain = value && typeof value === 'object' ? value['@value'] : value;
  return typeof plain === 'string' ? plain : undefined;
}

function setText(
  context: Context,
  node: Json,
  iri: string,
  text: string | undefined,
): void {
  const key = keyOf(context, node, iri) ?? compact(context, iri);
  if (text === undefined) {
    delete node[key];
    return;
  }
  const old = node[key];
  // Keeps a datatype or language that the value already had.
  node[key] =
    old && typeof old === 'object' && '@value' in old
      ? { ...old, '@value': text }
      : text;
}

const typesOf = (context: Context, node: Json): string[] =>
  [node[keyOf(context, node, '@type')] ?? []]
    .flat()
    .map((type) => expandTerm(context, type as string));

function cardsOf(column: Pick<Column, 'context' | 'doc'>): Json[] {
  const value = column.doc[keyOf(column.context, column.doc, wf + 'issue')];
  return [value ?? []].flat() as Json[];
}

function setCards(column: Column, cards: Json[]): void {
  const { context, doc } = column;
  doc[keyOf(context, doc, wf + 'issue') ?? compact(context, wf + 'issue')] =
    cards;
}

function idOf(column: Pick<Column, 'context' | 'url'>, card: Json): string {
  const id = card?.[keyOf(column.context, card, '@id')];
  return typeof id === 'string' ? new URL(id, column.url).href : undefined;
}

/** A copy of a card in the words of the document it moves to. */
function translate(raw: Json, from: Context, to: Context): Json {
  const copy = structuredClone(raw);
  const same = (key: string): boolean => {
    const [a, b] = [from.terms.get(key), to.terms.get(key)];
    return expandTerm(from, key) === expandTerm(to, key) && a?.type === b?.type;
  };
  return Object.fromEntries(
    Object.entries(copy).map(([key, value]) => {
      const iri = expandTerm(from, key);
      if (iri === '@type') {
        const type = (own: unknown): string =>
          compact(to, expandTerm(from, own as string));
        return [key, Array.isArray(value) ? value.map(type) : type(value)];
      }
      if (same(key)) return [key, value];
      if (!iri || from.terms.get(key)?.type) {
        throw new Error(`"${key}" can't be moved between these columns`);
      }
      return [compact(to, iri), value];
    }),
  );
}

const fragment = (id: string): string => new URL(id).hash;

export function solidKanbanBoard({
  fetch,
  container,
}: {
  fetch: Fetcher;
  /** The folder with the columns, such as `<pod>/public/tracker/`. */
  container: string;
}): BoardStore {
  const root = new URL(container);
  if (!root.pathname.endsWith('/') || root.search || root.hash) {
    throw new Error('Choose the folder that holds the columns');
  }

  /** A column, or undefined when the file is gone or is something else. */
  async function load(url: string): Promise<Column | undefined> {
    const response = await fetch(url, {
      headers: { Accept: 'application/ld+json' },
    });
    if (response.status === 404 || response.status === 410) return undefined;
    if (!response.ok) {
      throw new Error(`Reading ${url} failed: HTTP ${response.status}`);
    }
    const doc = await response.json();
    const nodes = expandJsonLd(doc, url);
    const tracker = nodes.find((node) =>
      [node['@type'] ?? []].flat().includes(wf + 'Tracker'),
    );
    // A SolidOS tracker keeps its issues elsewhere, so it is not a column.
    if (!tracker || wf + 'stateStore' in tracker) return undefined;
    const context = Array.isArray(doc)
      ? undefined
      : readContext(doc['@context']);
    if (!context || !typesOf(context, doc).includes(wf + 'Tracker')) {
      throw new Error(`The column ${url} is not laid out as Solid Kanban does`);
    }
    return { url, etag: response.headers.get('ETag'), doc, context };
  }

  async function columns(): Promise<Column[]> {
    const response = await fetch(root.href, {
      headers: { Accept: rdfAccept },
    });
    if (response.status === 404) return [];
    if (!response.ok) {
      throw new Error(`Reading ${root.href} failed: HTTP ${response.status}`);
    }
    const urls = (await readNodes(response, root.href))
      .flatMap((node) => (node[ldp + 'contains'] ?? []) as { '@id': string }[])
      .map((child) => child['@id'])
      .filter((url) => url.startsWith(root.href) && url.endsWith('.jsonld'));
    const found = await Promise.all([...new Set(urls)].map(load));
    const title = (column: Column): string =>
      textOf(column.context, column.doc, dct + 'title') ?? '';
    return found
      .filter((column) => column !== undefined)
      .sort((a, b) => title(a).localeCompare(title(b)));
  }

  function interpret(column: Column, raw: Json): Card | undefined {
    const { context, url } = column;
    const id = raw && typeof raw === 'object' ? idOf(column, raw) : undefined;
    // Without an identifier there is no way to say which card is meant.
    if (!id) return undefined;
    const text = (iri: string): string | undefined => textOf(context, raw, iri);
    const status = text(ical + 'status');
    return {
      id,
      title: text(ical + 'summary') ?? text(schema + 'name') ?? '',
      column: url,
      done: status
        ? status.toUpperCase() === 'COMPLETED'
        : text(ical + 'completed') !== undefined,
      description: text(ical + 'description') ?? text(schema + 'description'),
      dueDate: text(ical + 'due'),
      url,
      raw,
      context,
      copies: [],
    };
  }

  /**
   * The cards of all columns. A move that stopped halfway leaves a card in two
   * files. It is shown where it changed last, with the other ones as `copies`.
   */
  function allCards(all: Column[]): Card[] {
    const modified = ({ context, raw }: Card): string =>
      textOf(context, raw, ical + 'lastModified') ?? '';
    const shown = new Map<string, Card>();
    for (const column of all) {
      for (const raw of cardsOf(column)) {
        const card = interpret(column, raw);
        if (!card) continue;
        const created = textOf(column.context, raw, dct + 'created');
        // Imported cards can share an identifier without being the same card.
        const key = JSON.stringify([fragment(card.id), created, card.title]);
        const other = shown.get(key);
        if (!other || other.url === card.url) {
          shown.set(other ? key + card.id + shown.size : key, card);
        } else if (modified(card) > modified(other)) {
          card.copies = [...other.copies, other];
          shown.set(key, card);
        } else {
          other.copies.push(card);
        }
      }
    }
    const rank = new Map(
      all
        .flatMap((column) => cardsOf(column))
        .map((raw, index) => [raw, index]),
    );
    return [...shown.values()].sort(
      (a, b) => rank.get(a.raw) - rank.get(b.raw),
    );
  }

  async function find(id: string): Promise<Card> {
    const card = allCards(await columns()).find((item) => item.id === id);
    if (!card) throw new Error('This task is no longer on the board: ' + id);
    return card;
  }

  async function put(url: string, doc: Json, etag?: string): Promise<Response> {
    return fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/ld+json',
        ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }),
      },
      body: JSON.stringify(doc, null, 2),
    });
  }

  /** Changes a column, starting again when someone else saved it meanwhile. */
  async function edit(
    url: string,
    change: (column: Column) => void,
  ): Promise<void> {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const column = await load(url);
      if (!column) throw new Error('This column no longer exists: ' + url);
      if (!column.etag) {
        throw new Error('The server gives no ETag, so saving is not safe');
      }
      change(column);
      const response = await put(url, column.doc, column.etag);
      if (response.ok) return;
      if (response.status !== 412) {
        throw new Error(`Saving ${url} failed: HTTP ${response.status}`);
      }
    }
    throw new BoardConflict('This column keeps changing; try again: ' + url);
  }

  function editCard(
    card: Card,
    change: (raw: Json, column: Column) => void,
  ): Promise<void> {
    return edit(card.url, (column) => {
      const raw = cardsOf(column).find(
        (item) => idOf(column, item) === card.id,
      );
      if (!raw) throw new BoardConflict('This task was moved or deleted');
      change(raw, column);
    });
  }

  /** Removes a card, unless it is no longer the one that was read. */
  async function drop(card: Card): Promise<void> {
    await edit(card.url, (column) => {
      const cards = cardsOf(column);
      const raw = cards.find((item) => idOf(column, item) === card.id);
      if (raw && JSON.stringify(raw) !== JSON.stringify(card.raw)) {
        throw new BoardConflict('Someone else changed this task meanwhile');
      }
      setCards(
        column,
        cards.filter((item) => item !== raw),
      );
    });
  }

  async function dropCopies(card: Card): Promise<void> {
    for (const copy of card.copies) await drop(copy);
  }

  /** The time of a change, always later than the one before it. */
  function touch(context: Context, raw: Json): void {
    const before = Date.parse(textOf(context, raw, ical + 'lastModified'));
    const now = Math.max(Date.now(), Number.isNaN(before) ? 0 : before + 1);
    setText(context, raw, ical + 'lastModified', new Date(now).toISOString());
  }

  function apply(context: Context, raw: Json, changes: TaskChanges): void {
    if (changes.title !== undefined) {
      setText(context, raw, ical + 'summary', changes.title);
    }
    if ('description' in changes) {
      // Read from either, so an old schema.org one must not shine through.
      const own = keyOf(context, raw, ical + 'description');
      const other = keyOf(context, raw, schema + 'description');
      const iri = other && !own ? schema : ical;
      setText(context, raw, iri + 'description', changes.description);
    }
    if ('dueDate' in changes) {
      setText(context, raw, ical + 'due', changes.dueDate);
    }
    if (changes.done !== undefined) {
      const status = changes.done ? 'COMPLETED' : 'NEEDS-ACTION';
      setText(context, raw, ical + 'status', status);
    }
  }

  function insert(
    column: Column,
    cards: Json[],
    raw: Json,
    before?: string,
  ): void {
    const at = before
      ? cards.findIndex((item) => idOf(column, item) === before)
      : -1;
    setCards(
      column,
      at < 0
        ? [...cards, raw]
        : [...cards.slice(0, at), raw, ...cards.slice(at)],
    );
  }

  const store: BoardStore = {
    async read() {
      const all = await columns();
      return {
        ordered: true,
        columns: all.map(({ url, context, doc }) => ({
          id: url,
          title: textOf(context, doc, dct + 'title') ?? '',
        })),
        tasks: allCards(all).map(
          ({ id, title, column, done, description, dueDate }) => ({
            id,
            title,
            column,
            done,
            description,
            dueDate,
          }),
        ),
      };
    },

    async addColumn(title) {
      const slug =
        title
          .toLowerCase()
          .replace(/[^\w-]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'tracker';
      const doc = {
        '@context': CONTEXT,
        '@id': '#this',
        '@type': 'Tracker',
        title,
        created: new Date().toISOString(),
        initialState: 'NEEDS-ACTION',
        issue: [],
      };
      for (let attempt = 1; attempt <= 100; attempt++) {
        const name = attempt === 1 ? slug : `${slug}-${attempt}`;
        const url = new URL(`${name}-data.jsonld`, root).href;
        const response = await put(url, doc);
        if (response.ok) return url;
        if (response.status !== 412) {
          throw new Error(`Saving ${url} failed: HTTP ${response.status}`);
        }
      }
      throw new Error('There are too many columns with this name');
    },

    async addTask({ column, ...task }) {
      const url = column ?? (await columns())[0]?.url;
      if (!url) throw new Error('Add a column first');
      const name = '#Iss' + globalThis.crypto.randomUUID();
      await edit(url, (target) => {
        const { context, doc } = target;
        const now = new Date().toISOString();
        const raw: Json = {
          '@id': name,
          '@type': compact(context, ical + 'Vtodo'),
        };
        setText(
          context,
          raw,
          ical + 'status',
          textOf(context, doc, wf + 'initialState') ?? 'NEEDS-ACTION',
        );
        apply(context, raw, task);
        setText(context, raw, dct + 'created', now);
        setText(context, raw, ical + 'lastModified', now);
        insert(target, cardsOf(target), raw);
      });
      return new URL(name, url).href;
    },

    async updateTask(id, changes) {
      const card = await find(id);
      await dropCopies(card);
      await editCard(card, (raw, { context }) => {
        apply(context, raw, changes);
        touch(context, raw);
      });
    },

    async moveTask(id, { column, before }) {
      if (before === id) return id;
      const card = await find(id);
      const target = column ?? card.url;
      await dropCopies(card);

      if (target === card.url) {
        await editCard(card, (raw, own) => {
          touch(own.context, raw);
          insert(
            own,
            cardsOf(own).filter((item) => item !== raw),
            raw,
            before,
          );
        });
        return id;
      }

      // The new place first: if the second save fails there is a card too many,
      // which `allCards` sees through, and never one too few.
      let moved: string;
      await edit(target, (own) => {
        const raw = translate(card.raw, card.context, own.context);
        const cards = cardsOf(own);
        const wanted = new URL(fragment(id), target).href;
        const taken = cards.some((item) => idOf(own, item) === wanted);
        const name = taken
          ? '#Iss' + globalThis.crypto.randomUUID()
          : fragment(id);
        raw[keyOf(own.context, raw, '@id') ?? '@id'] = name;
        touch(own.context, raw);
        insert(own, cards, raw, before);
        moved = new URL(name, target).href;
      });
      await drop(card);
      return moved;
    },

    async removeTask(id) {
      const card = await find(id);
      await dropCopies(card);
      await drop(card);
    },
  };
  return store;
}
