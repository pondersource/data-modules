import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandJsonLd } from '../build/src/expand.js';
import { addIssue, fetchContainer, fetchTracker } from '../build/src/tasks.js';

const wf = 'http://www.w3.org/2005/01/wf/flow#';
const dc = 'http://purl.org/dc/elements/1.1/';
const rdfs = 'http://www.w3.org/2000/01/rdf-schema#';
const owl = 'http://www.w3.org/2002/07/owl#';
const ui = 'http://www.w3.org/ns/ui#';

const serve = documents => async url =>
  url in documents
    ? new Response(JSON.stringify(documents[url]))
    : new Response(null, { status: 404 });

// What https://github.com/solid-apps/kanban writes for one column.
const column = {
  '@context': {
    ical: 'http://www.w3.org/2002/12/cal/ical#', wf, dct: 'http://purl.org/dc/terms/',
    summary: 'ical:summary', status: 'ical:status', created: 'dct:created', modified: 'ical:lastModified',
    title: 'dct:title', initialState: 'wf:initialState', issue: 'wf:issue', Tracker: 'wf:Tracker', Vtodo: 'ical:Vtodo',
  },
  '@id': '#this',
  '@type': 'Tracker',
  title: 'Doing',
  created: '2026-12-28T09:00:00.000Z',
  initialState: 'NEEDS-ACTION',
  issue: [
    { '@id': '#Iss1', '@type': 'Vtodo', summary: 'Open card', status: 'NEEDS-ACTION', created: '2026-12-28T09:00:00.000Z' },
    { '@id': '#Iss2', '@type': 'Vtodo', summary: 'Finished card', status: 'COMPLETED', created: '2026-12-28T09:00:00.000Z' },
  ],
};
const columnUrl = 'https://pod.example/public/tracker/doing-data.jsonld';

test('reads a Solid Kanban column with its cards and which are done', async () => {
  const { tracker, issues } = await fetchTracker(columnUrl + '#this', serve({ [columnUrl + '#this']: column }));
  assert.equal(tracker.title, 'Doing');
  assert.equal(tracker.embedded, true);
  assert.deepEqual(
    Object.values(issues).map(({ uri, title, completed }) => [uri, title, completed]),
    [[columnUrl + '#Iss1', 'Open card', false], [columnUrl + '#Iss2', 'Finished card', true]],
  );
});

test('reads the cards of every Solid Kanban column in a container', async () => {
  const root = 'https://pod.example/public/tracker/';
  const { issues } = await fetchContainer(root, serve({
    [root]: { '@context': { ldp: 'http://www.w3.org/ns/ldp#' }, '@id': root, 'ldp:contains': [{ '@id': columnUrl }] },
    [columnUrl]: column,
  }));
  assert.equal(Object.keys(issues).length, 2);
  assert.equal(issues[columnUrl + '#Iss2'].completed, true);
});

test('does not write a SolidOS issue into a Solid Kanban column', async () => {
  const state = await fetchTracker(columnUrl, serve({ [columnUrl]: column }));
  await assert.rejects(addIssue(state, { title: 'x', description: '' }, () => assert.fail('must not write')), /iCalendar/);
});

const index = 'https://pod.example/tasks/index.ttl';
const store = 'https://pod.example/tasks/state.ttl';
const id = value => [{ '@id': value }];
const text = value => [{ '@value': value }];
const state = (name, label, parent, order) => ({
  '@id': index + name, [rdfs + 'label']: text(label), [rdfs + 'subClassOf']: [...id(parent), ...id(index + '#Work')],
  [ui + 'sortOrder']: text(order),
});
const tracker = {
  '@id': index + '#this', '@type': [wf + 'Tracker'], [dc + 'title']: text('Work'),
  [wf + 'issueClass']: id(index + '#Work'), [wf + 'initialState']: id(index + '#Todo'),
  [wf + 'stateStore']: id(store), [wf + 'assigneeClass']: id('http://xmlns.com/foaf/0.1/Person'),
};
const states = [
  state('#Shipped', 'Shipped', wf + 'Closed', '30'),
  state('#Todo', 'To do', wf + 'Open', '10'),
  state('#Doing', 'Doing', wf + 'Open', '20'),
];
const issue = (name, types) => ({
  '@id': store + name, '@type': types, [wf + 'tracker']: id(index + '#this'), [dc + 'title']: text('Card ' + name),
});

