/** Cutting a sheet image (e.g. a print-and-play page) into cards: the grid of cells, in pixels of the image. */

export const MAX_SHEET_COLUMNS = 30;
export const MAX_SHEET_ROWS = 30;

export interface SheetGrid {
  columns: number;
  rows: number;
  /** How many cells hold a card, counted in reading order (the rest of the sheet, e.g. blank cells at the end, is skipped). */
  count: number;
  /** Empty border on the left and right / at the top and bottom of the image, in image pixels. */
  marginX: number;
  marginY: number;
  /** Space between two columns / two rows, in image pixels. */
  gapX: number;
  gapY: number;
  /** Each row is read right to left (the back sheet of a double-sided print, mirrored against its front sheet). */
  mirror?: boolean;
}

export interface SheetCell {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Position in reading order (0-based). */
  index: number;
  /** One of the first `count` cells, i.e. it becomes a card. */
  used: boolean;
}

export const DEFAULT_SHEET_GRID: SheetGrid = { columns: 3, rows: 3, count: 9, marginX: 0, marginY: 0, gapX: 0, gapY: 0 };

const clampInt = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(v) ? v : min)));

/** The grid with every number in range: 1–30 columns and rows, 1–(columns × rows) cards, margins and gaps ≥ 0. */
export function clampSheetGrid(grid: SheetGrid): SheetGrid {
  const columns = clampInt(grid.columns, 1, MAX_SHEET_COLUMNS);
  const rows = clampInt(grid.rows, 1, MAX_SHEET_ROWS);
  return {
    ...grid,
    columns,
    rows,
    count: clampInt(grid.count, 1, columns * rows),
    marginX: clampInt(grid.marginX, 0, 100_000),
    marginY: clampInt(grid.marginY, 0, 100_000),
    gapX: clampInt(grid.gapX, 0, 100_000),
    gapY: clampInt(grid.gapY, 0, 100_000),
  };
}

/**
 * Changes the number of columns / rows; a grid that used every cell keeps using every cell, otherwise the card
 * count only shrinks to fit.
 */
export function resizeSheetGrid(grid: SheetGrid, columns: number, rows: number): SheetGrid {
  const all = grid.count === grid.columns * grid.rows;
  const sized = clampSheetGrid({ ...grid, columns, rows });
  return all ? { ...sized, count: sized.columns * sized.rows } : sized;
}

/**
 * Every cell of the grid on an image of `width` × `height` pixels, in reading order (left to right, or right to
 * left when mirrored, then top to bottom), with whole-pixel edges. Empty when the margins and gaps leave no room.
 */
export function sheetCells(width: number, height: number, grid: SheetGrid): SheetCell[] {
  const g = clampSheetGrid(grid);
  const cellW = (width - 2 * g.marginX - (g.columns - 1) * g.gapX) / g.columns;
  const cellH = (height - 2 * g.marginY - (g.rows - 1) * g.gapY) / g.rows;
  if (!(cellW >= 1 && cellH >= 1)) return [];
  const cells: SheetCell[] = [];
  for (let row = 0; row < g.rows; row++) {
    for (let i = 0; i < g.columns; i++) {
      const col = g.mirror ? g.columns - 1 - i : i;
      const x0 = Math.round(g.marginX + col * (cellW + g.gapX));
      const y0 = Math.round(g.marginY + row * (cellH + g.gapY));
      const x1 = Math.round(g.marginX + col * (cellW + g.gapX) + cellW);
      const y1 = Math.round(g.marginY + row * (cellH + g.gapY) + cellH);
      const index = cells.length;
      cells.push({ x: x0, y: y0, width: x1 - x0, height: y1 - y0, index, used: index < g.count });
    }
  }
  return cells;
}

/** Height of a card `width` wide with the shape of `cell`, kept within the card size limits. */
export function cardHeightFor(cell: { width: number; height: number }, width: number): number {
  return Math.min(2000, Math.max(10, Math.round((width * cell.height) / cell.width)));
}
