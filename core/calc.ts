// The cage and sandwich calculator: which sets of digits can make a killer cage's total or a sandwich
// clue, and the cages of a puzzle that carry a numeric total. Pure functions, unit tested.
import { ruleUnits } from './sudoku.ts';
import type { Puzzle } from './sudoku.ts';

export interface ComboOptions {
  /** Digits every combination must hold. */
  must?: number[];
  /** Digits no combination may hold. */
  mustNot?: number[];
  /** Digits 1..digits are available (default 9). */
  digits?: number;
}

/** Every set of `cells` distinct digits from 1..digits that adds up to `sum`, each set ascending, sets in
 *  lexicographic order (17 in 3: 179 269 278 359 368 458 467). Nothing for an impossible or malformed ask. */
export function killerCombos(sum: number, cells: number, opts: ComboOptions = {}): number[][] {
  const digits = Math.max(1, Math.min(9, Math.floor(opts.digits ?? 9)));
  if (!Number.isInteger(sum) || !Number.isInteger(cells) || cells < 1 || cells > digits || sum < 1) return [];
  const must = new Set(opts.must ?? []), not = new Set(opts.mustNot ?? []);
  const out: number[][] = [], pick: number[] = [];
  const walk = (from: number, left: number, need: number) => {
    if (need === 0) {
      if (left === 0 && [...must].every(d => pick.includes(d))) out.push([...pick]);
      return;
    }
    for (let d = from; d <= digits && d <= left; d++) {
      if (not.has(d)) continue;
      pick.push(d);
      walk(d + 1, left - d, need - 1);
      pick.pop();
    }
  };
  walk(1, sum, cells);
  return out;
}

/** The sets of distinct digits from 2..n−1 (the digits a sandwich can hold between 1 and n) that add up to
 *  `sum`, grouped by how many digits they have, shortest first. A sum of 0 is the empty sandwich. */
export function sandwichSets(sum: number, n = 9): { length: number; sets: number[][] }[] {
  if (!Number.isInteger(sum) || sum < 0 || !Number.isInteger(n) || n < 3 || n > 9) return [];
  if (sum === 0) return [{ length: 0, sets: [[]] }];
  const out: { length: number; sets: number[][] }[] = [];
  for (let len = 1; len <= n - 2; len++) {
    const sets = killerCombos(sum, len, { digits: n - 1, mustNot: [1] });
    if (sets.length) out.push({ length: len, sets });
  }
  return out;
}

/** A cage with a numeric total, as played cell indices. */
export interface SumCage { sum: number; cells: number[] }

/** The cages of a puzzle that carry a numeric total: a built-in killer's cages, or a SudokuPad puzzle's killer
 *  cages whose label is a number and whose cells are all played. Metadata cages, shapes and unlabelled cages are not. */
export function sumCages(p: Puzzle): SumCage[] {
  if (!p.pad) return p.cages.map(c => ({ sum: c.sum, cells: [...c.cells].sort((a, b) => a - b) }));
  const pad = p.pad, active = new Set(pad.active), out: SumCage[] = [];
  for (const c of pad.cages) {
    // Validate both axes before flattening: an invalid column can wrap to a played cell.
    if (c.sum == null || c.cells.some(([r, col]) =>
      !Number.isInteger(r) || r < 0 || r >= pad.rows ||
      !Number.isInteger(col) || col < 0 || col >= pad.cols)) continue;
    const cells = c.cells.map(([r, col]) => r * pad.cols + col);
    if (!cells.length || cells.some(i => !active.has(i))) continue;
    out.push({ sum: c.sum, cells: [...new Set(cells)].sort((a, b) => a - b) });
  }
  return out;
}
const cageCache = new WeakMap<Puzzle, SumCage[]>();
/** The numeric cage holding cell `i`, or null. */
export function cageOf(p: Puzzle, i: number): SumCage | null {
  let list = cageCache.get(p);
  if (!list) cageCache.set(p, list = sumCages(p));
  return list.find(c => c.cells.includes(i)) ?? null;
}

