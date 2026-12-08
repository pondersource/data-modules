import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atomicCore, atomicTask, atomicTasks, projectAtomicTask } from '../build/src/atomic.js';

test('projects task fields and preserves richer active status', () => {
  const dueDate = new Date('2026-12-08T11:30:00Z');
  const input = { name: 'Example', description: 'Notes', priority: 2, dueDate };
  const prior = { [atomicTask + 'status']: [atomicTask + 'blocked'] };
  const result = projectAtomicTask(input, prior);
  assert.equal(result[atomicCore + 'name'], 'Example');
  assert.equal(result[atomicTask + 'body'], 'Notes');
  assert.deepEqual(result[atomicTask + 'status'], [atomicTask + 'blocked']);
  assert.equal(result[atomicTask + 'due-date'], '2026-12-08');
  assert.equal(result[atomicTasks + 'dueDateTime'], dueDate.toISOString());
  assert.equal(result[atomicTasks + 'priority'], 2);
  const completed = projectAtomicTask({ ...input, completedAt: dueDate }, prior);
  assert.deepEqual(completed[atomicTask + 'status'], [atomicTask + 'done']);
  assert.equal(completed[atomicTasks + 'completedAt'], +dueDate);
  assert.deepEqual(projectAtomicTask(input, completed)[atomicTask + 'status'], [atomicTask + 'todo']);
  assert.throws(() => projectAtomicTask({ name: 'Invalid', priority: 10 }), RangeError);
});

test('schema declares every extension property used by classes', () => {
  const schema = JSON.parse(readFileSync(new URL('../schemas/atomic.json', import.meta.url)));
  const ids = new Set(schema.map(x => x['@id']));
  assert.equal(ids.size, schema.length);
  for (const resource of schema) {
    for (const property of resource[atomicCore + 'recommends'] || []) {
      if (property.startsWith(atomicTasks)) assert.ok(ids.has(property), property);
    }
  }
});
