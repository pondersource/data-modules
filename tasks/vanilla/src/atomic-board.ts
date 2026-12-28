/**
 * Boards in Atomic: a table with a select column. Its options are the columns
 * of the board, and each row is a task. This does what Atomic's own board does
 * with the same data, through the `store` that Atomic gives to an app:
 * https://docs.atomicdata.dev/plugins/custom-views.html
 *
 * Edits of different fields of a row merge, so there are no conflicts to
 * report. Of two edits of the same field the last one stays.
 */
import type { BoardStore, TaskChanges } from './boards.js';

const core = 'https://atomicdata.dev/properties/';
const task = 'https://atomicdata.dev/task/v1/';

const NAME = core + 'name';
const SORT_ORDER = core + 'sortOrder';
const STATUS = task + 'status';
const DONE = task + 'done';
const TODO = task + 'todo';
const COMPLETED_AT = task + 'completed-at';
const REPEAT = task + 'repeat';
const BODY = task + 'body';
const DUE_DATE = task + 'due-date';

/** The parts used here of a resource in an Atomic app. */
export interface AtomicResource {
  subject: string;
  title: string;
  get(property: string): unknown;
  set(property: string, value: unknown): unknown;
  remove(property: string): unknown;
  save(): Promise<unknown>;
  destroy(): Promise<unknown>;
}

/** The parts used here of the `store` of an Atomic app. */
export interface AtomicStore {
  getResource(subject: string): Promise<AtomicResource>;
  getMany(
    subjects: string[],
  ): Promise<(AtomicResource | { subject: string; error: unknown })[]>;
  getRows(of: { table: string; rowClass: string }): Promise<AtomicResource[]>;
  newResource(options: {
    parent: string;
    isA: string[];
    propVals: Record<string, unknown>;
  }): Promise<AtomicResource>;
}

type Workflow = { property: string; todo: string; done: string };

/** `did:ad:` is the older way to write `atomic:`. */
const canonical = (subject: unknown): string =>
  String(subject).replace(/^did:ad:/, 'atomic:');
const same = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);
const listOf = (value: unknown): string[] =>
  [value ?? []].flat().filter((item) => typeof item === 'string');
const textOf = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

/**
 * How far before the first or after the last card to go, in milliseconds. The
 * time a row was made can be a few milliseconds off until Atomic reloads it.
 */
const STEP = 1000;

/**
 * The place of a card in its column: a number between its neighbours, or else
 * the time it was made. Without either it was made just now, by another app:
 * a server only tells the time later on.
 */
function sortKey(row: AtomicResource): number {
  const key = row.get(SORT_ORDER) ?? row.get(core + 'createdAt');
  return typeof key === 'number' ? key : Date.now();
}

const pad = (part: number): string => String(part).padStart(2, '0');
const dayOf = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Names the day, week, month, quarter or year that a time is in. */
function periodOf(interval: string, time: number): string {
  const date = new Date(time);
  const month = date.getMonth();
  switch (interval) {
    case 'weekly':
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      return dayOf(date);
    case 'monthly':
      return dayOf(date).slice(0, 7);
    case 'quarterly':
      return `${date.getFullYear()}-${Math.floor(month / 3)}`;
    case 'yearly':
      return String(date.getFullYear());
    default:
      return dayOf(date);
  }
}

/** The day that is one interval after a time, or the last day of its month. */
function nextOf(interval: string, time: number): string {
  const date = new Date(time);
  if (interval === 'daily' || interval === 'weekly') {
    date.setDate(date.getDate() + (interval === 'daily' ? 1 : 7));
  } else {
    const day = date.getDate();
    const months = { monthly: 1, quarterly: 3, yearly: 12 }[interval] ?? 0;
    date.setMonth(date.getMonth() + months + 1, 0);
    date.setDate(Math.min(day, date.getDate()));
  }
  return dayOf(date);
}

/**
 * Whether a task is done. A task status decides when there is one, and else
 * the time of completion. A repeating task is done until its next period, or
 * until an interval has passed when it repeats after the last time.
 */
