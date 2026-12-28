/**
 * One board model for apps that keep tasks in columns.
 *
 * A column and being done are separate: in Solid Kanban a card in a column
 * called "Done" can still be open. Only a format that ties the two together
 * sets `closed` on its columns.
 */
export interface BoardColumn {
  id: string;
  title: string;
  /** Whether moving a task here completes it. Moving it out reopens it. */
  closed?: boolean;
}

export interface BoardTask {
  id: string;
  title: string;
  /** Absent when the task is in none of the columns. */
  column?: string;
  done: boolean;
  description?: string;
  /** As written in the source: a date, or a date with a time. */
  dueDate?: string;
}

export interface Board {
  title?: string;
  /** Whether tasks keep a place in their column. If not, `before` is ignored. */
  ordered: boolean;
  columns: BoardColumn[];
  /** In the order of the board, column by column. */
  tasks: BoardTask[];
}

export type NewTask = Pick<BoardTask, 'title'> &
  Partial<Pick<BoardTask, 'column' | 'description' | 'done' | 'dueDate'>>;

export type TaskChanges = Partial<
  Pick<BoardTask, 'title' | 'description' | 'done' | 'dueDate'>
>;

export interface BoardStore {
  read(): Promise<Board>;
  /** Returns the new column. Absent when the format keeps columns elsewhere. */
  addColumn?(title: string): Promise<string>;
  /** Adds a task at the end of a column, by default the first. Returns its id. */
  addTask(task: NewTask): Promise<string>;
  updateTask(id: string, changes: TaskChanges): Promise<void>;
  /**
   * Puts a task in a column, before another task or at the end. Leave out
   * `column` to keep it where it is. Returns its id, which can change: a task
   * that moves to another document gets another address.
   */
  moveTask(
    id: string,
    to: { column?: string; before?: string },
  ): Promise<string>;
  removeTask(id: string): Promise<void>;
}

/** Someone else changed the same data, and the change could not be combined. */
export class BoardConflict extends Error {
  name = 'BoardConflict';
}

export type Fetcher = typeof globalThis.fetch;

/** How often a change is applied again to a document that changed meanwhile. */
export const ATTEMPTS = 4;
