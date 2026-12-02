import { useEffect, useState } from 'react';
import { Icon, type IconName } from '../../components/Icon';
import { fitToScene, zoomIn, zoomOut, zoomReset } from '../../canvas/actions';
import { isLightColor } from '../../canvas/colors';
import { PALETTE_COLORS } from '../../domain/objects';
import { STAMP_LABELS, STAMP_SHAPES, STAMP_SIZES, stampStroke, type StampShape } from '../../domain/stamps';
import { useTableStore, type Tool } from '../../state/tableStore';
import { usePaletteToggle } from './paletteItems';

const TOOLS: { tool: Tool; label: string; icon: IconName; key: string }[] = [
  { tool: 'select', label: 'Select / move', icon: 'select', key: 'V' },
  { tool: 'pan', label: 'Pan', icon: 'pan', key: 'H' },
  { tool: 'pen', label: 'Pen', icon: 'pen', key: 'P' },
  { tool: 'stamp', label: 'Stamp (tick, cross, circle…)', icon: 'stamp', key: 'M' },
  { tool: 'eraser', label: 'Eraser', icon: 'eraser', key: 'E' },
  { tool: 'text', label: 'Text', icon: 'text', key: 'T' },
];

const PEN_WIDTHS = [2, 4, 8, 14];
const FONT_SIZES = [12, 16, 20, 28, 36, 48, 64, 96];
const MIN_STAMP_SIZE = 4;
const MAX_SIZE = 400;
const MIN_FONT_SIZE = 6;

/** Small preview of a stamp shape for its button. */
function StampPreview({ shape, color }: { shape: StampShape; color: string }) {
  const s = stampStroke(shape, { x: 12, y: 12 }, 18, color, '');
  const pts = s.points.length === 2 ? [...s.points, s.points[0] + 0.01, s.points[1]] : s.points;
  const d = pts.reduce((acc, v, i) => (i % 2 === 0 ? `${acc}${i === 0 ? 'M' : 'L'}${v} ` : `${acc}${v} `), '');
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A preset size, or "Custom…" with a number field for any size from `min` to `max` (px). */
function SizePicker({
  label,
  value,
  presets,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  presets: number[];
  min: number;
  max: number;
  onChange: (size: number) => void;
}) {
  const [customPicked, setCustomPicked] = useState(false);
  const custom = customPicked || !presets.includes(value);
  // While typing, the text as entered (it may be out of range for a moment); otherwise the current size.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="size-picker">
      <label className="inline-select">
        <span className="sr-only">{label}</span>
        <select
          value={custom ? 'custom' : String(value)}
          onChange={(e) => {
            if (e.target.value === 'custom') return setCustomPicked(true);
            setCustomPicked(false);
            onChange(Number(e.target.value));
          }}
        >
          {presets.map((s) => (
            <option key={s} value={s}>
              {s}px
            </option>
          ))}
          <option value="custom">Custom…</option>
        </select>
      </label>
      {custom && (
        <label className="size-custom">
          <input
            type="number"
            aria-label={`${label} (custom, px)`}
            min={min}
            max={max}
            step={1}
            value={draft ?? String(value)}
            onChange={(e) => {
              setDraft(e.target.value);
              const n = Math.round(Number(e.target.value));
              if (e.target.value.trim() !== '' && n >= min && n <= max) onChange(n);
            }}
            onBlur={() => setDraft(null)}
          />
          <span>px</span>
        </label>
      )}
    </div>
  );
}

