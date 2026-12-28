import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atomicBoard } from '../build/src/main.js';

const core = 'https://atomicdata.dev/properties/';
const task = 'https://atomicdata.dev/task/v1/';
const TAG = 'https://atomicdata.dev/classes/Tag';

/** Stands in for the `store` of an Atomic app: a read is a copy until saved. */
function fakeStore(resources) {
  const saved = new Map(Object.entries(resources));
  let created = 0;
  const open = subject => {
    if (!saved.has(subject)) throw new Error('Not found: ' + subject);
    const props = structuredClone(saved.get(subject));
    const changes = {};
    return {
      subject,
      title: props[core + 'name'] ?? subject,
      get: property => props[property],
      set(property, value) { props[property] = changes[property] = value; },
      remove(property) { delete props[property]; changes[property] = undefined; },
      async save() {
        const next = { ...saved.get(subject), ...changes };
        for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
        saved.set(subject, next);
      },
      async destroy() { saved.delete(subject); },
    };
  };
  return {
    saved,
    getResource: async subject => open(subject),
    getMany: async subjects => {
      assert.ok(subjects.length <= 100);
      return subjects.map(subject => saved.has(subject) ? open(subject) : { subject, error: 'Not found' });
    },
    getRows: async ({ table, rowClass }) => [...saved]
      .filter(([, props]) => props[core + 'parent'] === table && props[core + 'isA']?.includes(rowClass))
      .map(([subject]) => open(subject)),
    async newResource({ parent, isA, propVals }) {
      const subject = 'did:ad:new' + ++created;
      saved.set(subject, { ...propVals, [core + 'parent']: parent, [core + 'isA']: isA, [core + 'createdAt']: Date.now() });
      return open(subject);
    },
  };
}

/** A table with the options a, b and c in a select column of its own. */
function setUp({ table = {}, cls = {}, rows = {}, more = {} } = {}) {
  const name = title => ({ [core + 'name']: title });
  const store = fakeStore({
    'did:ad:table': { ...name('Work'), ...table },
    'did:ad:class': {
      [core + 'recommends']: ['did:ad:phase', core + 'name'],
      [core + 'constraints']: { 'atomic:phase': { enum: ['did:ad:a', 'did:ad:b', 'did:ad:c'], maxItems: 1 } },
      ...cls,
    },
    'did:ad:phase': { ...name('Phase'), [core + 'classtype']: TAG },
    [core + 'name']: name('Name'),
    'did:ad:a': name('A'), 'did:ad:b': name('B'), 'did:ad:c': name('C'),
    [task + 'status']: { ...name('Status'), [core + 'classtype']: TAG, [core + 'allowsOnly']: ['todo', 'doing', 'done'].map(tag => task + tag) },
    [task + 'todo']: name('Todo'), [task + 'doing']: name('Doing'), [task + 'done']: name('Done'),
    ...more,
    ...Object.fromEntries(Object.entries(rows).map(([id, props], index) => ['did:ad:' + id, {
      ...name(id), [core + 'parent']: 'did:ad:table', [core + 'isA']: ['did:ad:class'], [core + 'createdAt']: 1000 + index, ...props,
    }])),
  });
  const board = atomicBoard({ store, table: 'did:ad:table', rowClass: 'did:ad:class' });
  return { board, store, row: id => store.saved.get('did:ad:' + id) };
}
const at = phase => ({ 'did:ad:phase': ['did:ad:' + phase] });
const summary = ({ columns, tasks }) => columns.map(({ id, title }) => [
  title, ...tasks.filter(item => item.column === id).map(item => item.title + (item.done ? ' (done)' : '')),
]);
const statusBoard = { [core + 'recommends']: [task + 'status'] };
const mapped = {
  [task + 'status-property']: 'did:ad:phase', [task + 'todo-status']: 'did:ad:a',
  [task + 'doing-status']: 'did:ad:b', [task + 'done-status']: 'atomic:c',
};

