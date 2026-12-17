/**
 * One Escape handler for every webview.
 *
 * Dialogs and transient overlays register a close callback; the most
 * recently registered one wins (surfaces are opened on top of each other,
 * so mount order matches z-order). With nothing registered, Escape
 * dismisses the current secondary window; the player window stays put.
 *
 * The playlist editor is dismissed in two steps: an expanded editor first
 * folds to its windowshade strip (the strip keeps the current track in
 * view), and a second Escape hides the strip. The library and equalizer
 * windows have no intermediate step and hide outright.
 *
 * Registration uses a stack, not a pile of window keydown listeners, so
 * nested surfaces (tour → dialog, context menu → dialog) unwind one at a
 * time and an Escape never both closes a dialog and hides its window.
 */

import { windowsGet, windowSetVisible, windowToggleLayout } from "./bus.svelte";
import { IS_PLAYER, LABEL } from "./identity";

type EscapeHandler = () => void;

const stack: EscapeHandler[] = [];
let installed = false;

/** True while the playlist editor's Escape action is being resolved. */
let playlistEscapeInFlight = false;

/** Register a surface's Escape close action. Returns an unregister fn. */
export function registerEscape(handler: EscapeHandler): () => void {
  stack.push(handler);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    const index = stack.lastIndexOf(handler);
    if (index >= 0) stack.splice(index, 1);
  };
}

/**
 * Fold an expanded playlist editor, or hide one that is already folded.
 * Escape only ever folds: unfolding stays with the title strip (Enter or a
 * double-click), so the key keeps its dismiss-only meaning.
 *
 * The layout is read from the backend, not the local window store. The
 * store is fed by the `windows-changed` broadcast, which is debounced (it
 * waits for 120 ms of quiet), so right after a fold it still reports the
 * old layout. Deciding on it let a quick second Escape toggle again and
 * unfold the editor. Until the first action has resolved there is nothing
 * true to read, so a repeat in that moment is ignored rather than guessed.
 */
async function foldOrHidePlaylist(): Promise<void> {
  if (playlistEscapeInFlight) return;
  playlistEscapeInFlight = true;
  try {
    const windows = await windowsGet();
    if (windows[LABEL]?.layout === "shade") {
      await windowSetVisible(LABEL, false);
    } else {
      await windowToggleLayout(LABEL);
    }
  } catch {
    // No backend (browser preview) or a rejected command: nothing to do.
  } finally {
    // `finally` also covers a read that fails before returning a promise,
    // so a failed Escape can never leave the guard latched.
    playlistEscapeInFlight = false;
  }
}

/** Install the single window-level listener (idempotent). */
export function installEscapeHandler(): void {
  if (installed) return;
  installed = true;
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;

    const top = stack[stack.length - 1];
    if (top != null) {
      event.preventDefault();
      top();
      return;
    }

    if (IS_PLAYER) return;
    event.preventDefault();

    if (LABEL === "playlist") {
      foldOrHidePlaylist();
      return;
    }

    void windowSetVisible(LABEL, false).catch(() => undefined);
  });
}