function ToolOptions({ onClose }: { onClose: () => void }) {
  const tool = useTableStore((s) => s.tool);
  const pen = useTableStore((s) => s.pen);
  const setPen = useTableStore((s) => s.setPen);
  const textStyle = useTableStore((s) => s.textStyle);
  const setTextStyle = useTableStore((s) => s.setTextStyle);
  const stamp = useTableStore((s) => s.stamp);
  const setStamp = useTableStore((s) => s.setStamp);
  const eraserRadius = useTableStore((s) => s.eraserRadius);
  const setEraserRadius = useTableStore((s) => s.setEraserRadius);
  const eraserMode = useTableStore((s) => s.eraserMode);
  const setEraserMode = useTableStore((s) => s.setEraserMode);
  if (tool !== 'pen' && tool !== 'text' && tool !== 'eraser' && tool !== 'stamp') return null;
  const close = (
    <button
      type="button"
      className="hud-btn tool-options-close"
      aria-label="Close tool options"
      title="Close (click the tool again to show its options)"
      onClick={onClose}
    >
      <Icon name="close" size={14} />
    </button>
  );

  if (tool === 'eraser') {
    return (
      <div className="tool-options" aria-label="Eraser options">
        {close}
        <div className="swatches" role="group" aria-label="Eraser mode">
          <button
            type="button"
            className={`chip ${eraserMode === 'whole' ? 'is-active' : ''}`}
            aria-pressed={eraserMode === 'whole'}
            title="Erase every stroke the eraser touches, whole"
            onClick={() => setEraserMode('whole')}
          >
            Whole strokes
          </button>
          <button
            type="button"
            className={`chip ${eraserMode === 'partial' ? 'is-active' : ''}`}
            aria-pressed={eraserMode === 'partial'}
            title="Erase only where the eraser goes, cutting strokes there (text is still erased whole)"
            onClick={() => setEraserMode('partial')}
          >
            Partial
          </button>
        </div>
        <label className="inline-range">
          <span>Size</span>
          <input type="range" min={4} max={40} value={eraserRadius} onChange={(e) => setEraserRadius(Number(e.target.value))} />
        </label>
      </div>
    );
  }
  const color = tool === 'text' ? textStyle.color : tool === 'stamp' ? stamp.color : pen.color;
  const setColor = (c: string) =>
    tool === 'text' ? setTextStyle({ color: c }) : tool === 'stamp' ? setStamp({ color: c }) : setPen({ color: c });
  const label = tool === 'pen' ? 'Pen options' : tool === 'stamp' ? 'Stamp options' : 'Text options';
  return (
    <div className="tool-options" aria-label={label}>
      {close}
      <div className="swatches">
        {PALETTE_COLORS.slice(0, 8).map((c) => (
          <button
            key={c}
            type="button"
            className={`swatch ${color === c ? 'is-active' : ''}`}
            style={{ background: c }}
            aria-label={`Colour ${c}`}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
          />
        ))}
        <input type="color" className="swatch-custom" aria-label="Custom colour" value={color} onChange={(e) => setColor(e.target.value)} />
      </div>
      {tool === 'stamp' ? (
        <>
          <div className="swatches" role="group" aria-label="Stamp shape">
            {STAMP_SHAPES.map((shape) => (
              <button
                key={shape}
                type="button"
                className={`width-btn stamp-btn ${isLightColor(stamp.color) ? 'on-dark' : 'on-light'} ${stamp.shape === shape ? 'is-active' : ''}`}
                aria-label={`Stamp: ${STAMP_LABELS[shape]}`}
                aria-pressed={stamp.shape === shape}
                title={STAMP_LABELS[shape]}
                onClick={() => setStamp({ shape })}
              >
                <StampPreview shape={shape} color={stamp.color} />
              </button>
            ))}
          </div>
          <SizePicker
            label="Stamp size"
            value={stamp.size}
            presets={STAMP_SIZES}
            min={MIN_STAMP_SIZE}
            max={MAX_SIZE}
            onChange={(size) => setStamp({ size })}
          />
        </>
      ) : tool === 'pen' ? (
        <div className="swatches">
          {PEN_WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              className={`width-btn ${pen.width === w ? 'is-active' : ''}`}
              aria-label={`Pen width ${w}`}
              aria-pressed={pen.width === w}
              onClick={() => setPen({ width: w })}
            >
              <span style={{ width: Math.min(18, w + 2), height: Math.min(18, w + 2) }} />
            </button>
          ))}
          <button
            type="button"
            className={`chip ${pen.opacity < 1 ? 'is-active' : ''}`}
            aria-pressed={pen.opacity < 1}
            title="Highlighter (semi-transparent)"
            onClick={() => setPen({ opacity: pen.opacity < 1 ? 1 : 0.4 })}
          >
            Highlight
          </button>
          <button
            type="button"
            className={`chip ${pen.straight ? 'is-active' : ''}`}
            aria-pressed={pen.straight}
            title="Straight line: drag from one end of the line to the other"
            onClick={() => setPen({ straight: !pen.straight })}
          >
            Straight line
          </button>
        </div>
      ) : (
        <SizePicker
          label="Font size"
          value={textStyle.fontSize}
          presets={FONT_SIZES}
          min={MIN_FONT_SIZE}
          max={MAX_SIZE}
          onChange={(fontSize) => setTextStyle({ fontSize })}
        />
      )}
    </div>
  );
}

