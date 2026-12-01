import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AssetThumb } from '../../components/AssetThumb';
import { Dropdown } from '../../components/Dropdown';
import { Icon } from '../../components/Icon';
import { pickedIds } from '../../domain/buttons';
import { cardTextColor } from '../../domain/cards';
import { handRow } from '../../domain/hand';
import { drawnFaceUp, handOf, ownerDeckOf, resolveCardLook } from '../../domain/objects';
import { findStep } from '../../domain/steps';
import type { CardDef, DeckObject, TabletopObject } from '../../domain/types';
import { pickOnTable } from '../../canvas/actions';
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
} from '../../canvas/handActions';
import { useTableStore } from '../../state/tableStore';

/** Height of a card in the hand row, in pixels. */
const CARD_H = 112;
const GAP = 6;
const DRAG_SLOP = 5;

interface Placed {
  card: CardDef;
  left: number;
  width: number;
}

/** Lays the row out left to right; when the cards don't fit, they overlap evenly (like a hand of cards). */
function layout(objects: TabletopObject[], hand: DeckObject, rowWidth: number): Placed[] {
  const sized = handRow(hand).map((card) => {
    const look = resolveCardLook(card, hand, ownerDeckOf(objects, card.id));
    return { card, width: Math.max(30, Math.round((CARD_H * look.width) / look.height)) };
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

function HandCard({ card, width, faceDown, zoom }: { card: CardDef; width: number; faceDown: boolean; zoom: boolean }) {
  return (
    <>
      {card.faceAssetId ? (
        <span className="hand-card-face" style={{ background: card.faceColor }}>
          <AssetThumb assetId={card.faceAssetId} size={Math.max(width, CARD_H)} label={card.name} zoom={zoom} />
        </span>
      ) : (
        <span className="hand-card-face hand-card-text" style={{ background: card.faceColor, color: cardTextColor(card.faceText) }}>
          {card.faceText || card.name}
        </span>
      )}
      {faceDown && (
        <span className="hand-card-down" title="Comes out face down (double-click to change)">
          <Icon name="eyeOff" size={12} />
        </span>
      )}
    </>
  );
}

/**
 * The player's hand (ADR-0042): its cards in a row at the bottom of the screen, whatever the camera does. Cards dragged
 * onto it go in (see `ObjectNode`); a card dragged within the row moves there, dragged out of it lands on the table
 * (handed over to a normal drag). Double-click turns over how a card will come out.
 */
export function HandPanel({ besideDrawer }: { besideDrawer: boolean }) {
  const objects = useTableStore((s) => s.history.present.objects);
  const hand = handOf(objects);
  const hasHand = !!hand;
  const open = useTableStore((s) => s.ui.handOpen);
  const mode = useTableStore((s) => s.mode);
  const handDrop = useTableStore((s) => s.handDrop);
  const tableDragging = useTableStore((s) => !!s.draggingId);
  const picking = useTableStore((s) => s.picking);
  const rowRef = useRef<HTMLDivElement>(null);
  const [rowWidth, setRowWidth] = useState(600);
  const [reorder, setReorder] = useState<{ id: string; slot: number } | null>(null);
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

  // Toasts move up above the open hand.
  const shown = hasHand && open;
  useEffect(() => {
    document.body.classList.toggle('has-hand', shown);
    return () => document.body.classList.remove('has-hand');
  }, [shown]);
  useEffect(() => () => stopDrag.current(), []);

  if (!hand) return null;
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

  const placed = layout(objects, hand, rowWidth);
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

  return (
    <section
      className={`hand-panel ${besideDrawer ? 'beside-drawer' : ''} ${picking ? 'is-pickable' : ''} ${picked ? 'is-picked' : ''}`}
      aria-label="Hand"
      data-testid="hand-panel"
      onClick={picking ? () => pickOnTable([hand.id], 'toggle') : undefined}
    >
      <div className="hand-head">
        <span className="hand-title">
          <Icon name="hand" size={14} /> Hand ({n})
        </span>
        {picking && <span className="hand-hint">{picked ? 'Picked: click to remove' : 'Click to pick the hand'}</span>}
        <span className="hand-tools">
          <Dropdown label="Hand menu" button={<Icon name="more" size={16} />} align="right">
            {(close) => (
              <div className="menu-list">
                {(
                  [
                    ['Sort by card name', () => sortHand('name'), n < 2],
                    ['Sort in original deck order', () => sortHand('original'), n < 2],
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
        role="list"
        aria-label="Cards in hand"
        {...{ [HAND_ROW_ATTR]: '' }}
      >
        {n === 0 && (
          <p className="hand-empty">
            {mode === 'play' ? 'Drag cards here to take them into your hand' : 'Drag cards here for a starting hand'}
          </p>
        )}
        {placed.map(({ card, left, width }) => (
          <div
            key={card.id}
            role="listitem"
            aria-label={card.name}
            className={`hand-card ${reorder?.id === card.id ? 'is-dragging' : ''}`}
            style={{ left, width, height: CARD_H }}
            title={`${card.name}: drag onto the table to play it, or along the hand to move it`}
            {...{ [HAND_CARD_ATTR]: '' }}
            onPointerDown={(e) => onPointerDown(e, card.id)}
            onDoubleClick={() => useTableStore.getState().dispatch({ type: 'FlipDeckCard', deckId: hand.id, cardId: card.id })}
          >
            <HandCard card={card} width={width} faceDown={!drawnFaceUp(hand, card)} zoom={!reorder && !tableDragging} />
          </div>
        ))}
        {markerX !== null && <span className="hand-marker" style={{ left: markerX }} aria-hidden="true" />}
      </div>
    </section>
  );
}
