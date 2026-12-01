import { describe, expect, it } from 'vitest';
import { cardHeightFor, DEFAULT_SHEET_GRID, resizeSheetGrid, sheetCells } from '../domain/cardSheet';

const grid = (patch: Partial<typeof DEFAULT_SHEET_GRID> = {}) => ({ ...DEFAULT_SHEET_GRID, ...patch });

describe('cutting a sheet into cards', () => {
  it('splits the image into a grid in reading order and uses only the first `count` cells', () => {
    const cells = sheetCells(300, 200, grid({ columns: 3, rows: 2, count: 4 }));
    expect(cells.map(({ x, y, width, height }) => [x, y, width, height])).toEqual([
      [0, 0, 100, 100],
      [100, 0, 100, 100],
      [200, 0, 100, 100],
      [0, 100, 100, 100],
      [100, 100, 100, 100],
      [200, 100, 100, 100],
    ]);
    expect(cells.map((c) => c.used)).toEqual([true, true, true, true, false, false]);
  });

  it('leaves out margins and gaps, with whole-pixel cells that never overlap', () => {
    const cells = sheetCells(1000, 500, grid({ columns: 3, rows: 2, count: 6, marginX: 20, marginY: 10, gapX: 5, gapY: 6 }));
    // (1000 - 40 - 10) / 3 = 316.67 wide, (500 - 20 - 6) / 2 = 237 high.
    expect(cells[0]).toMatchObject({ x: 20, y: 10, height: 237 });
    expect(cells[1].x).toBeGreaterThanOrEqual(cells[0].x + cells[0].width + 5);
    expect(cells[2].x + cells[2].width).toBe(980);
    expect(cells[3].y).toBe(10 + 237 + 6);
    // No room left: no cells.
    expect(sheetCells(100, 100, grid({ marginX: 60 }))).toEqual([]);
  });

  it('reads a mirrored sheet (backs for double-sided printing) right to left', () => {
    const cells = sheetCells(300, 100, grid({ columns: 3, rows: 1, count: 2, mirror: true }));
    expect(cells.map((c) => [c.x, c.used])).toEqual([
      [200, true],
      [100, true],
      [0, false],
    ]);
  });

  it('keeps the count in range when the grid changes; a full grid stays full', () => {
    expect(resizeSheetGrid(grid({ columns: 3, rows: 3, count: 9 }), 4, 3).count).toBe(12);
    expect(resizeSheetGrid(grid({ columns: 3, rows: 3, count: 7 }), 4, 3).count).toBe(7);
    expect(resizeSheetGrid(grid({ columns: 3, rows: 3, count: 7 }), 2, 3).count).toBe(6);
    expect(resizeSheetGrid(grid(), 0, 99)).toMatchObject({ columns: 1, rows: 30, count: 30 });
  });

  it('gives the card height for the shape of a cell', () => {
    expect(cardHeightFor({ width: 250, height: 350 }, 100)).toBe(140);
    expect(cardHeightFor({ width: 1000, height: 1 }, 100)).toBe(10);
  });
});