/** Whether the browser is showing the page full screen; follows Esc / F11 and other ways of leaving. */
function useFullscreen(): boolean {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const sync = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  return on;
}

function toggleFullscreen() {
  const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  done.catch(() => {
    // Refused (e.g. not allowed in an embedded page): nothing to do.
  });
}

/** The zoom percentage (resets to 100%); its own component so zooming doesn't re-render the whole tool column. */
function ZoomLevel() {
  const pct = useTableStore((s) => Math.round(s.camera.scale * 100));
  return (
    <button
      type="button"
      className="hud-btn zoom-pct"
      title="Reset to 100% (0)"
      aria-label={`Zoom ${pct}%, reset to 100%`}
      onClick={zoomReset}
      data-testid="zoom-level"
    >
      {pct}%
    </button>
  );
}

/** Compact vertical tool column; collapses to a single button. */
export function Toolbar() {
  const tool = useTableStore((s) => s.tool);
  const setTool = useTableStore((s) => s.setTool);
  const mode = useTableStore((s) => s.mode);
  const open = useTableStore((s) => s.ui.toolbarOpen);
  const showGrid = useTableStore((s) => s.ui.showGrid);
  const snapToGrid = useTableStore((s) => s.ui.snapToGrid);
  const cameraLocked = useTableStore((s) => s.ui.cameraLocked);
  const freePlace = useTableStore((s) => s.ui.freePlace);
  const setUi = useTableStore((s) => s.setUi);
  const { open: paletteOpen, toggle: togglePalette } = usePaletteToggle();
  const fullscreen = useFullscreen();
  // The tool whose options panel was closed; picking another tool (or the same one again) shows it again.
  const [optionsClosedFor, setOptionsClosedFor] = useState<Tool | null>(null);
  const activeTool = TOOLS.find((t) => t.tool === tool)!;
  const freePlaceButton = (
    <button
      type="button"
      className={`hud-btn ${freePlace ? 'is-active' : ''}`}
      aria-pressed={freePlace}
      aria-label="Place freely"
      title={
        freePlace
          ? 'Placing freely: drops never stack, go into holders or snap (like holding Shift). Click to stack again'
          : 'Place freely: drops never stack, go into holders or snap (like holding Shift)'
      }
      onClick={() => setUi({ freePlace: !freePlace })}
    >
      <Icon name="freePlace" size={18} />
    </button>
  );

  if (!open) {
    return (
      <div className="hud-tools is-collapsed">
        <button
          type="button"
          className="hud-btn is-active"
          aria-label={`Show tools (current: ${activeTool.label})`}
          title="Show tools"
          onClick={() => setUi({ toolbarOpen: true })}
        >
          <Icon name={activeTool.icon} size={18} />
        </button>
        {/* Stays in sight while on, so stacking doesn't seem broken with the tools collapsed. */}
        {freePlace && freePlaceButton}
      </div>
    );
  }

  return (
    <div className="hud-tools-wrap">
      <div className="hud-tools" role="toolbar" aria-label="Tools" aria-orientation="vertical">
        {/* At the top, where the collapsed column's "Show tools" button sits, so it opens and closes in one place. */}
        <button
          type="button"
          className="hud-btn"
          aria-label="Collapse tools"
          title="Collapse tools"
          onClick={() => setUi({ toolbarOpen: false })}
        >
          <Icon name="chevronLeft" size={18} />
        </button>
        <span className="hud-sep-h" />
        {mode === 'edit' && (
          <>
            <button
              type="button"
              className={`hud-btn hud-btn-add ${paletteOpen ? 'is-active' : ''}`}
              aria-pressed={paletteOpen}
              aria-label="Object palette (A)"
              title="Add objects: open the palette (A)"
              data-palette-toggle
              onClick={togglePalette}
            >
              <Icon name="plus" size={18} />
            </button>
            <span className="hud-sep-h" />
          </>
        )}
        {TOOLS.map((t) => (
          <button
            key={t.tool}
            type="button"
            className={`hud-btn ${tool === t.tool ? 'is-active' : ''}`}
            aria-pressed={tool === t.tool}
            aria-label={`${t.label} (${t.key})`}
            title={`${t.label} (${t.key})`}
            onClick={() => {
              if (t.tool === tool) setOptionsClosedFor(optionsClosedFor === tool ? null : tool);
              else {
                setTool(t.tool);
                setOptionsClosedFor(null);
              }
            }}
          >
            <Icon name={t.icon} size={18} />
          </button>
        ))}
        <span className="hud-sep-h" />
        <button type="button" className="hud-btn" aria-label="Zoom in (+)" title="Zoom in (+)" onClick={zoomIn}>
          <Icon name="zoomIn" size={18} />
        </button>
        <ZoomLevel />
        <button type="button" className="hud-btn" aria-label="Zoom out (-)" title="Zoom out (-)" onClick={zoomOut}>
          <Icon name="zoomOut" size={18} />
        </button>
        <button
          type="button"
          className="hud-btn"
          aria-label="Fit everything (Shift+F)"
          title="Fit everything (Shift+F)"
          onClick={fitToScene}
        >
          <Icon name="fit" size={18} />
        </button>
        {document.fullscreenEnabled && (
          <button
            type="button"
            className={`hud-btn ${fullscreen ? 'is-active' : ''}`}
            aria-pressed={fullscreen}
            aria-label="Full screen"
            title={fullscreen ? 'Leave full screen (Esc)' : 'Full screen'}
            onClick={toggleFullscreen}
          >
            <Icon name={fullscreen ? 'fullscreenExit' : 'fullscreen'} size={18} />
          </button>
        )}
        {mode === 'edit' && (
          <button
            type="button"
            className={`hud-btn ${showGrid ? 'is-active' : ''}`}
            aria-pressed={showGrid}
            aria-label="Toggle grid"
            title="Toggle grid (spacing: More menu → Grid)"
            onClick={() => setUi({ showGrid: !showGrid })}
          >
            <Icon name="grid" size={18} />
          </button>
        )}
        {mode === 'edit' && (
          <button
            type="button"
            className={`hud-btn ${snapToGrid ? 'is-active' : ''}`}
            aria-pressed={snapToGrid}
            aria-label="Snap to grid (G)"
            title="Snap to grid: moved, resized and added objects line up with the grid; Shift places freely (G)"
            onClick={() => setUi({ snapToGrid: !snapToGrid })}
          >
            <Icon name="magnet" size={18} />
          </button>
        )}
        <span className="hud-sep-h" />
        <button
          type="button"
          className={`hud-btn ${cameraLocked ? 'is-active' : ''}`}
          aria-pressed={cameraLocked}
          aria-label="Lock camera: dragging never pans (C)"
          title={
            cameraLocked
              ? 'Camera locked: dragging the table does not pan; in Edit mode it selects (C)'
              : 'Lock camera: dragging the table does not pan; in Edit mode it selects (C)'
          }
          onClick={() => setUi({ cameraLocked: !cameraLocked })}
        >
          <Icon name={cameraLocked ? 'moveOff' : 'move'} size={18} />
        </button>
        {freePlaceButton}
      </div>
      {optionsClosedFor !== tool && <ToolOptions onClose={() => setOptionsClosedFor(tool)} />}
    </div>
  );
}