test('Atomic: reads the options of a select column as columns, in order', async () => {
  const { board } = setUp({
    cls: { [core + 'option-overrides']: { 'atomic:b': { name: 'Bee' } } },
    rows: {
      one: { ...at('a'), [task + 'body']: 'Notes', [task + 'due-date']: '2027-01-15' },
      two: { ...at('a'), [core + 'sortOrder']: 5 },
      three: { 'did:ad:phase': ['atomic:b'], [task + 'completed-at']: 1 },
      four: {},
    },
  });
  const state = await board.read();
  assert.equal(state.title, 'Work');
  assert.deepEqual(summary(state), [['A', 'two', 'one'], ['Bee', 'three (done)'], ['C']]);
  assert.ok(state.columns.every(column => !('closed' in column)));
  const one = state.tasks.find(item => item.title === 'one');
  assert.deepEqual([one.description, one.dueDate], ['Notes', '2027-01-15']);
  assert.equal(state.tasks.at(-1).column, undefined);
  assert.equal(board.addColumn, undefined);
});

test('Atomic: uses the column of the board that people see', async () => {
  const { board } = setUp({
    table: { [core + 'table-views']: ['did:ad:grid', 'did:ad:view'] },
    cls: { [core + 'recommends']: ['did:ad:phase', task + 'status'] },
    more: {
      'did:ad:grid': { [core + 'view-kind']: 'calendar', [core + 'view-group-by']: 'did:ad:phase' },
      'did:ad:view': { [core + 'view-kind']: 'kanban', [core + 'view-group-by']: task + 'status' },
    },
  });
  assert.deepEqual(summary(await board.read()), [['Todo'], ['Doing'], ['Done']]);
});

test('Atomic: moves only the card, unless there is no room', async () => {
  const { board, row } = setUp({
    rows: { one: at('a'), two: at('a'), three: at('b'), same: { ...at('b'), [core + 'createdAt']: 1002 }, last: at('b') },
  });
  assert.equal(await board.moveTask('did:ad:two', { before: 'did:ad:one' }), 'did:ad:two');
  assert.deepEqual(summary(await board.read())[0], ['A', 'two', 'one']);
  assert.equal(row('one')[core + 'sortOrder'], undefined);

  // Two cards that were made at the same moment have no place in between.
  await board.moveTask('did:ad:two', { column: 'did:ad:b', before: 'did:ad:same' });
  assert.deepEqual(summary(await board.read()), [['A', 'one'], ['B', 'three', 'two', 'same', 'last'], ['C']]);
  await board.moveTask('atomic:two', { column: 'atomic:c' });
  assert.deepEqual(row('two')['did:ad:phase'], ['did:ad:c']);
  await assert.rejects(board.moveTask('did:ad:two', { column: 'did:ad:x' }), /no such column/);
});

test('Atomic: a column only completes a task when the table says so', async () => {
  const plain = setUp({ rows: { one: at('a') } });
  await plain.board.moveTask('did:ad:one', { column: 'did:ad:c' });
  assert.equal(plain.row('one')[task + 'completed-at'], undefined);
  await plain.board.updateTask('did:ad:one', { done: true });
  assert.deepEqual(summary(await plain.board.read())[2], ['C', 'one (done)']);
  assert.equal(plain.row('one')[task + 'status'], undefined);

  const { board, row } = setUp({ table: mapped, rows: { one: at('a') } });
  assert.deepEqual((await board.read()).columns.map(column => column.closed), [false, false, true]);
  await board.moveTask('did:ad:one', { column: 'did:ad:c' });
  assert.equal(typeof row('one')[task + 'completed-at'], 'number');
  await board.moveTask('did:ad:one', { column: 'did:ad:b' });
  assert.equal(row('one')[task + 'completed-at'], undefined);
  assert.deepEqual(summary(await board.read()), [['A'], ['B', 'one'], ['C']]);
  await board.updateTask('did:ad:one', { done: true });
  assert.deepEqual(summary(await board.read())[2], ['C', 'one (done)']);
  await board.updateTask('did:ad:one', { done: false });
  assert.deepEqual(summary(await board.read())[0], ['A', 'one']);
});

