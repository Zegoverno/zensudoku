// Which digit sets a clue calculator may still show on a board (canFill, sandwichOptions), the marks a player
// puts on clues (Board.done), and sandwich sums checked on a SudokuPad puzzle (GH003, a real library puzzle).
import { describe, expect, it } from 'vitest';
import { canFill, sandwichOptions } from './calc.ts';
import { CLASSIC, padPuzzle, playVerdict, violations } from './sudoku.ts';
import type { Puzzle } from './sudoku.ts';
import { MAX_DONE, boardOf, isClueDone, newGame, restart, restore, serialize, toggleDone } from './sudoku-game.ts';
import { seedPuzzle } from './__tests__/fixtures.ts';
import { GH003, GH003_SOLVED } from './__tests__/gh003.ts';

const classic: Puzzle = { ...CLASSIC, id: 'clues-test', name: 'Test', difficulty: null, rating: '', givens: Array(81).fill(0), solution: [] };
const at = (r: number, c: number) => r * 9 + c;
/** An empty board with the digits `put` placed, as [row, column, digit]. */
const board = (...put: [number, number, number][]) => { const b = Array<number>(81).fill(0); for (const [r, c, d] of put) b[at(r, c)] = d; return b; };
const text = (groups: { sets: number[][] }[]) => groups.flatMap(g => g.sets.map(s => s.join(''))).join(' ');
const row = (r: number) => Array.from({ length: 9 }, (_, c) => at(r, c));

describe('canFill', () => {
  it('needs every placed digit of the group in the set, none twice', () => {
    const group = [at(0, 0), at(0, 1)];
    expect(canFill([5, 7], group, board(), classic)).toBe(true);
    expect(canFill([5, 7], group, board([0, 0, 5]), classic)).toBe(true);
    expect(canFill([6, 7], group, board([0, 0, 5]), classic)).toBe(false);
    expect(canFill([5, 7], group, board([0, 0, 5], [0, 1, 5]), classic)).toBe(false);
    expect(canFill([5, 7, 8], group, board(), classic)).toBe(false);
  });
  it('gives a cell no digit its row, column or box already holds (placed digits only)', () => {
    const group = [at(0, 0), at(1, 1)]; // one box
    expect(canFill([4, 6], group, board([0, 5, 4], [1, 6, 4]), classic)).toBe(false); // both rows hold a 4
    expect(canFill([4, 6], group, board([5, 0, 4], [1, 6, 6]), classic)).toBe(true); // column 0 holds a 4, row 1 a 6: cell 1 takes the 6, cell 2 the 4
    expect(canFill([4, 6], group, board([5, 0, 4], [1, 6, 4]), classic)).toBe(false); // now neither cell can take the 4
    expect(canFill([4, 6], group, board([5, 0, 4]), classic)).toBe(true);
  });
  it('really matches cells to digits: no cell for a digit that only fits where another needs it', () => {
    // Cells A and B can only take 1; C takes anything: {1,2,3} cannot fill them, though each digit fits somewhere.
    const group = [at(0, 0), at(8, 8), at(4, 4)];
    const b = board([0, 5, 2], [0, 6, 3], [8, 0, 2], [8, 1, 3]);
    expect(canFill([1, 2, 3], group, b, classic)).toBe(false);
    // A greedy first choice is undone: A takes 2 so that B (which cannot take 2) takes 1.
    expect(canFill([1, 2], [at(0, 0), at(8, 8)], board([8, 1, 2]), classic)).toBe(true);
  });
});

describe('sandwichOptions', () => {
  const r0 = row(0);
  it('keeps only the lengths the 1 and the 9 leave room for', () => {
    // 10 = 2+8, 3+7, 4+6 or 2+3+5; a 1 and a 9 three cells apart leave two cells between... one more apart: three.
    expect(text(sandwichOptions(10, r0, board(), classic))).toBe('28 37 46 235');
    expect(text(sandwichOptions(10, r0, board([0, 0, 1], [0, 4, 9]), classic))).toBe('235');
    expect(text(sandwichOptions(10, r0, board([0, 0, 1], [0, 3, 9]), classic))).toBe('28 37 46');
  });
  it('drops a set when a digit placed elsewhere in the row or box cannot be between', () => {
    const b = board([0, 0, 1], [0, 4, 9], [0, 7, 5]);
    expect(text(sandwichOptions(10, r0, b, classic))).toBe(''); // 5 is outside the span, in the row
  });
  it('drops a set no cell of the span can take, from the columns', () => {
    const b = board([0, 0, 1], [0, 4, 9], [4, 1, 5], [5, 2, 5], [6, 3, 5]);
    expect(text(sandwichOptions(10, r0, b, classic))).toBe('');
    expect(text(sandwichOptions(10, r0, board([0, 0, 1], [0, 4, 9], [4, 1, 5]), classic))).toBe('235');
  });
  it('keeps a set that includes a digit already placed between', () => {
    expect(text(sandwichOptions(10, r0, board([0, 0, 1], [0, 4, 9], [0, 2, 3]), classic))).toBe('235');
    expect(text(sandwichOptions(10, r0, board([0, 0, 1], [0, 4, 9], [0, 2, 4]), classic))).toBe('');
  });
  it('allows a sum of 0 only where the 1 and the 9 can touch', () => {
    expect(text(sandwichOptions(0, r0, board(), classic))).toBe('');
    expect(sandwichOptions(0, r0, board(), classic)).toEqual([{ length: 0, sets: [[]] }]);
    expect(sandwichOptions(0, r0, board([0, 0, 1], [0, 4, 9]), classic)).toEqual([]);
    expect(sandwichOptions(0, r0, board([0, 0, 1], [4, 1, 9]), classic)).toEqual([]); // column 1 holds a 9: (0,1) cannot be the 9
    expect(sandwichOptions(0, r0, board([0, 0, 1], [0, 1, 9]), classic)).toEqual([{ length: 0, sets: [[]] }]);
  });
  it('lets the 9 come before the 1', () => {
    expect(text(sandwichOptions(10, r0, board([0, 4, 1], [0, 0, 9]), classic))).toBe('235');
  });
  it('finds the 1 and the 9 only in cells that can hold them', () => {
    // A 1 elsewhere in column 0 and column 8 rules out the row's end cells for the 1; the 9 too in column 8.
    const b = board([5, 0, 1], [5, 8, 1]);
    expect(sandwichOptions(7, r0, b, classic).length).toBeGreaterThan(0);
    // Every cell of the row holds a 1 in its column or box except none: the 1 has nowhere to go.
    const none = board(...Array.from({ length: 9 }, (_, c) => [(c % 3 === 0 ? 4 : c % 3 === 1 ? 5 : 6) + 0, c, 1] as [number, number, number]));
    expect(sandwichOptions(7, r0, none, classic)).toEqual([]);
  });
});