function isDone(row: AtomicResource): boolean {
  const status = listOf(row.get(STATUS));
  const completedAt = row.get(COMPLETED_AT);
  const done = status.length
    ? status.includes(DONE)
    : completedAt !== undefined && completedAt !== null;
  const [repeat] = listOf(row.get(REPEAT));
  if (!done || !repeat) return done;
  if (typeof completedAt !== 'number') return false;
  const interval = repeat.slice(task.length);
  const log = [row.get(task + 'routine-log') ?? []].flat() as {
    kind?: string;
    from?: string;
  }[];
  const plan = log.filter(({ kind }) => kind === 'plan').pop();
  return plan?.from === 'last'
    ? dayOf(new Date()) < nextOf(interval, completedAt)
    : periodOf(interval, completedAt) === periodOf(interval, Date.now());
}

export function atomicBoard({
  store,
  table,
  rowClass,
  groupBy,
}: {
  /** The `store` that Atomic gives to an app. */
  store: AtomicStore;
  /** The table and the class of its rows, as `store.getData()` has them. */
  table: string;
  rowClass: string;
  /** The select column to use. By default the one of the table's own board. */
  groupBy?: string;
}): BoardStore {
  async function readAll(subjects: string[]): Promise<AtomicResource[]> {
    const batches: string[][] = [];
    // The host reads at most 100 at a time.
    for (let at = 0; at < subjects.length; at += 100) {
      batches.push(subjects.slice(at, at + 100));
    }
    const read = await Promise.all(batches.map((some) => store.getMany(some)));
    return read
      .flat()
      .filter((item): item is AtomicResource => !('error' in item));
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  async function load() {
    const [tableResource, cls, unsorted] = await Promise.all([
      store.getResource(table),
      store.getResource(rowClass),
      store.getRows({ table, rowClass }),
    ]);
    const [fields, views] = await Promise.all([
      readAll(
        ['requires', 'recommends'].flatMap((key) =>
          listOf(cls.get(core + key)),
        ),
      ),
      groupBy ? [] : readAll(listOf(tableResource.get(core + 'table-views'))),
    ]);
    const selects = fields.filter(
      (field) =>
        field.get(core + 'classtype') === 'https://atomicdata.dev/classes/Tag',
    );
    const wanted =
      groupBy ??
      views
        .find((view) => view.get(core + 'view-kind') === 'kanban')
        ?.get(core + 'view-group-by');
    const select =
      selects.find((field) => same(field.subject, wanted)) ??
      (groupBy ? undefined : selects[0]);
    if (!select) {
      throw new Error('This table has no column with options for a board');
    }
    const property = select.subject;

    // A table keeps the options, and its own names for them, on its row class.
    const entry = (name: string, key: string): unknown =>
      Object.entries(cls.get(core + name) ?? {}).find(([own]) =>
        same(own, key),
      )?.[1];
    const optionsOf = (field: AtomicResource): string[] =>
      listOf(
        (entry('constraints', field.subject) as { enum?: string[] })?.enum ??
          field.get(core + 'allowsOnly'),
      );
    const options = optionsOf(select);
    const tags = await readAll(options);

    const [status, todo, doing, done] = ['status-property']
      .concat('todo-status', 'doing-status', 'done-status')
      .map((role) => textOf(tableResource.get(task + role)));
    // Atomic only follows a workflow once all of its roles are chosen.
    const workflow: Workflow | undefined =
      status && todo && doing && done
        ? { property: status, todo, done }
        : undefined;

    const columnOf = (row: AtomicResource): string | undefined => {
      const values = listOf(row.get(property));
      const value = values.find((one) => options.some((own) => same(own, one)));
      return options.find((option) => same(option, value));
    };
    const rank = (row: AtomicResource): number =>
      options.indexOf(columnOf(row)) + 1 || options.length + 1;

    return {
      title: tableResource.title,
      defaults: (tableResource.get(core + 'table-row-defaults') ??
        {}) as Record<string, unknown>,
      hasField: (subject: string) =>
        fields.some((field) => same(field.subject, subject)),
      property,
      // A table can give the task status its own options instead of the shared
      // ones. Atomic then counts none of them as done.
      canComplete: selects.every(
        (field) => field.subject !== STATUS || optionsOf(field).includes(DONE),
      ),
      workflow,
      columnOf,
      /** The column that completes a task, if the board has one. */
      closed:
        property === STATUS
          ? options.find((option) => option === DONE)
          : same(workflow?.property, property)
            ? workflow.done
            : undefined,
      columns: options.map((id) => ({
        id,
        title:
          (entry('option-overrides', id) as { name?: string })?.name ??
          tags.find((tag) => same(tag.subject, id))?.title ??
          id,
      })),
      rows: [...unsorted].sort(
        (a, b) => rank(a) - rank(b) || sortKey(a) - sortKey(b),
      ),
    };
  }
  type Loaded = Awaited<ReturnType<typeof load>>;

  function find({ rows }: Loaded, id: string): AtomicResource {
    const row = rows.find((item) => same(item.subject, id));
    if (!row) throw new Error('This task is no longer on the board: ' + id);
    return row;
  }

  /** The column as the table writes it. */
  function columnIn({ columns }: Loaded, id: string): string {
    const column = columns.find((item) => same(item.id, id));
    if (!column) throw new Error('This board has no such column: ' + id);
    return column.id;
  }

  function checkCompletable({ canComplete }: Loaded): void {
    if (!canComplete) {
      throw new Error(
        'Atomic has no way to mark tasks as done in a table with its own statuses',
      );
    }
  }

  /** Completes or reopens a task in all the places where Atomic keeps that. */
  function complete(row: AtomicResource, done: boolean, board: Loaded): void {
    if (listOf(row.get(REPEAT)).length) {
      // Atomic logs each time it was done, which an app can't add to safely.
      throw new Error('Check off or reopen a repeating task in Atomic itself');
    }
    checkCompletable(board);
    const { workflow } = board;
    if (workflow) {
      const inDone = listOf(row.get(workflow.property)).some((value) =>
        same(value, workflow.done),
      );
      if (inDone !== done) {
        row.set(workflow.property, [done ? workflow.done : workflow.todo]);
      }
    }
    const status = listOf(row.get(STATUS));
    if (
      (status.length || board.property === STATUS) &&
      status.includes(DONE) !== done
    ) {
      row.set(STATUS, [done ? DONE : TODO]);
    }
    if (!done) row.remove(COMPLETED_AT);
    else if (typeof row.get(COMPLETED_AT) !== 'number') {
      row.set(COMPLETED_AT, Date.now());
    }
  }

  function descriptionOf(row: AtomicResource, { hasField }: Loaded): string {
    const other = core + 'description';
    if (row.get(BODY) !== undefined) return BODY;
    if (row.get(other) !== undefined) return other;
    return hasField(other) && !hasField(BODY) ? other : BODY;
  }

  function checkDate(date: string | undefined): string | undefined {
    if (date !== undefined && !/^\d{4}-\d\d-\d\d$/.test(date)) {
      throw new Error('A due date in Atomic is a day, like 2027-01-31');
    }
    return date;
  }

  function setOrRemove(
    row: AtomicResource,
    property: string,
    value: unknown,
  ): void {
    if (value === undefined) row.remove(property);
    else row.set(property, value);
  }

  function apply(
    row: AtomicResource,
    changes: TaskChanges,
    board: Loaded,
  ): void {
    if (changes.title !== undefined) row.set(NAME, changes.title);
    if ('description' in changes) {
      setOrRemove(row, descriptionOf(row, board), changes.description);
    }
    if ('dueDate' in changes) {
      setOrRemove(row, DUE_DATE, checkDate(changes.dueDate));
    }
    if (changes.done !== undefined && changes.done !== isDone(row)) {
      complete(row, changes.done, board);
    }
  }

  /** Gives a card a place, and moves on the ones after it if there is no room. */
  async function place(
    row: AtomicResource,
    column: string | undefined,
    before: string | undefined,
    { rows, columnOf }: Loaded,
  ): Promise<void> {
    const others = rows.filter(
      (item) => item !== row && same(columnOf(item), column),
    );
    const at = before
      ? others.findIndex((item) => same(item.subject, before))
      : -1;
    const next = at < 0 ? [] : others.slice(at);
    const previous = at < 0 ? others.at(-1) : others[at - 1];

    let key = Date.now();
    if (previous && next.length)
      key = (sortKey(previous) + sortKey(next[0])) / 2;
    else if (previous) key = sortKey(previous) + STEP;
    else if (next.length) key = sortKey(next[0]) - STEP;
    if (previous && key <= sortKey(previous)) key = sortKey(previous) + 1;
    row.set(SORT_ORDER, key);

    for (const item of next) {
      if (sortKey(item) > key) break;
      key += 1;
      item.set(SORT_ORDER, key);
      await item.save();
    }
  }

  const board: BoardStore = {
    async read() {
      const loaded = await load();
      return {
        title: loaded.title,
        ordered: true,
        columns: loaded.columns.map((column) =>
          loaded.closed
            ? { ...column, closed: same(column.id, loaded.closed) }
            : column,
        ),
        tasks: loaded.rows.map((row) => ({
          id: row.subject,
          title: textOf(row.get(NAME)) ?? '',
          column: loaded.columnOf(row),
          done: isDone(row),
          description: textOf(row.get(descriptionOf(row, loaded))),
          dueDate: textOf(row.get(DUE_DATE)),
        })),
      };
    },

    async addTask({ column, title, description, dueDate, done }) {
      const loaded = await load();
      const { property, columns, defaults, closed } = loaded;
      const other = core + 'description';
      const body =
        loaded.hasField(other) && !loaded.hasField(BODY) ? other : BODY;
      // The first defaults are those that Atomic gives to each new row.
      const propVals: Record<string, unknown> = { ...defaults, [NAME]: title };
      if (description !== undefined) propVals[body] = description;
      if (dueDate !== undefined) propVals[DUE_DATE] = checkDate(dueDate);
      const [preset] = listOf(defaults[property]);
      const target = column
        ? columnIn(loaded, column)
        : (columns.find(({ id }) => same(id, preset)) ?? columns[0])?.id;
      if (target) propVals[property] = [target];
      if (
        done !== undefined &&
        column &&
        closed &&
        same(column, closed) !== done
      ) {
        throw new Error('The column says whether this task is done');
      }

      const last = loaded.rows
        .filter((row) => same(loaded.columnOf(row), target))
        .at(-1);
      // Without a place a row is sorted by the time it was made, but a server
      // only tells that later on.
      propVals[SORT_ORDER] = Math.max(Date.now(), last ? sortKey(last) + 1 : 0);
      if (done ?? (closed && same(target, closed))) {
        checkCompletable(loaded);
        const { workflow } = loaded;
        propVals[COMPLETED_AT] = Date.now();
        if (workflow) propVals[workflow.property] = [workflow.done];
        if (property === STATUS || propVals[STATUS]) propVals[STATUS] = [DONE];
      }
      const row = await store.newResource({
        parent: table,
        isA: [rowClass],
        propVals,
      });
      return row.subject;
    },

    async updateTask(id, changes) {
      const loaded = await load();
      const row = find(loaded, id);
      apply(row, changes, loaded);
      await row.save();
    },

    async moveTask(id, { column, before }) {
      const loaded = await load();
      const row = find(loaded, id);
      if (before && same(before, id)) return row.subject;
      const { closed, columnOf, property } = loaded;
      const from = columnOf(row);
      const target = column ? columnIn(loaded, column) : from;
      await place(row, target, before, loaded);
      if (target && !same(from, target)) {
        const [was, is] = [from, target].map((one) => same(one, closed));
        if (closed && was !== is) complete(row, is, loaded);
        row.set(property, [target]);
      }
      await row.save();
      return row.subject;
    },

    async removeTask(id) {
      await find(await load(), id).destroy();
    },
  };
  return board;
}
