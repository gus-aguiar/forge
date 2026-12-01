// Pure helpers (no React/DOM) so they run under `node --test`.
import type { State } from './types';

/** Drops the engine's "Card Name (id) - Card Name" prefix: "Gryff's Boon (28) - Gryff's Boon Choose…" → "Gryff's Boon: Choose…". */
export function tidy(text: string): string {
  return text
    .replace(/([^\n()]+?) \(\d+\) - \1\s*/g, '$1: ') // "X (28) - X …" anywhere in the sentence
    .replace(/^([^\n()]+?) \(\d+\) - /gm, '$1: '); // "X (28) - …" at the start of a line
}

/** Legal targets the engine highlights on each player's side (permanents, command zone, the player itself), only while choosing. */
export function targetCounts(state: State): Map<number, number> {
  const m = new Map<number, number>();
  const txt = state.prompt.text;
  if (txt.startsWith('Priority') || txt.startsWith('Waiting')) return m;
  for (const p of state.players) {
    const n = p.battlefield.filter((c) => c.selectable).length + (p.command ?? []).filter((c) => c.selectable).length + (p.selectable ? 1 : 0);
    if (n) m.set(p.id, n);
  }
  return m;
}
