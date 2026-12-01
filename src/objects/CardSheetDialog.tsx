import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckboxField, Field, FileButton } from '../components/fields';
import { Icon } from '../components/Icon';
import { IMAGE_ACCEPT } from '../components/upload';
import {
  DEFAULT_SHEET_GRID,
  MAX_SHEET_COLUMNS,
  MAX_SHEET_ROWS,
  clampSheetGrid,
  resizeSheetGrid,
  sheetCells,
  type SheetCell,
  type SheetGrid,
} from '../domain/cardSheet';
import { cutSheet, readSheetImage, type SheetImage } from '../persistence/sheetSlicer';
import { errorMessage, toast } from '../state/uiStore';

/** What the dialog cut out: one face per card (in reading order) and optionally a back for each, first to last. */
export interface CutCards {
  names: string[];
  faceIds: string[];
  backIds: string[];
  /** Pixel size of a front cell (its shape). */
  cell: { width: number; height: number };
  /** Make the holder's cards the shape of the cells. */
  setSize: boolean;
}

/** A number input that applies every valid number at once (so the grid preview follows the typing). */
function GridNumber({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setDraft(String(value));
  }
  return (
    <Field label={label}>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange(n);
        }}
        onBlur={() => setDraft(String(value))}
      />
    </Field>
  );
}

