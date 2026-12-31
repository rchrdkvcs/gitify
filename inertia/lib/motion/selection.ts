import { approach } from "./timing.js";

export type SelectionState = {
  /** Eased 0..1 presence of the selection. */
  lit: number;
  /** Seconds since the item was last selected or deselected. */
  changed: number;
  /** Seconds since the item first appeared. */
  seen: number;
  active: boolean;
};

/** Remembers, frame after frame, how long each option has been on screen and selected. */
export class SelectionTracker {
  readonly #states = new Map<string, SelectionState>();

  update(id: string, active: boolean, elapsed: number): SelectionState {
    let state = this.#states.get(id);
    if (!state) {
      state = { lit: 0, changed: 0, seen: 0, active };
      this.#states.set(id, state);
    } else if (state.active !== active) {
      state.active = active;
      state.changed = 0;
    }
    state.changed += elapsed;
    state.seen += elapsed;
    state.lit = approach(state.lit, active ? 1 : 0, elapsed, 11);
    return state;
  }
}

/**
 * Options shown in a fixed number of places. A selected option missing from the board takes the
 * last unselected place, so the others never move.
 */
export function placeOnBoard(
  board: readonly string[],
  selected: readonly string[],
  pool: readonly string[],
  size: number,
): string[] {
  if (board.length === 0) return [...new Set([...selected, ...pool])].slice(0, size);
  const next = [...board];
  for (const id of selected) {
    if (next.includes(id)) continue;
    const free = next.findLastIndex((other) => !selected.includes(other));
    if (free < 0) break;
    next[free] = id;
  }
  return next;
}
