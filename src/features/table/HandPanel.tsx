import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AssetThumb } from '../../components/AssetThumb';
import { Dropdown } from '../../components/Dropdown';
import { CheckboxField, ColorField, NumberField, OpacityField } from '../../components/fields';
import { Icon } from '../../components/Icon';
import { pickedIds } from '../../domain/buttons';
import { cardTextColor } from '../../domain/cards';
import { handPanelCommand, handPanelLook, handRow } from '../../domain/hand';
import { cardTurnOf, drawnFaceUp, handOf, normalizeAngle, ownerDeckOf, resolveCardLook } from '../../domain/objects';
import { rotatedBox } from '../../domain/rules';
import { findStep } from '../../domain/steps';
import {
  HAND_CARD_HEIGHT_RANGE,
  HAND_PANEL_WIDTH_RANGE,
  type CardDef,
  type DeckObject,
  type HandPanelLook,
  type TabletopObject,
} from '../../domain/types';
import { pickOnTable } from '../../canvas/actions';
import { isLightColor } from '../../canvas/colors';
import { HandCardPreview } from './HandCardPreview';
import {
  HAND_CARD_ATTR,
  HAND_ROW_ATTR,
  handSlotAt,
  moveInHand,
  overHand,
  removeHand,
  returnHandToHolders,
  sortHand,
  takeFromHandAt,
  turnHandCards,
} from '../../canvas/handActions';
import { useTableStore } from '../../state/tableStore';

const GAP = 6;
const DRAG_SLOP = 5;
/** How long the mouse rests on a card before it shows enlarged (as on the table). */
const HOVER_ZOOM_DELAY_MS = 250;
/** Room the row leaves above and below its cards (they rise a little when hovered). */
const ROW_PAD = 8;
/** Height of the panel without its cards: header, padding, border. */
const PANEL_CHROME_H = 50;
/** Part of the window height the cards may take at most, so a big hand still fits on a small screen. */
const MAX_SCREEN_SHARE = 0.4;

type ResizeEdge = 'n' | 'w' | 'e' | 'nw' | 'ne';
const RESIZE_EDGES: readonly ResizeEdge[] = ['n', 'w', 'e', 'nw', 'ne'];

interface Placed {
  card: CardDef;
  left: number;
  /** Width of the card's place in the row: the box around the card as it is turned. */
  width: number;
  /** The card's own size in the row (before it is turned) and how far it is turned (clockwise degrees). */
  cardW: number;
  cardH: number;
  turn: number;
  backAssetId?: string;
  backColor: string;
}

/**
 * Lays the row out left to right; when the cards don't fit, they overlap evenly (like a hand of cards). Every card is
 * turned as it lies in the hand (`cardTurnOf`) and sized so the box around it is `rowH` tall.
 */
function layout(objects: TabletopObject[], hand: DeckObject, rowWidth: number, rowH: number): Placed[] {
  const sized = handRow(hand).map((card) => {
    const look = resolveCardLook(card, hand, ownerDeckOf(objects, card.id));
    const turn = cardTurnOf(hand, card);
    const box = rotatedBox({ width: look.width, height: look.height }, turn);
    const scale = rowH / box.height;
    return {
      card,
      width: Math.max(30, Math.round(box.width * scale)),
      cardW: look.width * scale,
      cardH: look.height * scale,
      turn,
      backAssetId: look.backAssetId,
      backColor: look.backColor,
    };
  });
  if (sized.length === 0) return [];
  const natural = sized.reduce((sum, c) => sum + c.width, 0) + GAP * (sized.length - 1);
  const last = sized[sized.length - 1].width;
  const step = sized.length > 1 && natural > rowWidth ? Math.max(12, (rowWidth - last) / (sized.length - 1)) : Infinity;
  let left = Math.max(0, (rowWidth - Math.min(natural, rowWidth)) / 2);
  return sized.map((c) => {
    const placed = { ...c, left };
    left += Math.min(c.width + GAP, step);
    return placed;
  });
}

