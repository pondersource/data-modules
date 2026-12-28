## Tasks Data Module

To use this Solid Data Module you need an authenticated fetch function. In Node.JS, when working against a CSS or Pivot server such as solidcommnunity.net, you can use [css-authn](https://www.npmjs.com/package/css-authn#usage) for this. In the browser, you can use [Inrupt Solid Client](https://docs.inrupt.com/developer-tools/javascript/client-libraries/authentication/).

Data schemas supported:
* Solid OS Issue Pane (using `index.ttl#this` and `state.ttl`)
  with the standard Open and Closed states or a tracker's own states
* [Solid Tasks](https://github.com/solid-apps/tasks) and [Solid Kanban](https://github.com/solid-apps/kanban)
  (one `wf:Tracker` file per list or column, with `ical:Vtodo` tasks in it)
* Tables with a select column in [Atomic](https://atomicdata.dev), for apps that run inside it (see [Boards](#boards-in-atomic))
* [Solid Hello World](https://hello.0data.app/solid/) (using one file per task, with `schema:Action`)

### Usage
Set up a typescript project, install [solid-data-module-tasks](https://www.npmjs.com/package/solid-data-module-tasks) from NPM, and create a `.env` file like this:
```env
SOLID_SERVER=https://solidcommunity.net
SOLID_EMAIL=michielbdejong@users.css.pod
SOLID_PASSWORD=...
```

Edit line 9 of `node_modules/solid-data-module-tasks/build/src/example.js` to point to a folder
where you can create a Solid OS issue tracker (through the Solid OS web interface of solidcommunity.net for instance) and a 0data issue tracker through [Solid Hello World](https://hello.0data.app/solid/).

If you now run `node node_modules/solid-data-module-tasks/build/src/example.js` you will see a list of issues that is combined from your 0data issue tracker and your Solid OS issue tracker at that same URL.

You can also save, build and run the following TypeScript file:
```ts
import 'dotenv/config';
import { v7 } from 'css-authn';
import { fetchTracker, Interpretation, addIssue, addComment } from 'solid-data-module-tasks';

const authenticatedFetch = await v7.getAuthenticatedFetch({
  email: process.env.SOLID_EMAIL,
  password: process.env.SOLID_PASSWORD,
  provider: process.env.SOLID_SERVER,
});
const trackerUrl = 'https://michielbdejong.solidcommunity.net/tasks/index.ttl#this';
const localState: Interpretation = await fetchTracker(trackerUrl, authenticatedFetch);
const issueUri = await addIssue(localState, {
    title: 'Use the Solid Data Module for Tasks',
    description: 'Solid app devs should not be rolling their own task tracker access code.',
}, authenticatedFetch);
const newComment = {
  issueUri,
  author: 'https://michielbdejong.solidcommunity.net/profile/card#me',
  text: `I totally agree at ${new Date().toUTCString()}`,
};
const commentUri = await addComment(localState, newComment, authenticatedFetch);
console.log(commentUri);
```

This will result in an issue and a comment being created in that tracker:
![screenshot](https://github.com/user-attachments/assets/8d0a1aef-94c8-4c41-848d-d21edfe5f116)

### Boards

`openBoard(url, fetch)` opens a board of either format through one interface:

| URL | Format |
| --- | --- |
| A folder, such as `<pod>/public/tracker/` | Solid Kanban and Solid Tasks: one file per column |
| A tracker, such as `<pod>/tasks/index.ttl#this` | SolidOS: the tracker's states are the columns |

```ts
import { openBoard } from 'solid-data-module-tasks';

const board = await openBoard('https://example.org/public/tracker/', authenticatedFetch);
const { columns, tasks } = await board.read();
const id = await board.addTask({ title: 'Buy milk', column: columns[0].id });
const moved = await board.moveTask(id, { column: columns[1].id, before: tasks[0].id });
await board.updateTask(moved, { done: true });
```

* A column and `done` are separate. In Solid Kanban a card in a column called "Done" can still be open.
  In SolidOS the state decides, so its columns have `closed`, and changing `done` moves the task.
* `moveTask` returns the task's id, because a Solid Kanban card that moves to another file gets another address.
* SolidOS trackers have no due dates, no order within a column (`ordered` is false) and no `addColumn`.
* Data the module does not know stays where it is.
* A save uses the server's ETag. If someone else saved in the meantime, the change is applied to their version.
  When that is not possible, the call throws `BoardConflict`.
* Moving a Solid Kanban card saves two files, the new column first. If the second save fails, the board shows the
  card once, in its new column, and the next change to the card removes the old copy.

#### Boards in Atomic

An app in [Atomic](https://docs.atomicdata.dev/plugins/custom-views.html) opens the board of a table with the `store`
that Atomic gives it, and then uses it in the same way:

```js
import { atomicBoard } from 'solid-data-module-tasks';

export async function view({ root, store }) {
  const { table, rowClass } = await store.getData();
  const board = atomicBoard({ store, table, rowClass });
}
```

* The columns are the options of a select column: the one of the table's own board, or `groupBy`.
* Rows are changed in place, in the fields that Atomic's own board uses, so both can be used side by side.
* When a table says which option means done (or uses the shared task status), that column is `closed`: moving a task
  there completes it. With another select column, `done` stands apart from the column.
* A board that Atomic adds to a table without a select column gets its own "Todo", "Doing" and "Done". Atomic does not
  count that "Done" as done, so setting `done` throws an error there.
* An app is offered as a tab on a table when it says that it shows the class of the table's rows.
* Due dates are days, without a time. Repeating tasks can't be checked off or reopened here, because Atomic keeps a log of those.
* There is no `addColumn`: Atomic does not let an app change the options of a table.
* It needs no server: it works in a drive that is only kept in the browser and Cloud Vault.

### SolidFocus / Schema.org task reader

`parseSchemaTasks(expandedJsonLd)` recognises both Schema.org Action and iCalendar Vtodo, including dual-typed resources with either type first. It returns the resource URI, name, description, priority, due date, completion date and action-status IRI. The name uses `schema:name`, then `ical:summary`, then the legacy description-only representation. A task with an `ical:status` is complete when that is `COMPLETED`, as in Solid Kanban. Without one, completion follows the presence of a valid `ical:completed` date, matching SolidFocus's `completed` getter. The separate action-status IRI is retained rather than silently reconciled.

Implementation references: [SolidFocus Task.schema.ts](https://github.com/NoelDeMartin/solid-focus/blob/53e6fddb0fec1e8cc9373b0106b138c99ae444a0/src/models/Task.schema.ts) and [Task.ts](https://github.com/NoelDeMartin/solid-focus/blob/53e6fddb0fec1e8cc9373b0106b138c99ae444a0/src/models/Task.ts). Its before-save hook sets CompletedActionStatus or PotentialActionStatus from completedAt. Priority, due dates, description and both title predicates must survive any eventual writer migration.

This is a **read-only mapping** within the existing tasks module. It does not claim SolidFocus has been forked, deployed or migrated. Workspaces, lists, history and writes still require coverage. The issue, comment and board writers target SolidOS trackers and Solid Kanban, not SolidFocus's schema. Do not use them as a drop-in Action writer.

Input must be expanded JSON-LD (array or `@graph` wrapper); this function does not resolve JSON-LD contexts. `fetchTracker` and `fetchContainer` do expand documents with an inline context, and refuse remote contexts. Import the built schema-tasks.js directly for a pure reader. The main module's UUID generation now uses Web Crypto, removing its static Node-only crypto dependency.

```sh
npx tsc -p tsconfig.json
node --test tests/schema-tasks.test.mjs
```


### SolidFocus native documents

`focusSchemas` contains the Task, legacy Task, list and workspace definitions used
by SolidFocus v0.3.4 (upstream commit
`ecdef05e5d267e81c12a04e20f7ff6e2a5cfb783`). They retain its Schema.org Action /
iCalendar Vtodo fields, legacy lifecycle Task fields, summary alias and Soukai
history settings. The original project and schemas are by Noel De Martin, under
MIT: https://github.com/NoelDeMartin/solid-focus.

`openFocus(fetch, { Task, TasksList, Workspace, SolidEngine })` constructs a store
with the application's original model subclasses and a module-owned fetch. Its
operations read, create and edit tasks, lists and workspaces, delete tasks and
read their native history. The original Soukai engine writes the RDF and CRDT
history on the original document URLs; the module does not replace those formats
with an application-specific JSON archive. Returned models remain bound to that
store's engine. Temporary class engine/collection settings are restored after
successful and failed operations.

`readFocusDocument(url, fetch)` reads a Turtle/N-Triples document, returning its
original bytes, URL, media type, ETag, all RDF quads and a task/history view. The
full quads preserve unknown predicates, blank nodes, language tags and literal
datatypes; interpreting a task does not rewrite its source document.
