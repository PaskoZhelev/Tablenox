import { createPortal } from 'react-dom';
import { Group, Layer, Stage } from 'react-konva';
import { cardTurnOf, drawnFaceUp, ownerDeckOf, resolveCardLook } from '../../domain/objects';
import { effectiveHoverRotate, effectiveHoverZoom, HOVER_ZOOM_PX, rotatedBox } from '../../domain/rules';
import type { CardDef, DeckObject, TableState } from '../../domain/types';
import { RenderScaleContext } from '../../objects/useAssetImage';
import { CardVisual } from '../../objects/visuals';

const GAP = 12;
/** Largest the preview gets beside the hand, so it doesn't cover much of the table or the hand. */
const MAX_PX = 360;
const MARGIN = 8;

/**
 * Enlarged view of a card in the hand, as the table's hover preview shows it (`HoverPreview`): drawn at the card's own
 * size and side (turned like it lies in the hand when its deck's zoom is turned), at the size its deck's *Zoom on hover*
 * asks for but at most MAX_PX (nothing when it is off), beside the card so the card itself stays in sight.
 */
export function HandCardPreview({ table, hand, card, anchor }: { table: TableState; hand: DeckObject; card: CardDef; anchor: DOMRect }) {
  const zoom = effectiveHoverZoom(table, hand, card.id);
  if (zoom === 'off') return null;
  const look = resolveCardLook(card, hand, ownerDeckOf(table.objects, card.id));
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const turn = effectiveHoverRotate(table, hand, card.id) ? cardTurnOf(hand, card) : 0;
  const box = rotatedBox({ width: look.width, height: look.height }, turn);
  const scale = Math.min(
    Math.min(MAX_PX, HOVER_ZOOM_PX[zoom]) / Math.max(box.width, box.height),
    (vw - 2 * MARGIN) / box.width,
    (vh - 2 * MARGIN) / box.height,
  );
  const w = box.width * scale;
  const h = box.height * scale;
  // Left of the card, or right of it when there is no room on the left.
  let left = anchor.left - GAP - w;
  if (left < MARGIN) left = anchor.right + GAP;
  left = Math.max(MARGIN, Math.min(vw - w - MARGIN, left));
  const top = Math.max(MARGIN, Math.min(vh - h - MARGIN, anchor.top + anchor.height / 2 - h / 2));
  return createPortal(
    <div
      className="hover-preview hand-preview"
      data-testid="card-preview"
      data-zoom={zoom}
      data-rotation={turn}
      style={{ left, top, width: w, height: h }}
      aria-hidden="true"
    >
      <Stage width={w} height={h} scaleX={scale} scaleY={scale} listening={false}>
        <RenderScaleContext.Provider value={scale}>
          <Layer listening={false}>
            <Group
              x={box.width / 2}
              y={box.height / 2}
              offsetX={look.width / 2}
              offsetY={look.height / 2}
              rotation={turn}
              listening={false}
            >
              <CardVisual
                w={look.width}
                h={look.height}
                faceUp={drawnFaceUp(hand, card)}
                faceAssetId={card.faceAssetId}
                backAssetId={look.backAssetId}
                faceText={card.faceText}
                faceColor={card.faceColor}
                backColor={look.backColor}
              />
            </Group>
          </Layer>
        </RenderScaleContext.Provider>
      </Stage>
    </div>,
    document.body,
  );
}
