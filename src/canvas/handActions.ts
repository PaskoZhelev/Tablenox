import { screenToWorld } from '../domain/camera';
import { createHand, moveInHandCommand, putIntoHandCommand, takeFromHandCommand, turnHandCommand } from '../domain/hand';
import { handOf, maxZ, ownerDeckOf, resolveCardLook } from '../domain/objects';
import type { SortBy } from '../domain/types';
import { currentTable, useTableStore } from '../state/tableStore';
import { confirmDialog, toast } from '../state/uiStore';
import { viewportCenterWorld } from './actions';
import { requestDragHandoff, takeDragHandoff } from './stageRegistry';

/** Data attributes of the hand panel's card row and of each card in it (used to find drop slots). */
export const HAND_ROW_ATTR = 'data-hand-row';
export const HAND_CARD_ATTR = 'data-hand-card';

/** Turns the hand on for this game (Edit mode, Add → Hand). */
export function addHand(): void {
  const objects = currentTable().objects;
  if (handOf(objects)) {
    toast('This game already has a hand.');
    return;
  }
  const s = useTableStore.getState();
  s.dispatch({ type: 'AddObject', object: createHand(viewportCenterWorld(), maxZ(objects) + 1) });
  if (!s.ui.handOpen) s.setUi({ handOpen: true });
}

/** Removes the hand (its cards go with it; *Gather & reset* brings a deck's cards back). */
export async function removeHand(): Promise<void> {
  const hand = handOf(currentTable().objects);
  if (!hand) return;
  if (
    hand.cards.length > 0 &&
    !(await confirmDialog({
      title: 'Remove the hand?',
      message: `The ${hand.cards.length} card(s) in it are removed too ("Gather & reset" on their deck brings them back).`,
      confirmLabel: 'Remove',
      danger: true,
    }))
  )
    return;
  useTableStore.getState().dispatch({ type: 'DeleteObject', id: hand.id });
}

/** Puts loose cards and piles into the hand at `slot` (missing = on the right); false when nothing went in. */
export function putIntoHand(ids: readonly string[], slot?: number | null): boolean {
  const objects = currentTable().objects;
  const hand = handOf(objects);
  const cmd = hand ? putIntoHandCommand(objects, hand, ids, slot) : null;
  return !!cmd && useTableStore.getState().dispatch(cmd);
}

/** Moves a card of the hand to another place in its row. */
export function moveInHand(cardId: string, slot: number): void {
  const hand = handOf(currentTable().objects);
  const cmd = hand ? moveInHandCommand(hand, cardId, slot) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

/**
 * Takes a card out of the hand onto the table, centred at page point `client`; returns the new card's id. With `drag`
 * (the pointer event that is moving it), the card then follows that pointer as a normal drag.
 */
export function takeFromHandAt(cardId: string, client: { x: number; y: number }, drag?: Event): string | null {
  const objects = currentTable().objects;
  const hand = handOf(objects);
  const canvas = document.querySelector('[data-testid="table-canvas"]');
  const def = hand?.cards.find((c) => c.id === cardId);
  if (!hand || !def || !canvas) return null;
  const r = canvas.getBoundingClientRect();
  const s = useTableStore.getState();
  const world = screenToWorld(s.camera, { x: client.x - r.left, y: client.y - r.top });
  const look = resolveCardLook(def, hand, ownerDeckOf(objects, def.id));
  const cmd = takeFromHandCommand(hand, cardId, { x: world.x - look.width / 2, y: world.y - look.height / 2 });
  if (cmd?.type !== 'DrawCard') return null;
  // Asked before dispatching: the canvas picks it up as soon as it has drawn the new card.
  if (drag) requestDragHandoff(cmd.cardId, drag);
  if (!s.dispatch(cmd)) {
    takeDragHandoff();
    return null;
  }
  s.select(cmd.cardId);
  return cmd.cardId;
}

export function sortHand(by: SortBy): void {
  const hand = handOf(currentTable().objects);
  if (hand) useTableStore.getState().dispatch({ type: 'SortDeck', id: hand.id, by });
}

/** Turns every card in the hand face up or face down. */
export function turnHandCards(faceUp: boolean): void {
  const hand = handOf(currentTable().objects);
  const cmd = hand ? turnHandCommand(hand, faceUp) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

/** Sends every card in the hand back to the holder it belongs to (cards without one stay). */
export function returnHandToHolders(): void {
  const hand = handOf(currentTable().objects);
  if (hand) useTableStore.getState().dispatch({ type: 'ReturnPile', id: hand.id });
}

/** Whether page point (x, y) is over the hand panel's card row. */
export function overHand(x: number, y: number): boolean {
  const row = document.querySelector(`[${HAND_ROW_ATTR}]`);
  if (!row) return false;
  const r = row.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

/**
 * The slot of the hand's row at page x: how many cards lie left of it. Cards overlap, so each counts by the middle
 * of the part of it that shows (up to where the next card starts).
 */
export function handSlotAt(x: number): number {
  const cards = [...document.querySelectorAll(`[${HAND_CARD_ATTR}]`)].map((el) => el.getBoundingClientRect());
  return cards.filter((r, i) => {
    const right = Math.min(r.right, cards[i + 1]?.left ?? r.right);
    return (r.left + Math.max(r.left, right)) / 2 < x;
  }).length;
}

/** Page point of a Konva / DOM pointer event (mouse, pointer or touch). */
export function clientPointOf(evt: Event | undefined): { x: number; y: number } | null {
  if (!evt) return null;
  if ('changedTouches' in evt) {
    const t = (evt as TouchEvent).changedTouches[0] ?? (evt as TouchEvent).touches[0];
    return t ? { x: t.clientX, y: t.clientY } : null;
  }
  const m = evt as MouseEvent;
  return typeof m.clientX === 'number' ? { x: m.clientX, y: m.clientY } : null;
}