describe('Board.done', () => {
  const game = () => newGame(seedPuzzle(1));
  it('toggles a clue, saves it, and takes it back', () => {
    const g = game();
    expect(isClueDone(g, 'row:2')).toBe(false);
    expect(toggleDone(g, 'row:2')).toBe(true);
    expect(isClueDone(g, 'row:2')).toBe(true);
    const back = restore(serialize(g))!;
    expect(boardOf(back).done).toEqual(['row:2']);
    expect(toggleDone(g, 'row:2')).toBe(true);
    expect(boardOf(g).done).toEqual([]);
  });
  it('is not part of undo history and restart clears it', () => {
    const g = game();
    toggleDone(g, 'cage:4');
    expect(g.history).toEqual({});
    restart(g);
    expect(boardOf(g).done).toBeUndefined();
  });
  it('restores an old save without it, and sanitizes a bad one', () => {
    const g = game(), saved = JSON.parse(serialize(g));
    expect(boardOf(restore(JSON.stringify(saved))!).done).toBeUndefined();
    saved.boards[g.puzzleId].done = ['row:1', 'row:1', 7, '', 'x'.repeat(41), 'sw:1.5,-0.45', null];
    expect(boardOf(restore(JSON.stringify(saved))!).done).toEqual(['row:1', 'sw:1.5,-0.45']);
    saved.boards[g.puzzleId].done = 'row:1';
    expect(boardOf(restore(JSON.stringify(saved))!).done).toBeUndefined();
    saved.boards[g.puzzleId].done = Array.from({ length: 500 }, (_, i) => `cage:${i}`);
    expect(boardOf(restore(JSON.stringify(saved))!).done).toHaveLength(MAX_DONE);
  });
  it('refuses a key that is not a short string, and more than the limit', () => {
    const g = game();
    expect(toggleDone(g, '')).toBe(false);
    expect(toggleDone(g, 'x'.repeat(41))).toBe(false);
    for (let i = 0; i < MAX_DONE; i++) expect(toggleDone(g, `cage:${i}`)).toBe(true);
    expect(toggleDone(g, 'cage:999')).toBe(false);
  });
});

describe('sandwich sums on a SudokuPad puzzle (GH003)', () => {
  const puzzle = () => { const p = padPuzzle(GH003); if (typeof p === 'string') throw new Error(p); return p; };
  const solved = [...GH003_SOLVED].map(Number);
  it('maps all 18 clues to the row or column they sit beside', () => {
    const pad = puzzle().pad!;
    expect(pad.sandwichOnly).toBe(true);
    expect(pad.sandwichClues).toHaveLength(18);
    expect(pad.sandwichLines).toHaveLength(18);
    for (const [k, t] of pad.sandwichClues.entries()) {
      const l = pad.sandwichLines[k];
      expect(l.sum).toBe(Number(t.text));
      expect(l.cells).toHaveLength(9);
      expect(l.cells.every(i => pad.active.includes(i))).toBe(true);
    }
    const rows = pad.sandwichLines.filter(l => l.cells[1] - l.cells[0] === 1).length;
    expect(rows).toBe(9);
  });
  it('is solved by a grid that meets every sum, though the source has no solution', () => {
    const p = puzzle();
    expect(p.pad!.solution).toBeNull();
    expect(violations(solved, p)).toEqual([]);
    expect(playVerdict(solved, p)).toBe('solved');
  });
  it('is not solved while a cell is empty', () => {
    const p = puzzle(), cells = [...solved];
    cells[40] = 0;
    expect(playVerdict(cells, p)).toBe('open');
  });
  it('shows a wrong sum as a conflict and is not solved', () => {
    const p = puzzle();
    // Relabel 2 and 3 everywhere: still a Sudoku, but the sandwiches change.
    const wrong = solved.map(n => n === 2 ? 3 : n === 3 ? 2 : n);
    const found = violations(wrong, p);
    expect(found.length).toBeGreaterThan(0);
    expect(found.every(v => v.rule === 'sandwich')).toBe(true);
    expect(found[0].message).toMatch(/sandwich between the 1 and 9 in (row|column) \d cannot add up to \d+/);
    expect(playVerdict(wrong, p)).toBe('open');
  });
  it('sees a sum that cannot be met from the digits placed so far', () => {
    const p = puzzle(), cells = Array<number>(81).fill(0);
    // Row 1 (clue 4): the 1 and the 9 apart with a 7 between: sum 4 cannot be.
    cells[at(0, 0)] = 1; cells[at(0, 3)] = 9; cells[at(0, 1)] = 7;
    expect(violations(cells, p).some(v => v.rule === 'sandwich' && v.cells.includes(at(0, 1)))).toBe(true);
  });
});