/** A card of the hand, turned as it lies there and showing the side it lies on (as it comes out onto the table). */
function HandCard({ placed, faceDown }: { placed: Placed; faceDown: boolean }) {
  const { cardW, cardH, turn } = placed;
  return (
    <span
      className="hand-card-inner"
      style={{ width: cardW, height: cardH, transform: `translate(-50%, -50%)${turn ? ` rotate(${turn}deg)` : ''}` }}
    >
      <HandCardSide placed={placed} faceDown={faceDown} />
    </span>
  );
}

function HandCardSide({ placed, faceDown }: { placed: Placed; faceDown: boolean }) {
  const { card, cardW: width, cardH: height } = placed;
  const size = Math.round(Math.max(width, height));
  if (faceDown) {
    if (placed.backAssetId) {
      return (
        <span className="hand-card-face" style={{ background: placed.backColor }}>
          <AssetThumb assetId={placed.backAssetId} size={size} label="Card back" zoom={false} />
        </span>
      );
    }
    // The table's default back design: a frame and a diamond on the back colour.
    const diamond = Math.round(Math.min(width, height) * 0.22 * Math.SQRT2);
    return (
      <span className="hand-card-face hand-card-back" style={{ background: placed.backColor }} role="img" aria-label="Card back">
        <span className="hand-card-back-frame" />
        <span className="hand-card-back-diamond" style={{ width: diamond, height: diamond }} />
      </span>
    );
  }
  return card.faceAssetId ? (
    <span className="hand-card-face" style={{ background: card.faceColor }}>
      <AssetThumb assetId={card.faceAssetId} size={size} label={card.name} zoom={false} />
    </span>
  ) : (
    <span
      className="hand-card-face hand-card-text"
      style={{ background: card.faceColor, color: cardTextColor(card.faceText), fontSize: Math.max(11, Math.round(height * 0.13)) }}
    >
      {card.faceText || card.name}
    </span>
  );
}

/**
 * The player's hand (ADR-0042): its cards in a row at the bottom of the screen, whatever the camera does. Cards dragged
 * onto it go in (see `ObjectNode`); a card dragged within the row moves there, dragged out of it lands on the table
 * (handed over to a normal drag). Each card shows the side it lies on; double-click turns it over.
 */