test('Atomic: a board of the shared task status keeps the time of completion', async () => {
  const { board, row } = setUp({
    cls: statusBoard,
    rows: { one: { [task + 'status']: [task + 'doing'] }, stale: { [task + 'status']: [task + 'todo'], [task + 'completed-at']: 1 } },
  });
  assert.deepEqual(summary(await board.read()), [['Todo', 'stale'], ['Doing', 'one'], ['Done']]);
  await board.updateTask('did:ad:one', { done: true });
  assert.deepEqual(row('one')[task + 'status'], [task + 'done']);
  assert.equal(typeof row('one')[task + 'completed-at'], 'number');
  await board.moveTask('did:ad:one', { column: task + 'doing' });
  assert.equal(row('one')[task + 'completed-at'], undefined);
  assert.deepEqual(summary(await board.read())[1], ['Doing', 'one']);
});

test('Atomic: does not mark tasks as done when the status has options of its own', async () => {
  // What Atomic makes when someone adds a board to a table without a select column.
  const { board, row } = setUp({
    cls: { ...statusBoard, [core + 'constraints']: { [task + 'status']: { enum: ['did:ad:a', 'did:ad:c'] } } },
    rows: { one: { [task + 'status']: ['did:ad:a'] } },
  });
  await board.moveTask('did:ad:one', { column: 'did:ad:c' });
  const state = await board.read();
  assert.deepEqual(summary(state), [['A'], ['C', 'one']]);
  assert.ok(state.columns.every(column => !('closed' in column)));
  await assert.rejects(board.updateTask('did:ad:one', { done: true }), /its own statuses/);
  await assert.rejects(board.addTask({ title: 'x', done: true }), /its own statuses/);
  assert.deepEqual(row('one')[task + 'status'], ['did:ad:c']);
});

test('Atomic: a new task gets the defaults of the table and goes last', async () => {
  const { board, store } = setUp({
    table: { ...mapped, [core + 'table-row-defaults']: { 'did:ad:phase': ['did:ad:b'], 'did:ad:priority': 'low' } },
    rows: { far: { ...at('b'), [core + 'sortOrder']: Date.now() + 1e6 } },
  });
  const id = await board.addTask({ title: 'New', description: 'x', dueDate: '2027-02-01' });
  assert.deepEqual(summary(await board.read())[1], ['B', 'far', 'New']);
  assert.equal(store.saved.get(id)['did:ad:priority'], 'low');
  await board.addTask({ title: 'Finished', done: true });
  assert.deepEqual(summary(await board.read())[2], ['C', 'Finished (done)']);
  await assert.rejects(board.addTask({ title: 'x', column: 'did:ad:a', done: true }), /column says/);
  await assert.rejects(board.updateTask(id, { dueDate: '2027-02-01T10:00:00Z' }), /is a day/);
  await board.updateTask(id, { title: 'Newer', description: undefined, dueDate: undefined });
  const [, newer] = (await board.read()).tasks;
  assert.deepEqual([newer.title, newer.description, newer.dueDate], ['Newer', undefined, undefined]);
  await board.removeTask(id);
  await assert.rejects(board.updateTask(id, { title: 'x' }), /no longer on the board/);
});

test('Atomic: a repeating task is done until it is due again', async () => {
  const day = 24 * 60 * 60 * 1000;
  const done = ago => ({ ...at('a'), [task + 'completed-at']: Date.now() - ago });
  const log = [{ kind: 'plan', from: 'last' }];
  const { board } = setUp({
    table: mapped,
    rows: {
      now: { ...done(0), [task + 'repeat']: [task + 'weekly'] },
      before: { ...done(8 * day), [task + 'repeat']: [task + 'weekly'] },
      last: { ...done(6 * day), [task + 'repeat']: [task + 'weekly'], [task + 'routine-log']: log },
      due: { ...done(40 * day), [task + 'repeat']: [task + 'monthly'], [task + 'routine-log']: log },
    },
  });
  assert.deepEqual(summary(await board.read())[0], ['A', 'now (done)', 'before', 'last (done)', 'due']);
  await assert.rejects(board.updateTask('did:ad:due', { done: true }), /repeating/);
  await assert.rejects(board.moveTask('did:ad:due', { column: 'did:ad:c' }), /repeating/);
  await board.moveTask('did:ad:due', { column: 'did:ad:b' });
  assert.deepEqual(summary(await board.read())[1], ['B', 'due']);
});

test('Atomic: a table without a select column is not a board', async () => {
  const { board } = setUp({ cls: { [core + 'recommends']: [core + 'name'] } });
  await assert.rejects(board.read(), /no column with options/);
});
