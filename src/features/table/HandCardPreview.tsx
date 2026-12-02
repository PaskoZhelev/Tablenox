import { createPortal } from 'react-dom';
import { Layer, Stage } from 'react-konva';
import { drawnFaceUp, ownerDeckOf, resolveCardLook } from '../../domain/objects';
import { effectiveHoverZoom, HOVER_ZOOM_PX } from '../../domain/rules';
import type { CardDef, DeckObject, TableState } from '../../domain/types';
import { RenderScaleContext } from '../../objects/useAssetImage';
import { CardVisual } from '../../objects/visuals';

const GAP = 12;
const MARGIN = 8;

/**
 * Enlarged view of a card in the hand, as the table's hover preview shows it (`HoverPreview`): drawn at the card's own
 * size and side, at the size its deck's *Zoom on hover* asks for (nothing when that is off), above the card.
 */
export function HandCardPreview({ table, hand, card, anchor }: { table: TableState; hand: DeckObject; card: CardDef; anchor: DOMRect }) {
  const zoom = effectiveHoverZoom(table, hand, card.id);
  if (zoom === 'off') return null;
  const look = resolveCardLook(card, hand, ownerDeckOf(table.objects, card.id));
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scale = Math.min(
    HOVER_ZOOM_PX[zoom] / Math.max(look.width, look.height),
    (vw - 2 * MARGIN) / look.width,
    (vh - 2 * MARGIN) / look.height,
  );
  const w = look.width * scale;
  const h = look.height * scale;
  const left = Math.max(MARGIN, Math.min(vw - w - MARGIN, anchor.left + anchor.width / 2 - w / 2));
  const top = Math.max(MARGIN, Math.min(vh - h - MARGIN, anchor.top - GAP - h));
  return createPortal(
    <div
      className="hover-preview hand-preview"
      data-testid="card-preview"
      data-zoom={zoom}
      style={{ left, top, width: w, height: h }}
      aria-hidden="true"
    >
      <Stage width={w} height={h} scaleX={scale} scaleY={scale} listening={false}>
        <RenderScaleContext.Provider value={scale}>
          <Layer listening={false}>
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
          </Layer>
        </RenderScaleContext.Provider>
      </Stage>
    </div>,
    document.body,
  );
}
