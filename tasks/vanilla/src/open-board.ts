import type { BoardStore, Fetcher } from './boards.js';
import { solidKanbanBoard } from './solid-kanban.js';
import { solidOsBoard } from './solidos-board.js';
import { fetchTracker } from './tasks.js';

/**
 * Opens the board at a URL: the folder of a Solid Kanban board, one of its
 * columns, or a SolidOS tracker. Every board stays in the format it has.
 */
export async function openBoard(
  url: string,
  fetch: Fetcher,
): Promise<BoardStore> {
  if (new URL(url).pathname.endsWith('/')) {
    return solidKanbanBoard({ fetch, container: url });
  }
  const { tracker } = await fetchTracker(url, fetch);
  return tracker.embedded
    ? solidKanbanBoard({ fetch, container: new URL('.', url).href })
    : solidOsBoard({ fetch, tracker: tracker.indexUri });
}