const seeCache = new WeakMap<Puzzle, Map<number, number[][]>>();
/** The units of the puzzle (rows, columns, boxes, regions, cages) that hold cell `i`. */
function unitsHolding(p: Puzzle, i: number): number[][] {
  let by = seeCache.get(p);
  if (!by) seeCache.set(p, by = new Map());
  let list = by.get(i);
  if (!list) by.set(i, list = ruleUnits(p).filter(u => u.cells.includes(i)).map(u => u.cells));
  return list;
}
/** Whether a unit of cell `i` already holds digit `d` (placed digits only; notes do not count). */
export const seesDigitAt = (p: Puzzle, cells: number[], i: number, d: number) =>
  seesDigit(p, cells, i, d);
const seesDigit = (p: Puzzle, cells: number[], i: number, d: number) => unitsHolding(p, i).some(u => u.some(j => cells[j] === d));

/** Whether the digits of `set` can fill the cells of `group` on this board: every digit already placed in the group
 *  is in the set and none repeats, and the rest of the set can be dealt one each to the empty cells so that no cell gets a
 *  digit already placed in a unit it belongs to (a bipartite matching of the empty cells to the remaining digits).
 *  Only placed digits count, not notes. */
export function canFill(set: number[], group: number[], cells: number[], p: Puzzle): boolean {
  const placed = group.map(i => cells[i]).filter(Boolean);
  if (new Set(placed).size !== placed.length || !placed.every(d => set.includes(d))) return false;
  const empty = group.filter(i => !cells[i]), rest = set.filter(d => !placed.includes(d));
  if (rest.length !== empty.length) return false;
  const options = empty.map(i => rest.map((d, k) => seesDigit(p, cells, i, d) ? -1 : k).filter(k => k >= 0));
  const owner: number[] = Array(rest.length).fill(-1);
  const place = (c: number, tried: boolean[]): boolean => {
    for (const k of options[c]) {
      if (tried[k]) continue;
      tried[k] = true;
      if (owner[k] < 0 || place(owner[k], tried)) { owner[k] = c; return true; }
    }
    return false;
  };
  return empty.every((_, c) => place(c, Array(rest.length).fill(false)));
}
/** Where the 1 and the top digit `n` of a sandwich line can still go: a cell holds the digit, or is empty and no unit of it holds it. */
const canHold = (p: Puzzle, cells: number[], i: number, d: number) => cells[i] === d || (!cells[i] && !seesDigit(p, cells, i, d));

/** The sandwich sets for `sum` still possible on this board, grouped by length like sandwichSets. `line` is the
 *  clue's row or column of played cells in order. For each place the 1 and the top digit can both be (either way
 *  round), the cells strictly between them must be fillable by the set (canFill). A length with no such pair, or
 *  a set no pair admits, is dropped; an empty sandwich needs the two to be able to touch. */
export function sandwichOptions(sum: number, line: number[], cells: number[], p: Puzzle, n = 9): { length: number; sets: number[][] }[] {
  const groups = sandwichSets(sum, n);
  if (!groups.length) return groups;
  const ends = line.map(i => [canHold(p, cells, i, 1), canHold(p, cells, i, n)] as const);
  const between = new Map<number, number[][]>();
  for (let a = 0; a < line.length; a++) for (let b = a + 1; b < line.length; b++) {
    if (!((ends[a][0] && ends[b][1]) || (ends[a][1] && ends[b][0]))) continue;
    const list = between.get(b - a - 1) ?? [];
    list.push(line.slice(a + 1, b));
    between.set(b - a - 1, list);
  }
  return groups
    .map(g => ({ length: g.length, sets: g.sets.filter(set => (between.get(g.length) ?? []).some(group => canFill(set, group, cells, p))) }))
    .filter(g => g.sets.length);
}

/** Whether a combination is still possible given the digits already placed in the cage: each placed digit
 *  is in it, none twice. (A quick test on the placed digits alone; canFill also looks at the units.) */
export function comboFits(combo: number[], placed: number[]): boolean {
  return new Set(placed).size === placed.length && placed.every(d => combo.includes(d));
}

/** The digits 1–9 written in a text ("1 3 5", "135", "1,3"), once each, ascending. */
export const digitsIn = (text: string): number[] => [...new Set([...text].filter(ch => /[1-9]/.test(ch)).map(Number))].sort((a, b) => a - b);
