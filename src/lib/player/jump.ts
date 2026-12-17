/**
 * Matching for the playlist's Jump to file dialog.
 *
 * Kept free of UI: given the queue and a query it returns queue-order
 * matches. Every whitespace-separated word of the query must appear,
 * case-insensitively, somewhere in the row's title, artist or file name, so
 * "rhapsody queen" and "mp3 1991" both narrow as you type.
 *
 * The queue can hold tens of thousands of rows. Every broadcast replaces the
 * row objects (`readSnapshot()` clones them), so the lowercase haystacks are
 * rebuilt once per snapshot — e.g. on the first keystroke after a track
 * change. After that the work per keystroke is a handful of substring scans.
 */

import type { QueueItem } from "./queue.svelte";

/** The row's searchable text: title, artist and file name, lowercased. */
function haystackOf(item: QueueItem): string {
  const file = item.path.slice(item.path.lastIndexOf("/") + 1);
  return `${item.title}\n${item.artist}\n${file}`.toLowerCase();
}

const haystacks = new WeakMap<QueueItem, string>();

function cachedHaystack(item: QueueItem): string {
  let text = haystacks.get(item);
  if (text == null) {
    text = haystackOf(item);
    haystacks.set(item, text);
  }
  return text;
}

/** The query split into lowercase words; blanks drop out. */
export function jumpWords(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
}

/**
 * The queue indexes matching `query`, in queue order. `limit` caps the
 * returned list; `total` still counts every match, so the dialog can say
 * "200 of 3,412 matches".
 */
export function jumpMatches(
  items: QueueItem[],
  query: string,
  limit: number,
): { matches: number[]; total: number } {
  const words = jumpWords(query);
  const matches: number[] = [];
  let total = 0;
  if (words.length === 0) return { matches, total };
  for (let index = 0; index < items.length; index++) {
    const haystack = cachedHaystack(items[index]);
    let every = true;
    for (const word of words) {
      if (!haystack.includes(word)) {
        every = false;
        break;
      }
    }
    if (!every) continue;
    total++;
    if (matches.length < limit) matches.push(index);
  }
  return { matches, total };
}
