// Position Sums (CtC GH004): the first two cells of a row or column from a side hold A and B. The clue next to the
// grid gives A + B; the clue beyond it gives the sum of the digits at positions A and B from that side. Pure functions.
import type { OutsideClue } from './sudokupad.ts';
import type { Puzzle, Rules, Violation } from './sudoku.ts';
import { canFill, killerCombos, seesDigitAt } from './calc.ts';

/** Whether a puzzle's rules are Position Sums: they name the first and second cell A and B, or say "position sums". */
export const isPositionSums = (rules: readonly string[]) => {
  const text = rules.join(' ');
  return /\bposition sums?\b/i.test(text) || (/first and second cell/i.test(text) && /\bA and B\b/.test(text));
};

/** One position-sum clue: `kind` 'ab' is A + B (next to the grid), 'at' the sum of the digits at positions A and B. */
export interface PositionClue { clue: OutsideClue; kind: 'ab' | 'at'; name: string }

const cache = new WeakMap<object, PositionClue[]>();
/** The position-sum clues of a SudokuPad puzzle with those rules (none otherwise). */
export function positionClues(p: Rules): PositionClue[] {
  const pad = p.pad;
  if (!pad || !isPositionSums(pad.rules)) return [];
  let out = cache.get(pad);
  if (!out) {
    const [r0, c0] = pad.origin;
    out = pad.outsideClues.filter(c => c.depth === 1 || c.depth === 2).map(clue => {
      const first = clue.cells[0], across = clue.side === 'left' || clue.side === 'right';
      const name = across ? `row ${Math.floor(first / pad.cols) - r0 + 1}` : `column ${first % pad.cols - c0 + 1}`;
      return { clue, kind: clue.depth === 1 ? 'ab' as const : 'at' as const, name: `${name} from the ${clue.side}` };
    });
    cache.set(pad, out);
  }
  return out;
}

/** The partner clue on the same line and side (the A + B clue of an 'at' clue, and back). */
const partner = (all: PositionClue[], c: PositionClue) =>
  all.find(o => o !== c && o.clue.side === c.clue.side && o.clue.cells[0] === c.clue.cells[0] && o.kind !== c.kind);

/** The pairs of distinct digits that make a position-sum clue, as one group like the cage calculator's. With `cells`
 *  (the board) they are only the pairs still possible: for 'ab', the first two cells can take them; for 'at', some A
 *  and B the first two cells can hold (adding up to the A + B clue, if there is one) put the pair at positions A and B. */
export function positionOptions(c: PositionClue, all: PositionClue[], p: Puzzle, cells?: number[]): { length: number; sets: number[][] }[] {
  const digits = p.pad?.digits ?? 9, line = c.clue.cells, sum = c.clue.sum;
  let sets = killerCombos(sum, 2, { digits });
  if (cells && c.kind === 'ab') sets = sets.filter(set => canFill(set, line.slice(0, 2), cells, p));
  else if (cells) {
    const ab = partner(all, c)?.clue.sum, found = new Set<string>();
    const can = (i: number, d: number) => cells[i] === d || (!cells[i] && !seesDigitAt(p, cells, i, d));
    for (let a = 1; a <= Math.min(digits, line.length); a++) for (let b = 1; b <= Math.min(digits, line.length); b++) {
      if (a === b || (ab != null && a + b !== ab)) continue;
      for (const [x, y] of sets.flatMap(([u, v]) => [[u, v], [v, u]])) {
        // The line as these choices would set it: cell → digit; a clash (one cell, two digits; one digit, two cells) fails.
        const want = new Map<number, number>();
        const put = (i: number, d: number) => (want.get(i) ?? d) === d && (want.set(i, d), true);
        if (!put(line[0], a) || !put(line[1], b) || !put(line[a - 1], x) || !put(line[b - 1], y)) continue;
        const ds = [...want.values()];
        if (new Set(ds).size !== ds.length || ![...want].every(([i, d]) => can(i, d))) continue;
        found.add([x, y].sort((m, n) => m - n).join());
      }
    }
    sets = sets.filter(set => found.has(set.join()));
  }
  return [{ length: 2, sets }];
}

/** Broken position sums: once A and B are placed, A + B against its clue, and the digits at positions A and B
 *  (when both placed) against theirs. */
export function positionViolations(cells: number[], p: Rules): Violation[] {
  const out: Violation[] = [];
  for (const c of positionClues(p)) {
    const line = c.clue.cells, a = cells[line[0]], b = cells[line[1]];
    if (!a || !b) continue;
    if (c.kind === 'ab') {
      if (a + b !== c.clue.sum) out.push({ rule: 'position', cells: line.slice(0, 2), message: `In ${c.name}, A + B is ${a + b}, not ${c.clue.sum}.` });
      continue;
    }
    if (a > line.length || b > line.length) continue;
    const x = cells[line[a - 1]], y = cells[line[b - 1]];
    if (x && y && x + y !== c.clue.sum)
      out.push({ rule: 'position', cells: [line[a - 1], line[b - 1]], message: `In ${c.name}, the digits at positions ${a} and ${b} add up to ${x + y}, not ${c.clue.sum}.` });
  }
  return out;
}

/** The puzzle is Position Sums and nothing else: a full board with no broken rule is solved. */
export const positionOnly = (p: Rules) => {
  const pad = p.pad;
  if (!pad || !positionClues(p).length) return false;
  const extra = pad.rules.join(' ').replace(/^\s*(normal|standard|classic) sudoku rules apply\.?/i, '');
  return isPositionSums([extra]) && !pad.cages.some(c => c.cells.length) && !pad.lines.length && pad.outsideClues.every(c => c.depth <= 2);
};
