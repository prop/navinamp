<script lang="ts">
  /**
   * "Jump to file" for the playlist window: type, pick, play. The queue is
   * not modified — the caller plays the picked row (and the editor's
   * follow/selection handles the rest).
   *
   * Matching lives in lib/player/jump.ts; results are listed in queue order
   * and capped, with the rest counted. Nothing here waits on the backend, so
   * the close controls are never disabled.
   */
  import { jumpMatches } from "../lib/player/jump";
  import type { QueueItem } from "../lib/player/queue.svelte";
  import { registerEscape } from "../lib/window/escape";

  interface Props {
    items: QueueItem[];
    /** The playing row, marked in the results. */
    currentIndex: number | null;
    /** Play the queue row at this index; the caller closes the dialog. */
    onjump: (index: number) => void;
    onclose: () => void;
  }

  let { items, currentIndex, onjump, onclose }: Props = $props();

  /** Matches shown at once; the rest are counted, not listed. */
  const LIMIT = 200;

  let query = $state("");
  let active = $state(0); // position in `matches`
  let inputEl = $state<HTMLInputElement | null>(null);
  let listEl = $state<HTMLDivElement | null>(null);

  $effect(() => registerEscape(onclose));
  $effect(() => {
    inputEl?.focus();
  });

  const result = $derived(jumpMatches(items, query, LIMIT));

  // Typing resets the pick to the first match and the list to the top; a
  // shrinking result list clamps it instead of leaving it past the end.
  $effect(() => {
    void query;
    active = 0;
    if (listEl) listEl.scrollTop = 0;
  });
  $effect(() => {
    const last = result.matches.length - 1;
    if (active > last) active = Math.max(0, last);
  });

  function jump(index: number): void {
    onjump(index);
  }

  function jumpActive(): void {
    const index = result.matches[active];
    if (index != null) jump(index);
  }

  function onInputKeydown(e: KeyboardEvent): void {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const count = result.matches.length;
      if (count === 0) return;
      const d = e.key === "ArrowDown" ? 1 : -1;
      active = (active + d + count) % count;
      listEl
        ?.querySelector(`[data-i="${active}"]`)
        ?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      jumpActive();
    }
  }
</script>

<div class="overlay" role="dialog" aria-modal="true" aria-label="Jump to file">
  <div class="panel">
    <header class="phdr">
      <span>JUMP TO FILE</span>
      <button class="x" onclick={onclose} title="close">×</button>
    </header>

    <div class="body">
      <input
        class="txt"
        bind:this={inputEl}
        bind:value={query}
        type="text"
        placeholder="title, artist or file name"
        spellcheck="false"
        autocapitalize="off"
        autocorrect="off"
        aria-label="search the queue"
        onkeydown={onInputKeydown} />
      <div class="results" bind:this={listEl} role="listbox" aria-label="matches">
        {#each result.matches as index, i (index)}
          {@const item = items[index]}
          <div
            class="row"
            class:active={i === active}
            class:current={index === currentIndex}
            role="option"
            aria-selected={i === active}
            data-i={i}
            onclick={() => {
              active = i;
              // The rows are not focusable: bring the cursor back to the
              // input so the keyboard keeps working after a pick.
              inputEl?.focus();
            }}
            ondblclick={() => jump(index)}>
            <span class="marker">{index === currentIndex ? "▶" : ""}</span>
            <span class="text">{index + 1}. {item.title}{item.artist ? ` — ${item.artist}` : ""}</span>
          </div>
        {:else}
          <div class="none">
            {query.trim() === ""
              ? "type part of a title, artist or file name"
              : "no matches"}
          </div>
        {/each}
      </div>
      {#if result.total > result.matches.length}
        <div class="cap">showing {result.matches.length} of {result.total} matches</div>
      {/if}
    </div>

    <footer class="acts">
      <button class="primary" onclick={jumpActive} disabled={result.matches.length === 0}>
        JUMP
      </button>
      <button onclick={onclose}>CANCEL</button>
    </footer>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 50;
    /* Flex, not grid: under grid a percentage max-height is ignored until the
       panel has outgrown the window (AGENTS.md, Windows and dialogs). */
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.6);
    font-family: Tahoma, "Segoe UI", Geneva, Verdana, sans-serif;
  }

  .panel {
    width: min(259px, calc(100% - 12px));
    max-height: calc(100% - 12px);
    display: flex;
    flex-direction: column;
    border: 1px solid #3a3a3a;
    background: #161616;
    color: #9a9a9a;
    font-size: 11px;
    user-select: none;
  }

  .phdr {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 7px;
    background: #101010;
    border-bottom: 1px solid #2a2a2a;
    color: #808080;
    font-size: 10px;
    letter-spacing: 0.16em;
  }

  .phdr span {
    flex: 1;
  }

  .x {
    border: 0;
    padding: 0 4px;
    background: transparent;
    color: #707070;
    font: inherit;
  }

  .x:hover {
    color: #3ccb4e;
  }

  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 7px;
  }

  .txt {
    flex: none;
    width: 100%;
    box-sizing: border-box;
    background: #0b0b0b;
    color: #d0d0d0;
    border: 1px solid #3a3a3a;
    border-radius: 2px;
    padding: 3px 5px;
    font-family: "SF Mono", Menlo, Consolas, monospace;
    font-size: 10px;
  }

  .txt:focus {
    outline: none;
    border-color: #3ccb4e;
  }

  /* The results scroll; the header, input and footer stay put. */
  .results {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: #2f4f33 #000;
  }

  .row {
    display: flex;
    align-items: baseline;
    gap: 5px;
    padding: 2px 5px;
    color: #9a9a9a;
    font-family: "SF Mono", Menlo, Consolas, monospace;
    font-size: 10px;
    white-space: nowrap;
    cursor: pointer;
  }

  .row.active {
    background: #12301b;
    color: #8dff9e;
  }

  .row.current .marker {
    color: #3ccb4e;
  }

  .marker {
    flex: none;
    width: 10px;
    color: #3ccb4e;
  }

  .text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .none {
    padding: 4px 5px;
    color: #707070;
    font-size: 9px;
  }

  .cap {
    flex: none;
    color: #707070;
    font-size: 9px;
  }

  .acts {
    display: flex;
    justify-content: flex-end;
    gap: 5px;
    padding: 6px 7px;
    background: #101010;
    border-top: 1px solid #2a2a2a;
  }

  button {
    background: #1c1c1c;
    color: #9a9a9a;
    border: 1px solid #3a3a3a;
    border-radius: 2px;
    padding: 2px 8px;
    font-family: inherit;
    font-size: 10px;
    letter-spacing: 0.04em;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    border-color: #3ccb4e;
    color: #3ccb4e;
  }

  button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  button.primary {
    color: #d8d8d8;
  }
</style>
