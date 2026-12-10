// Position Sums (GH004): every outside number is a clue, the rules are recognised, combinations, checks and the verdict.
import { describe, expect, it } from 'vitest';
import { padPuzzle, playVerdict, violations } from './sudoku.ts';
import { isPositionSums, positionClues, positionOptions } from './position-sums.ts';
import { GH004, GH004_RULES, GH004_SOLVED } from './__tests__/gh004.ts';
import { GH003 } from './__tests__/gh003.ts';

const puzzle = (rules = GH004_RULES) => {
  const p = padPuzzle(GH004, { id: `gh004-${rules.length}`, title: 'Position Sums', rules } as never);
  if (typeof p === 'string') throw new Error(p);
  return p;
};
const solved = [...GH004_SOLVED].map(Number);
/** The 11 × 11 board array from a 9 × 9 grid (the played area starts at row 2, column 2). */
const board = (grid: number[]) => {
  const p = puzzle(), cells = Array(p.pad!.rows * p.pad!.cols).fill(0);
  p.pad!.active.forEach((i, k) => { cells[i] = grid[k]; });
  return cells;
};

describe('Position Sums (GH004)', () => {
  it('finds all 28 numbers outside the grid as clues, with their line read from their side', () => {
    const p = puzzle(), pad = p.pad!;
    expect(pad.outsideClues).toHaveLength(28);
    expect(pad.sandwichClues).toHaveLength(0);
    expect(pad.outsideClues.every(c => c.cells.length === 9 && (c.side === 'top' || c.side === 'left'))).toBe(true);
  });
  it('recognises the rules and tells the two kinds apart by distance', () => {
    expect(isPositionSums(GH004_RULES)).toBe(true);
    expect(isPositionSums(['Normal sudoku rules apply.'])).toBe(false);
    const clues = positionClues(puzzle());
    expect(clues).toHaveLength(28);
    expect(clues.filter(c => c.kind === 'ab').length + clues.filter(c => c.kind === 'at').length).toBe(28);
    expect(positionClues(puzzle([]))).toEqual([]);
  });
  it('lists two-digit pairs, and only the possible ones on a board', () => {
    const p = puzzle(), all = positionClues(p), ab = all.find(c => c.kind === 'ab' && c.clue.sum === 7)!;
    expect(positionOptions(ab, all, p)[0].sets).toEqual([[1, 6], [2, 5], [3, 4]]);
    const cells = board(Array(81).fill(0));
    cells[ab.clue.cells[0]] = 5;
    expect(positionOptions(ab, all, p, cells)[0].sets).toEqual([[2, 5]]);
    for (const c of all) {
      const sets = positionOptions(c, all, p, board(Array(81).fill(0)))[0].sets;
      const line = c.clue.cells.map(i => board(solved)[i]), [a, b] = line;
      const truth = c.kind === 'ab' ? [a, b] : [line[a - 1], line[b - 1]];
      expect(sets).toContainEqual(truth.sort((m, n) => m - n));
    }
  });
  it('checks the sums and calls the full grid solved', () => {
    const p = puzzle();
    expect(violations(board(solved), p)).toEqual([]);
    expect(playVerdict(board(solved), p)).toBe('solved');
    const wrong = [...solved];
    [wrong[0], wrong[1]] = [wrong[1], wrong[0]]; // breaks rows, columns or sums; at least one position sum
    expect(violations(board(wrong), p).some(v => v.rule === 'position')).toBe(true);
    expect(playVerdict(board(solved), puzzle([]))).not.toBe('solved');
  });
  it('leaves GH003 to the sandwich clues', () => {
    const p = padPuzzle(GH003);
    if (typeof p === 'string') throw new Error(p);
    expect(positionClues(p)).toEqual([]);
    expect(p.pad!.outsideClues.length).toBe(p.pad!.sandwichClues.length);
  });
});