/** The sheet with its cut lines: numbered cells become cards, greyed-out ones are skipped. */
function SheetPreview({ sheet, cells, label }: { sheet: SheetImage; cells: SheetCell[]; label: string }) {
  const font = cells.length ? Math.max(8, Math.min(cells[0].width, cells[0].height) * 0.22) : 10;
  return (
    <div className="sheet-preview" role="img" aria-label={label}>
      <img src={sheet.url} alt="" draggable={false} />
      <svg viewBox={`0 0 ${sheet.width} ${sheet.height}`} preserveAspectRatio="none" aria-hidden="true">
        {cells.map((c) => (
          <g key={c.index} className={c.used ? 'sheet-cell' : 'sheet-cell is-unused'}>
            <rect x={c.x} y={c.y} width={c.width} height={c.height} vectorEffect="non-scaling-stroke" />
            {c.used ? (
              <text x={c.x + c.width / 2} y={c.y + c.height / 2} fontSize={font} textAnchor="middle" dominantBaseline="central">
                {c.index + 1}
              </text>
            ) : (
              <path
                d={`M${c.x} ${c.y}L${c.x + c.width} ${c.y + c.height}M${c.x + c.width} ${c.y}L${c.x} ${c.y + c.height}`}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Choosing a sheet image and the grid it is cut along. */
function SheetFields({
  title,
  sheet,
  grid,
  onSheet,
  onGrid,
  mirrorOption,
  testId,
}: {
  title: string;
  sheet: SheetImage | null;
  grid: SheetGrid;
  onSheet: (s: SheetImage) => void;
  onGrid: (g: SheetGrid) => void;
  mirrorOption?: boolean;
  testId: string;
}) {
  const cells = sheet ? sheetCells(sheet.width, sheet.height, grid) : [];
  const used = cells.filter((c) => c.used);
  const set = (patch: Partial<SheetGrid>) => onGrid(clampSheetGrid({ ...grid, ...patch }));
  return (
    <div className="inspector-subsection" role="group" aria-label={title}>
      <h4>{title}</h4>
      <div className="image-field">
        <span className="image-field-name">{sheet ? `${sheet.name} (${sheet.width} × ${sheet.height} px)` : 'No image'}</span>
        <FileButton
          label={sheet ? 'Replace' : 'Choose image'}
          ariaLabel={`${sheet ? 'Replace' : 'Choose'} ${title.toLowerCase()} image`}
          icon="upload"
          accept={IMAGE_ACCEPT}
          className="btn btn-small"
          testId={testId}
          onFiles={async (files) => {
            try {
              onSheet(await readSheetImage(files[0]));
            } catch (err) {
              toast(errorMessage(err), 'error');
            }
          }}
        />
      </div>
      <div className="field-grid field-grid-3">
        <GridNumber
          label="Columns"
          value={grid.columns}
          min={1}
          max={MAX_SHEET_COLUMNS}
          onChange={(n) => onGrid(resizeSheetGrid(grid, n, grid.rows))}
        />
        <GridNumber
          label="Rows"
          value={grid.rows}
          min={1}
          max={MAX_SHEET_ROWS}
          onChange={(n) => onGrid(resizeSheetGrid(grid, grid.columns, n))}
        />
        <GridNumber
          label="Number of cards"
          value={grid.count}
          min={1}
          max={grid.columns * grid.rows}
          onChange={(count) => set({ count })}
        />
      </div>
      <details className="sheet-spacing">
        <summary>Margins and gaps (in pixels of the image)</summary>
        <div className="field-grid">
          <GridNumber label="Margin left / right" value={grid.marginX} min={0} max={100_000} onChange={(marginX) => set({ marginX })} />
          <GridNumber label="Margin top / bottom" value={grid.marginY} min={0} max={100_000} onChange={(marginY) => set({ marginY })} />
          <GridNumber label="Gap between columns" value={grid.gapX} min={0} max={100_000} onChange={(gapX) => set({ gapX })} />
          <GridNumber label="Gap between rows" value={grid.gapY} min={0} max={100_000} onChange={(gapY) => set({ gapY })} />
        </div>
      </details>
      {mirrorOption && (
        <CheckboxField
          label="Mirror each row (backs printed for double-sided printing)"
          checked={!!grid.mirror}
          onChange={(mirror) => onGrid({ ...grid, mirror })}
        />
      )}
      {sheet && (
        <>
          <SheetPreview sheet={sheet} cells={cells} label={`${title} with cut lines`} />
          <p className="hint" aria-live="polite">
            {used.length
              ? `${used.length} card${used.length === 1 ? '' : 's'} of ${used[0].width} × ${used[0].height} px, numbered in the order they are added` +
                (used.length < cells.length ? `; the ${cells.length - used.length} crossed-out cell(s) are skipped.` : '.')
              : 'The margins and gaps leave no room for cards.'}
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Cuts a sheet image (e.g. a print-and-play page) into card faces along a grid, optionally with a second sheet for
 * the backs. Nothing is stored until *Add cards*.
 */
export function CardSheetDialog({
  setSizeDefault,
  onAdd,
  onClose,
}: {
  setSizeDefault: boolean;
  onAdd: (cards: CutCards) => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const [front, setFront] = useState<SheetImage | null>(null);
  const [frontGrid, setFrontGrid] = useState<SheetGrid>(DEFAULT_SHEET_GRID);
  const [backMode, setBackMode] = useState<'holder' | 'sheet'>('holder');
  const [back, setBack] = useState<SheetImage | null>(null);
  const [backGrid, setBackGrid] = useState<SheetGrid>(DEFAULT_SHEET_GRID);
  const [setSize, setSetSize] = useState(setSizeDefault);
  const [progress, setProgress] = useState<string | null>(null);
  const firstRef = useRef<HTMLDivElement>(null);
  useEffect(() => firstRef.current?.querySelector('button')?.focus(), []);
  // Cutting takes a while: hand the result to the latest callback (the holder may have been edited meanwhile).
  const onAddRef = useRef(onAdd);
  useEffect(() => {
    onAddRef.current = onAdd;
  });
  // Preview URLs of every sheet chosen, released when the dialog closes.
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const list = urls.current;
    return () => list.splice(0).forEach((u) => URL.revokeObjectURL(u));
  }, []);
  const kept = (s: SheetImage) => {
    urls.current.push(s.url);
    return s;
  };

  const busy = progress !== null;
  const fronts = front ? sheetCells(front.width, front.height, frontGrid).filter((c) => c.used) : [];
  const useBacks = backMode === 'sheet' && !!back;
  const backs = useBacks ? sheetCells(back.width, back.height, backGrid).filter((c) => c.used) : [];
  const ready = fronts.length > 0 && (backMode === 'holder' || backs.length > 0);
  const close = () => {
    if (!busy) onClose();
  };

  const add = async () => {
    if (!front || !ready || busy) return;
    const total = fronts.length + backs.length;
    try {
      setProgress(`0 / ${total}`);
      const faceIds = await cutSheet(front, fronts, (n) => setProgress(`${n} / ${total}`));
      const backIds = useBacks ? await cutSheet(back, backs, (n) => setProgress(`${fronts.length + n} / ${total}`)) : [];
      onAddRef.current({
        names: fronts.map((c) => `${front.name} ${c.index + 1}`),
        faceIds,
        backIds,
        cell: { width: fronts[0].width, height: fronts[0].height },
        setSize,
      });
    } catch (err) {
      toast(errorMessage(err), 'error');
      setProgress(null);
    }
  };

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="modal modal-wide sheet-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            close();
          }
        }}
      >
        <h2 id={titleId}>Cut cards from a sheet</h2>
        <div className="sheet-scroll" ref={firstRef}>
          <p className="modal-message">
            Choose an image with several cards on it (e.g. a print-and-play page), then say how many columns and rows of cards it has and
            how many of the cells are cards (cells after that, e.g. blank ones at the end, are skipped).
          </p>
          <SheetFields
            title="Front sheet"
            sheet={front}
            grid={frontGrid}
            onSheet={(s) => setFront(kept(s))}
            onGrid={setFrontGrid}
            testId="sheet-front-input"
          />
          <div className="inspector-subsection" role="radiogroup" aria-label="Backs">
            <h4>Backs</h4>
            <label className="checkbox">
              <input type="radio" name={`${titleId}-backs`} checked={backMode === 'holder'} onChange={() => setBackMode('holder')} />
              <span>One back for every card (the holder&apos;s card back)</span>
            </label>
            <label className="checkbox">
              <input
                type="radio"
                name={`${titleId}-backs`}
                checked={backMode === 'sheet'}
                onChange={() => {
                  // The back sheet usually has the front sheet's layout: start from it.
                  if (!back) setBackGrid({ ...frontGrid, mirror: backGrid.mirror });
                  setBackMode('sheet');
                }}
              />
              <span>Cut the backs from a second sheet image</span>
            </label>
          </div>
          {backMode === 'sheet' && (
            <>
              <SheetFields
                title="Back sheet"
                sheet={back}
                grid={backGrid}
                onSheet={(s) => setBack(kept(s))}
                onGrid={setBackGrid}
                mirrorOption
                testId="sheet-back-input"
              />
              {backs.length > 0 && fronts.length > 0 && backs.length !== fronts.length && (
                <p className="hint">
                  {backs.length < fronts.length
                    ? `${backs.length} backs for ${fronts.length} cards: the last ${fronts.length - backs.length} card(s) use the holder's card back.`
                    : `${backs.length} backs for ${fronts.length} cards: the last ${backs.length - fronts.length} back(s) are not used.`}
                </p>
              )}
            </>
          )}
          <CheckboxField label="Make the holder's cards the shape of the cut cards" checked={setSize} onChange={setSetSize} />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={() => void add()}>
            <Icon name="scissors" size={16} />
            {busy ? `Cutting… ${progress}` : fronts.length ? `Add ${fronts.length} card${fronts.length === 1 ? '' : 's'}` : 'Add cards'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
