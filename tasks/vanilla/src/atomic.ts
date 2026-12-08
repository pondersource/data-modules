/** Shared Atomic task projection. Original source documents remain available for lossless round trips. */
export const atomicCore = 'https://atomicdata.dev/properties/';
export const atomicTask = 'https://atomicdata.dev/task/v1/';
export const atomicTasks = 'https://pondersource.com/ns/tasks/';

export interface AtomicTaskInput {
  name: string;
  description?: string;
  priority?: number;
  dueDate?: Date;
  completedAt?: Date;
}
export type AtomicTaskProperties = Record<string, unknown>;

/** Project Focus's binary completion onto the shared workflow without erasing doing/blocked. */
export function projectAtomicTask(task: AtomicTaskInput, previous: AtomicTaskProperties = {}): AtomicTaskProperties {
  const prior = previous[atomicTask + 'status'];
  const active = Array.isArray(prior) && prior.length === 1 &&
    [atomicTask + 'doing', atomicTask + 'blocked'].includes(prior[0]) ? prior[0] : atomicTask + 'todo';
  const values: AtomicTaskProperties = {
    [atomicCore + 'name']: task.name,
    [atomicTask + 'status']: [task.completedAt ? atomicTask + 'done' : active],
  };
  if (task.description !== undefined) values[atomicTask + 'body'] = task.description;
  if (task.priority !== undefined) {
    if (!Number.isInteger(task.priority) || task.priority < 0 || task.priority > 9) throw new RangeError('Invalid iCalendar priority');
    values[atomicTasks + 'priority'] = task.priority;
  }
  if (task.dueDate) {
    const iso = task.dueDate.toISOString();
    values[atomicTask + 'due-date'] = iso.slice(0, 10);
    values[atomicTasks + 'dueDateTime'] = iso;
  }
  if (task.completedAt) values[atomicTasks + 'completedAt'] = task.completedAt.valueOf();
  return values;
}
