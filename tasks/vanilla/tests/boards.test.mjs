import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'javascript-solid-server/src/server.js';
import { BoardConflict, openBoard } from '../build/src/main.js';

let server, data, base, root, count = 0;
before(async () => {
  data = await mkdtemp(join(tmpdir(), 'boards-'));
  server = createServer({ root: data, public: true, conneg: true, logger: false, writeRateLimit: 0 });
  await server.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${server.server.address().port}/`;
});
after(async () => {
  await server.close();
  await rm(data, { recursive: true });
});
beforeEach(() => { root = `${base}t${++count}/`; });

const summary = board => board.columns.map(({ id, title }) => [
  title, ...board.tasks.filter(task => task.column === id).map(task => task.title + (task.done ? ' (done)' : '')),
]);
const json = async url => (await fetch(url)).json();
const putJson = (url, doc) => fetch(url, {
  method: 'PUT', headers: { 'Content-Type': 'application/ld+json' }, body: JSON.stringify(doc),
});

async function kanban() {
  const board = await openBoard(root, fetch);
  const todo = await board.addColumn('To do');
  const doing = await board.addColumn('Doing');
  const first = await board.addTask({ title: 'First', column: todo, description: 'Notes', dueDate: '2027-01-15' });
  const second = await board.addTask({ title: 'Second', column: todo });
  const third = await board.addTask({ title: 'Third', column: doing });
  return { board, todo, doing, first, second, third };
}

test('Solid Kanban: builds, orders and changes a board', async () => {
  const empty = await openBoard(root, fetch);
  assert.deepEqual(await empty.read(), { ordered: true, columns: [], tasks: [] });
  const { board, doing, first, third } = await kanban();
  assert.deepEqual(summary(await board.read()), [['Doing', 'Third'], ['To do', 'First', 'Second']]);

  const moved = await board.moveTask(first, { column: doing, before: third });
  assert.equal(moved, doing + new URL(first).hash);
  await board.updateTask(moved, { title: 'Renamed', done: true });
  assert.deepEqual(summary(await board.read()), [['Doing', 'Renamed (done)', 'Third'], ['To do', 'Second']]);
  const [task] = (await board.read()).tasks;
  assert.equal(task.description, 'Notes');
  assert.equal(task.dueDate, '2027-01-15');

  await board.moveTask(moved, {});
  await board.updateTask(moved, { done: false, description: undefined });
  assert.deepEqual(summary(await board.read())[0], ['Doing', 'Third', 'Renamed']);
  assert.equal((await board.read()).tasks[1].description, undefined);
  await board.removeTask(moved);
  assert.deepEqual(summary(await board.read())[0], ['Doing', 'Third']);
});

test('Solid Kanban: moving to a column called Done does not complete a task', async () => {
  const { board, first } = await kanban();
  const done = await board.addColumn('Done');
  await board.moveTask(first, { column: done });
  assert.deepEqual(summary(await board.read())[1], ['Done', 'First']);
});

test('Solid Kanban: writes what the apps look for and keeps what it does not know', async () => {
  const { board, todo, doing, first } = await kanban();
  const doc = await json(todo);
  doc.pilot = { nested: [1, 2] };
  doc.issue[0]['https://example.org/colour'] = 'red';
  await putJson(todo, doc);
  await board.updateTask(first, { title: 'Changed' });
  await board.moveTask(first, { column: doing });
  assert.deepEqual((await json(todo)).pilot, { nested: [1, 2] });
  const card = (await json(doing)).issue[1];
  assert.equal(card['https://example.org/colour'], 'red');
  assert.equal(card['@type'], 'Vtodo');
  assert.equal(card.summary, 'Changed');
  assert.equal(card.status, 'NEEDS-ACTION');
});

test('Solid Kanban: a move that stops halfway leaves one card, which can be used', async () => {
  const { todo, doing, first } = await kanban();
  const failing = await openBoard(root, (url, init) =>
    init?.method === 'PUT' && url === todo ? Promise.resolve(new Response(null, { status: 500 })) : fetch(url, init));
  await assert.rejects(failing.moveTask(first, { column: doing }), /HTTP 500/);
  assert.equal((await json(todo)).issue.length, 2);
  assert.equal((await json(doing)).issue.length, 2);

  const board = await openBoard(root, fetch);
  assert.deepEqual(summary(await board.read()), [['Doing', 'Third', 'First'], ['To do', 'Second']]);
  await board.removeTask(doing + new URL(first).hash);
  assert.deepEqual(summary(await board.read()), [['Doing', 'Third'], ['To do', 'Second']]);
  assert.equal((await json(todo)).issue.length, 1);
});

test('Solid Kanban: keeps both changes of people who save at the same time', async () => {
  const { board, todo, first } = await kanban();
  let interfered = false;
  const slow = await openBoard(root, async (url, init) => {
    if (init?.method === 'PUT' && !interfered) {
      interfered = true;
      await board.addTask({ title: 'Meanwhile', column: todo });
    }
    return fetch(url, init);
  });
  await slow.updateTask(first, { title: 'Mine' });
  assert.deepEqual(summary(await board.read())[1], ['To do', 'Mine', 'Second', 'Meanwhile']);
});

test('Solid Kanban: does not throw away a change someone made during a move', async () => {
  const { board, todo, doing, first } = await kanban();
  const doc = await json(todo);
  let changed = false;
  const other = await openBoard(root, async (url, init) => {
    if (init?.method === 'PUT' && url === doing && !changed) {
      changed = true;
      doc.issue[0].summary = 'Changed elsewhere';
      await putJson(todo, doc);
    }
    return fetch(url, init);
  });
  await assert.rejects(other.moveTask(first, { column: doing }), BoardConflict);
  assert.ok((await board.read()).tasks.some(task => task.title === 'Changed elsewhere'));
});

test('Solid Kanban: different cards with the same identifier stay apart', async () => {
  const { board, todo, doing } = await kanban();
  const card = (summary, created) => ({ '@id': '#Iss1', '@type': 'Vtodo', summary, status: 'NEEDS-ACTION', created });
  for (const [url, item] of [[todo, card('One', '2026-01-01')], [doing, card('Other', '2026-01-02')]]) {
    await putJson(url, { ...(await json(url)), issue: item });
  }
  assert.deepEqual(summary(await board.read()), [['Doing', 'Other'], ['To do', 'One']]);
  const moved = await board.moveTask(todo + '#Iss1', { column: doing });
  assert.notEqual(moved, doing + '#Iss1');
  assert.deepEqual(summary(await board.read()), [['Doing', 'Other', 'One'], ['To do']]);
});

test('Solid Kanban: a card moves into the words of a column with another context', async () => {
  const { board, todo, first } = await kanban();
  const other = root + 'other.jsonld';
  await putJson(other, {
    '@context': { c: 'http://www.w3.org/2002/12/cal/ical#', flow: 'http://www.w3.org/2005/01/wf/flow#', dcterms: 'http://purl.org/dc/terms/' },
    '@id': '#this', '@type': 'flow:Tracker', 'dcterms:title': 'Other words',
  });
  const moved = await board.moveTask(first, { column: other });
  const [card] = (await json(other))['flow:issue'];
  assert.equal(card['c:summary'], 'First');
  assert.deepEqual([card['@type']].flat(), ['c:Vtodo']);
  assert.equal(await board.moveTask(moved, { column: todo }), first);
  assert.equal((await json(todo)).issue[1].summary, 'First');
});

test('Solid Kanban: refuses to save when the server cannot tell versions apart', async () => {
  const { first } = await kanban();
  const board = await openBoard(root, async (url, init) => {
    const response = await fetch(url, init);
    const headers = new Headers(response.headers);
    headers.delete('ETag');
    return new Response(response.body, { status: response.status, headers });
  });
  await assert.rejects(board.updateTask(first, { title: 'x' }), /ETag/);
});

async function solidOs() {
  const put = (name, body) => fetch(root + name, { method: 'PUT', headers: { 'Content-Type': 'text/turtle' }, body: `
    @prefix wf: <http://www.w3.org/2005/01/wf/flow#>. @prefix s: <http://www.w3.org/2000/01/rdf-schema#>.
    @prefix owl: <http://www.w3.org/2002/07/owl#>. @prefix ui: <http://www.w3.org/ns/ui#>.
    @prefix dc: <http://purl.org/dc/elements/1.1/>. @prefix sioc: <http://rdfs.org/sioc/ns#>. ${body}` });
  await put('index.ttl', `
    <#this> a wf:Tracker; dc:title "Work"; wf:issueClass <#Work>; wf:initialState <#Todo>; wf:stateStore <state.ttl>.
    <#Work> s:subClassOf wf:Task; owl:disjointUnionOf (<#Shipped> <#Todo> <#Doing>).
    <#Todo> s:subClassOf <#Work>, wf:Open; s:label "To do"; ui:sortOrder 10.
    <#Doing> s:subClassOf <#Work>, wf:Open; s:label "Doing"; ui:sortOrder 20.
    <#Shipped> s:subClassOf <#Work>, wf:Closed; s:label "Shipped"; ui:sortOrder 30.`);
  await put('state.ttl', `
    <#Iss1> a <index.ttl#Todo>, wf:Open; wf:tracker <index.ttl#this>; dc:title "Een"@nl; wf:message <#Msg1>;
      <https://example.org/colour> "red".
    <#Msg1> sioc:content "A comment".`);
  return openBoard(root + 'index.ttl#this', fetch);
}

test('SolidOS: the states are the columns, and say what is done', async () => {
  const board = await solidOs();
  const [todo, doing, shipped] = (await board.read()).columns;
  assert.deepEqual([todo.closed, doing.closed, shipped.closed], [false, false, true]);
  const id = root + 'state.ttl#Iss1';
  assert.equal(await board.moveTask(id, { column: doing.id }), id);
  const added = await board.addTask({ title: 'Say "hi"\\\n', description: 'x' });
  assert.deepEqual(summary(await board.read()), [['To do', 'Say "hi"\\\n'], ['Doing', 'Een'], ['Shipped']]);
  await board.updateTask(id, { title: 'One', done: true });
  await board.updateTask(added, { description: undefined });
  assert.deepEqual(summary(await board.read()), [['To do', 'Say "hi"\\\n'], ['Doing'], ['Shipped', 'One (done)']]);

  const turtle = await (await fetch(root + 'state.ttl', { headers: { Accept: 'text/turtle' } })).text();
  assert.match(turtle, /red/);
  assert.match(turtle, /Closed/);
  assert.doesNotMatch(turtle, /Open/);
  await board.updateTask(id, { done: false });
  assert.deepEqual(summary(await board.read())[0], ['To do', 'One', 'Say "hi"\\\n']);
});

test('SolidOS: saves several changes at once and removes a task with its comments', async () => {
  const board = await solidOs();
  await Promise.all(['a', 'b', 'c'].map(title => board.addTask({ title })));
  assert.equal((await board.read()).tasks.length, 4);
  await board.removeTask(root + 'state.ttl#Iss1');
  assert.equal((await board.read()).tasks.length, 3);
  const turtle = await (await fetch(root + 'state.ttl', { headers: { Accept: 'text/turtle' } })).text();
  assert.doesNotMatch(turtle, /A comment|red/);
});

test('SolidOS: refuses what the format cannot hold', async () => {
  const board = await solidOs();
  const [, , shipped] = (await board.read()).columns;
  await assert.rejects(board.addTask({ title: 'x', dueDate: '2027-01-01' }), /Due dates/);
  await assert.rejects(board.addTask({ title: 'x', column: shipped.id, done: false }), /column says/);
  await assert.rejects(board.moveTask(root + 'state.ttl#Iss1', { column: 'https://example.org/none' }), /no such state/);
  assert.equal(board.addColumn, undefined);
});