for (const [form, union] of [
  ['an @list', { [owl + 'disjointUnionOf']: [{ '@list': ['#Shipped', '#Todo', '#Doing'].map(name => ({ '@id': index + name })) }] }],
  ['first/rest nodes', { [owl + 'disjointUnionOf']: id('_:a') }],
]) test('reads a SolidOS tracker with its own states, listed as ' + form, async () => {
  const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
  const cells = ['#Shipped', '#Todo', '#Doing'].map((name, i) => ({
    '@id': '_:' + 'abc'[i], [rdf + 'first']: id(index + name), [rdf + 'rest']: id(i === 2 ? rdf + 'nil' : '_:' + 'abc'[i + 1]),
  }));
  const result = await fetchTracker(index + '#this', serve({
    [index + '#this']: [{ '@id': index + '#Work', ...union }, ...cells, ...states, tracker],
    [store]: [
      issue('#1', [index + '#Doing', wf + 'Open']),
      issue('#2', [index + '#Shipped']),
      { '@id': store + '#something', '@type': ['https://example.org/Unknown'] },
    ],
  }));
  assert.deepEqual(result.tracker.states, [
    { uri: index + '#Todo', label: 'To do', closed: false },
    { uri: index + '#Doing', label: 'Doing', closed: false },
    { uri: index + '#Shipped', label: 'Shipped', closed: true },
  ]);
  assert.deepEqual(
    Object.values(result.issues).map(({ title, state, completed }) => [title, state, completed]),
    [['Card #1', index + '#Doing', false], ['Card #2', index + '#Shipped', true]],
  );
});

test('reads a tracker that the server only has as Turtle, or describes in parts', async () => {
  const turtle = body => new Response(body, { headers: { 'Content-Type': 'text/turtle; charset=utf-8' } });
  const parts = states.flatMap(({ '@id': name, ...rest }) => Object.entries(rest).map(([key, value]) => ({ '@id': name, [key]: value })));
  const union = { '@id': index + '#Work', [owl + 'disjointUnionOf']: [{ '@list': states.map(node => ({ '@id': node['@id'] })) }] };
  const result = await fetchTracker(index + '#this', async url => url === store
    ? turtle(`<#1> a <index.ttl#Shipped>; <${wf}tracker> <index.ttl#this>; <${dc}title> "Een"@nl.`)
    : new Response(JSON.stringify([union, ...parts, tracker])));
  assert.deepEqual(result.tracker.states.map(({ label }) => label), ['To do', 'Doing', 'Shipped']);
  assert.equal(result.issues[store + '#1'].title, 'Een');
  assert.equal(result.issues[store + '#1'].completed, true);
});

test('keeps reading trackers with the standard Open and Closed states', async () => {
  const result = await fetchTracker(index + '#this', serve({
    [index + '#this']: [{ ...tracker, [wf + 'issueClass']: id(wf + 'Task') }],
    [store]: [issue('#1', [wf + 'Open']), issue('#2', [wf + 'Closed'])],
  }));
  assert.equal(result.tracker.issueClass, 'Task');
  assert.deepEqual(Object.values(result.issues).map(({ completed }) => completed), [false, true]);
});

test('reports a tracker that cannot be read or is not one', async () => {
  await assert.rejects(fetchTracker(index, serve({})), /HTTP 404/);
  await assert.rejects(fetchTracker(index, serve({ [index]: [{ '@id': index, '@type': [wf + 'Task'] }] })), /No tracker/);
});

test('expands typed terms, languages and nested nodes, and refuses what it cannot follow', () => {
  const base = 'https://pod.example/a.jsonld';
  const context = { ex: 'https://example.org/', when: { '@id': 'ex:when', '@type': 'ex:date' }, link: { '@id': 'ex:link', '@type': '@id' } };
  assert.deepEqual(
    expandJsonLd({ '@context': context, '@id': '#a', when: '2026', link: '#b', 'ex:name': { '@value': 'taak', '@language': 'nl' }, ignored: 1 }, base),
    [{
      '@id': base + '#a',
      'https://example.org/when': [{ '@value': '2026', '@type': 'https://example.org/date' }],
      'https://example.org/link': [{ '@id': base + '#b' }],
      'https://example.org/name': [{ '@value': 'taak', '@language': 'nl' }],
    }],
  );
  assert.throws(() => expandJsonLd({ '@context': 'https://example.org/context' }, base), /Remote/);
  assert.throws(() => expandJsonLd({ '@context': { a: { '@id': 'ex:a', '@reverse': 'ex:b' } } }, base), /@reverse/);
});