export function HandPanel({ besideDrawer }: { besideDrawer: boolean }) {
  const table = useTableStore((s) => s.history.present);
  const objects = table.objects;
  const hand = handOf(objects);
  const hasHand = !!hand;
  const open = useTableStore((s) => s.ui.handOpen);
  const mode = useTableStore((s) => s.mode);
  const handDrop = useTableStore((s) => s.handDrop);
  const tableDragging = useTableStore((s) => !!s.draggingId);
  const picking = useTableStore((s) => s.picking);
  const rowRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [rowWidth, setRowWidth] = useState(600);
  const [screenH, setScreenH] = useState(() => window.innerHeight);
  const [reorder, setReorder] = useState<{ id: string; slot: number } | null>(null);
  // A card being taken out keeps its (hidden) element until the pointer is released: a touch's events go to the element
  // it started on, and once that is removed they no longer reach the window, where Konva follows the drag.
  const [outgoing, setOutgoing] = useState<(Placed & { index: number }) | null>(null);
  // Size shown while an edge of the panel is dragged in Edit mode (saved on release).
  const [resizing, setResizing] = useState<{ cardHeight: number; width: number } | null>(null);
  // The card the mouse rests on, shown enlarged like on the table (`HandCardPreview`).
  const [zoomed, setZoomed] = useState<{ id: string; rect: DOMRect } | null>(null);
  const zoomTimer = useRef<number | undefined>(undefined);
  const drag = useRef<{ id: string; pointerId: number; x: number; y: number; moved: boolean; slot: number | null } | null>(null);
  const stopDrag = useRef<() => void>(() => undefined);

  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const measure = () => setRowWidth(el.clientWidth);
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [open, hasHand]);

  useEffect(() => {
    const onResize = () => setScreenH(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const look = hand ? handPanelLook(hand) : null;
  const cardH = Math.round(
    Math.min(resizing?.cardHeight ?? look?.cardHeight ?? 0, Math.max(HAND_CARD_HEIGHT_RANGE[0], screenH * MAX_SCREEN_SHARE)),
  );

  // Toasts move up above the open hand.
  const shown = hasHand && open;
  useEffect(() => {
    document.body.classList.toggle('has-hand', shown);
    document.body.style.setProperty('--hand-h', `${cardH + ROW_PAD + PANEL_CHROME_H}px`);
    return () => {
      document.body.classList.remove('has-hand');
      document.body.style.removeProperty('--hand-h');
    };
  }, [shown, cardH]);
  useEffect(() => () => stopDrag.current(), []);
  useEffect(() => () => window.clearTimeout(zoomTimer.current), []);

  if (!hand || !look) return null;
  const n = hand.cards.length;
  const button = picking ? objects.find((o) => o.id === picking.buttonId) : undefined;
  const step = picking && button?.kind === 'button' ? findStep(button.steps, picking.stepId) : undefined;
  const picked = !!picking && !!step && pickedIds(step, picking.field).includes(hand.id);

  if (!open) {
    return (
      <button
        type="button"
        className={`hud-btn hand-tab ${picking ? 'is-pickable' : ''} ${picked ? 'is-picked' : ''}`}
        aria-label={`Show hand (${n} card${n === 1 ? '' : 's'})`}
        title="Show hand"
        onClick={() => (picking ? pickOnTable([hand.id], 'toggle') : useTableStore.getState().setUi({ handOpen: true }))}
      >
        <Icon name="hand" size={15} /> Hand ({n}) <Icon name="chevronUp" size={14} />
      </button>
    );
  }

  const placed = layout(objects, hand, rowWidth, cardH);
  const marker = reorder?.slot ?? (tableDragging ? handDrop : null);
  const markerX =
    marker === null
      ? null
      : placed.length === 0
        ? rowWidth / 2
        : marker >= placed.length
          ? placed[placed.length - 1].left + placed[placed.length - 1].width + GAP / 2
          : placed[marker].left - GAP / 2;

  const onPointerDown = (e: React.PointerEvent, cardId: string) => {
    const s = useTableStore.getState();
    if (e.button !== 0 || s.tool !== 'select' || s.picking) return;
    // No preventDefault: it would stop the mouse events that Konva drags the card with once it leaves the hand.
    stopDrag.current();
    drag.current = { id: cardId, pointerId: e.pointerId, x: e.clientX, y: e.clientY, moved: false, slot: null };
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.pointerId) return;
      if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < DRAG_SLOP) return;
      d.moved = true;
      if (overHand(ev.clientX, ev.clientY)) {
        d.slot = handSlotAt(ev.clientX);
        setReorder({ id: d.id, slot: d.slot });
        return;
      }
      // Out of the row: the card comes out onto the table and keeps following the pointer there.
      cleanup();
      const index = placed.findIndex((p) => p.card.id === d.id);
      if (index >= 0) {
        flushSync(() => setOutgoing({ ...placed[index], index }));
        keepOutgoingUntilRelease(ev.pointerType === 'touch');
      }
      takeFromHandAt(d.id, { x: ev.clientX, y: ev.clientY }, ev);
    };
    const up = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d || ev.pointerId !== d.pointerId) return;
      cleanup();
      if (d.moved && d.slot !== null) moveInHand(d.id, d.slot);
    };
    const cleanup = () => {
      drag.current = null;
      setReorder(null);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      stopDrag.current = () => undefined;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    stopDrag.current = cleanup;
  };

  /** Drops the hidden element of the card taken out once the pointer is released (a touch: once every finger is up). */
  const keepOutgoingUntilRelease = (touch: boolean) => {
    const events = touch ? (['touchend', 'touchcancel'] as const) : (['pointerup', 'pointercancel'] as const);
    const release = (ev: Event) => {
      if ('touches' in ev && (ev as TouchEvent).touches.length > 0) return;
      done();
    };
    const done = () => {
      events.forEach((t) => window.removeEventListener(t, release));
      setOutgoing(null);
      stopDrag.current = () => undefined;
    };
    events.forEach((t) => window.addEventListener(t, release));
    stopDrag.current = done;
  };

  const startResize = (e: React.PointerEvent<HTMLElement>, edge: ResizeEdge) => {
    if (e.button !== 0 || !panelRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const start = { x: e.clientX, y: e.clientY, width: panelRef.current.getBoundingClientRect().width, cardHeight: cardH };
    let size = { cardHeight: start.cardHeight, width: Math.round(start.width) };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      // The panel stays centred, so a side edge moves both sides.
      const width = edge.includes('e') ? start.width + 2 * dx : edge.includes('w') ? start.width - 2 * dx : start.width;
      const cardHeight = edge.includes('n') ? start.cardHeight - dy : start.cardHeight;
      size = {
        width: Math.round(Math.min(HAND_PANEL_WIDTH_RANGE[1], Math.max(HAND_PANEL_WIDTH_RANGE[0], width))),
        cardHeight: Math.round(Math.min(HAND_CARD_HEIGHT_RANGE[1], Math.max(HAND_CARD_HEIGHT_RANGE[0], cardHeight))),
      };
      setResizing(size);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      setResizing(null);
      const current = handOf(useTableStore.getState().history.present.objects);
      const change: HandPanelLook = {};
      if (edge.includes('n')) change.cardHeight = size.cardHeight;
      if (edge !== 'n') change.width = size.width;
      const cmd = current && ev.type === 'pointerup' ? handPanelCommand(current, change) : null;
      if (cmd) useTableStore.getState().dispatch(cmd);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  const editLook = (change: HandPanelLook, coalesceKey?: string) => {
    const cmd = handPanelCommand(hand, change);
    if (cmd) useTableStore.getState().dispatch(cmd, { coalesceKey });
  };
  const setHandCardRotation = (deg: number) => {
    const cardRotation = normalizeAngle(Math.round(deg)) || undefined;
    if (cardRotation !== hand.cardRotation)
      useTableStore.getState().dispatch({ type: 'UpdateObject', id: hand.id, patch: { cardRotation } });
  };
  const width = resizing?.width ?? look.width;
  const rows: (Placed & { leaving?: boolean })[] =
    outgoing && !placed.some((p) => p.card.id === outgoing.card.id)
      ? [...placed.slice(0, outgoing.index), { ...outgoing, leaving: true }, ...placed.slice(outgoing.index)]
      : placed;
  const lightPanel = look.opacity >= 0.5 && isLightColor(look.color);

  /** Mouse only, after a short rest like the table's hover zoom (a touch press would drag the card). */
  const showZoomSoon = (e: React.PointerEvent<HTMLElement>, cardId: string) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.currentTarget;
    window.clearTimeout(zoomTimer.current);
    zoomTimer.current = window.setTimeout(() => setZoomed({ id: cardId, rect: el.getBoundingClientRect() }), HOVER_ZOOM_DELAY_MS);
  };
  const hideZoom = () => {
    window.clearTimeout(zoomTimer.current);
    setZoomed(null);
  };
  const zoomedCard = zoomed && !reorder && !tableDragging && !outgoing && !picking ? hand.cards.find((c) => c.id === zoomed.id) : undefined;

  return (
    <section
      ref={panelRef}
      className={`hand-panel ${besideDrawer ? 'beside-drawer' : ''} ${picking ? 'is-pickable' : ''} ${picked ? 'is-picked' : ''} ${lightPanel ? 'is-light' : ''} ${look.opacity === 0 ? 'is-clear' : ''} ${resizing ? 'is-resizing' : ''}`}
      style={{
        maxWidth: width,
        background: withAlpha(look.color, look.opacity),
        borderColor: withAlpha(look.outlineColor, look.outlineOpacity),
      }}
      aria-label="Hand"
      data-testid="hand-panel"
      onClick={picking ? () => pickOnTable([hand.id], 'toggle') : undefined}
    >
      {mode === 'edit' &&
        !picking &&
        RESIZE_EDGES.map((edge) => (
          <span
            key={edge}
            className={`hand-resize hand-resize-${edge}`}
            data-testid={`hand-resize-${edge}`}
            title={
              edge === 'n' ? 'Drag to change the card size' : edge.length === 1 ? 'Drag to change the width' : 'Drag to change the size'
            }
            aria-hidden="true"
            onPointerDown={(e) => startResize(e, edge)}
          />
        ))}
      <div className="hand-head">
        <span className="hand-title">
          <Icon name="hand" size={14} /> Hand ({n})
        </span>
        {picking && <span className="hand-hint">{picked ? 'Picked: click to remove' : 'Click to pick the hand'}</span>}
        <span className="hand-tools">
          {mode === 'edit' && (
            <Dropdown label="Hand settings" button={<Icon name="sliders" size={16} />} align="right">
              {() => (
                <div className="hand-look" onClick={(e) => e.stopPropagation()}>
                  <div className="hand-look-group" role="group" aria-label="Cards">
                    <span className="hand-look-title">Cards</span>
                    <NumberField
                      label="Card rotation in the hand (°)"
                      value={hand.cardRotation ?? 0}
                      onCommit={(deg) => setHandCardRotation(deg ?? 0)}
                    />
                    <div className="button-row" role="group" aria-label="Card rotation presets">
                      {[0, 90, 180, 270].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          className={`btn btn-small ${(hand.cardRotation ?? 0) === deg ? 'is-active' : ''}`}
                          aria-pressed={(hand.cardRotation ?? 0) === deg}
                          onClick={() => setHandCardRotation(deg)}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                    <CheckboxField
                      label="Rotate cards to match the hand"
                      checked={hand.alignRotation !== false}
                      onChange={(on) =>
                        useTableStore
                          .getState()
                          .dispatch({ type: 'UpdateObject', id: hand.id, patch: { alignRotation: on ? undefined : false } })
                      }
                    />
                    <p className="hint">Off: a card keeps the angle it had on the table, and comes out at it.</p>
                  </div>
                  <div className="hand-look-group" role="group" aria-label="Panel">
                    <span className="hand-look-title">Panel</span>
                    <NumberField
                      label="Card height (px)"
                      value={look.cardHeight}
                      min={HAND_CARD_HEIGHT_RANGE[0]}
                      max={HAND_CARD_HEIGHT_RANGE[1]}
                      onCommit={(v) => v !== null && editLook({ cardHeight: v })}
                    />
                    <NumberField
                      label="Widest (px)"
                      value={look.width}
                      min={HAND_PANEL_WIDTH_RANGE[0]}
                      max={HAND_PANEL_WIDTH_RANGE[1]}
                      onCommit={(v) => v !== null && editLook({ width: v })}
                    />
                    <ColorField label="Panel colour" value={look.color} onChange={(color) => editLook({ color }, `handColor:${hand.id}`)} />
                    <OpacityField
                      label="Panel opacity"
                      value={look.opacity}
                      onChange={(opacity) => editLook({ opacity }, `handOpacity:${hand.id}`)}
                    />
                    <ColorField
                      label="Outline colour"
                      value={look.outlineColor}
                      onChange={(outlineColor) => editLook({ outlineColor }, `handOutlineColor:${hand.id}`)}
                    />
                    <OpacityField
                      label="Outline opacity"
                      value={look.outlineOpacity}
                      onChange={(outlineOpacity) => editLook({ outlineOpacity }, `handOutlineOpacity:${hand.id}`)}
                    />
                    <div className="button-row">
                      <button
                        type="button"
                        className="btn btn-small"
                        title="See-through panel with a clear outline"
                        onClick={() => editLook({ opacity: 0, outlineOpacity: Math.max(look.outlineOpacity, 0.6) })}
                      >
                        Outline only
                      </button>
                      <button
                        type="button"
                        className="btn btn-small"
                        disabled={!hand.panel}
                        onClick={() =>
                          useTableStore.getState().dispatch({ type: 'UpdateObject', id: hand.id, patch: { panel: undefined } })
                        }
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </Dropdown>
          )}
          <Dropdown label="Hand menu" button={<Icon name="more" size={16} />} align="right">
            {(close) => (
              <div className="menu-list">
                {(
                  [
                    ['Sort by card name', () => sortHand('name'), n < 2],
                    ['Sort in original deck order', () => sortHand('original'), n < 2],
                    ['Turn all face up', () => turnHandCards(true), hand.cards.every((c) => drawnFaceUp(hand, c))],
                    ['Turn all face down', () => turnHandCards(false), hand.cards.every((c) => !drawnFaceUp(hand, c))],
                    ['Return cards to their holders', returnHandToHolders, n === 0],
                    ...(mode === 'edit' ? ([['Remove the hand', () => void removeHand(), false]] as const) : []),
                  ] as const
                ).map(([label, run, disabled]) => (
                  <button
                    key={label}
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    disabled={disabled}
                    onClick={() => {
                      close();
                      run();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </Dropdown>
          <button
            type="button"
            className="hud-btn"
            aria-label="Hide hand"
            title="Hide hand"
            onClick={(e) => {
              e.stopPropagation();
              useTableStore.getState().setUi({ handOpen: false });
            }}
          >
            <Icon name="chevronDown" size={16} />
          </button>
        </span>
      </div>
      <div
        ref={rowRef}
        className={`hand-row ${marker !== null ? 'is-drop-target' : ''}`}
        style={{ height: cardH + ROW_PAD }}
        role="list"
        aria-label="Cards in hand"
        {...{ [HAND_ROW_ATTR]: '' }}
      >
        {n === 0 && (
          <p className="hand-empty">
            {mode === 'play' ? 'Drag cards here to take them into your hand' : 'Drag cards here for a starting hand'}
          </p>
        )}
        {rows.map((row) => {
          const { card, left, width, leaving } = row;
          const faceDown = !drawnFaceUp(hand, card);
          return (
            <div
              key={card.id}
              role={leaving ? undefined : 'listitem'}
              aria-label={leaving ? undefined : card.name}
              aria-hidden={leaving || undefined}
              data-face-down={faceDown || undefined}
              className={`hand-card ${reorder?.id === card.id ? 'is-dragging' : ''} ${leaving ? 'is-leaving' : ''}`}
              style={{ left, width, height: cardH }}
              title={
                leaving
                  ? undefined
                  : `${faceDown ? 'Face-down card' : card.name}: double-click to turn it over; drag it onto the table to play it, or along the hand to move it`
              }
              {...(leaving ? {} : { [HAND_CARD_ATTR]: '' })}
              onPointerDown={
                leaving
                  ? undefined
                  : (e) => {
                      hideZoom();
                      onPointerDown(e, card.id);
                    }
              }
              onPointerEnter={leaving ? undefined : (e) => showZoomSoon(e, card.id)}
              onPointerLeave={leaving ? undefined : hideZoom}
              onDoubleClick={
                leaving ? undefined : () => useTableStore.getState().dispatch({ type: 'FlipDeckCard', deckId: hand.id, cardId: card.id })
              }
            >
              <HandCard placed={row} faceDown={faceDown} />
            </div>
          );
        })}
        {markerX !== null && <span className="hand-marker" style={{ left: markerX }} aria-hidden="true" />}
      </div>
      {zoomedCard && zoomed && <HandCardPreview table={table} hand={hand} card={zoomedCard} anchor={zoomed.rect} />}
    </section>
  );
}

/** CSS colour for `#rrggbb` at opacity `alpha` (other colour strings are used as they are). */
function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const v = parseInt(m[1], 16);
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${alpha})`;
}
