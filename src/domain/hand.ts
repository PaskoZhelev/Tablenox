/**
 * The player's hand (ADR-0042): a holder (`DeckObject.hand`) shown in a panel at the bottom of the screen instead of on
 * the table. The panel shows its cards left to right from the bottom card to the top one, so a card put in "on top"
 * (e.g. by an automation) appears on the right. A *slot* is a place in that row: 0 = before the left-most card.
 */
import type { Command } from './commands';
import { newId } from './ids';
import { createObject, drawnFaceUp, sortByStacking } from './objects';
import { drawCardCommand } from './rules';
import {
  HAND_CARD_HEIGHT_RANGE,
  HAND_PANEL_WIDTH_RANGE,
  type DeckObject,
  type HandPanelLook,
  type TabletopObject,
  type Vec2,
} from './types';

/** What the hand panel looks like when its `panel` fields are missing: a dark, slightly see-through bar. */
export const DEFAULT_HAND_PANEL: Required<HandPanelLook> = {
  cardHeight: 112,
  width: 980,
  color: '#161b22',
  opacity: 0.86,
  outlineColor: '#ffffff',
  outlineOpacity: 0.08,
};

const clamp = (n: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, Math.round(n)));

/** The hand panel's size and look, defaults filled in. */
export function handPanelLook(hand: DeckObject): Required<HandPanelLook> {
  const look = { ...DEFAULT_HAND_PANEL, ...stripUndefined(hand.panel ?? {}) };
  return { ...look, cardHeight: clamp(look.cardHeight, HAND_CARD_HEIGHT_RANGE), width: clamp(look.width, HAND_PANEL_WIDTH_RANGE) };
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Changes some of the hand panel's size / look fields (sizes kept within their limits). Null when nothing changes. */
export function handPanelCommand(hand: DeckObject, change: HandPanelLook): Command | null {
  const panel: HandPanelLook = { ...hand.panel, ...change };
  if (change.cardHeight !== undefined) panel.cardHeight = clamp(change.cardHeight, HAND_CARD_HEIGHT_RANGE);
  if (change.width !== undefined) panel.width = clamp(change.width, HAND_PANEL_WIDTH_RANGE);
  const before = hand.panel ?? {};
  const same = (Object.keys(panel) as (keyof HandPanelLook)[]).every((k) => panel[k] === before[k]);
  return same ? null : { type: 'UpdateObject', id: hand.id, patch: { panel } };
}

/** A new, empty hand (its place on the table only matters for automation steps that put cards "next to" it). */
export function createHand(center: Vec2, zIndex: number): DeckObject {
  return { ...createObject('deck', { center, zIndex }), name: 'Hand', hand: true, drawSide: 'keep' };
}

/** The hand's cards in the order the panel shows them, left to right. */
export function handRow(hand: DeckObject): DeckObject['cards'] {
  return [...hand.cards].reverse();
}

/** Index into `hand.cards` where cards put into slot `slot` go (missing = at the right end). */
function cardIndexForSlot(hand: DeckObject, slot: number | null | undefined): number {
  const n = hand.cards.length;
  return n - Math.min(n, Math.max(0, slot ?? n));
}

/** Loose cards and piles of `ids` that can go into the hand, bottom first. */
export function handable(objects: TabletopObject[], ids: readonly string[]): TabletopObject[] {
  const set = new Set(ids);
  return sortByStacking(
    objects.filter((o) => set.has(o.id) && (o.kind === 'card' || (o.kind === 'deck' && o.isPile))),
    objects,
  );
}

/**
 * Puts the loose cards and piles of `ids` into the hand at `slot` (missing = at the right end), in stacking order from
 * left to right (a pile's top card on the right of its cards), as one undo step. Null when none of them can go in.
 */
export function putIntoHandCommand(
  objects: TabletopObject[],
  hand: DeckObject,
  ids: readonly string[],
  slot?: number | null,
): Command | null {
  // Every later card goes to the right of the earlier ones: that is the same index into `cards` each time.
  const index = cardIndexForSlot(hand, slot);
  const commands = handable(objects, ids).map((o): Command =>
    o.kind === 'card'
      ? { type: 'AddCardToDeck', cardId: o.id, deckId: hand.id, index }
      : { type: 'MergePileIntoDeck', pileId: o.id, deckId: hand.id, index },
  );
  return commands.length === 0 ? null : commands.length === 1 ? commands[0] : { type: 'Batch', commands };
}

/** Takes card `cardId` out of the hand onto the table at `position` (top-left corner), lying as it was put in. */
export function takeFromHandCommand(hand: DeckObject, cardId: string, position: Vec2): Command | null {
  const index = hand.cards.findIndex((c) => c.id === cardId);
  return index < 0 ? null : drawCardCommand(hand, { x: Math.round(position.x), y: Math.round(position.y) }, index);
}

/** Moves card `cardId` to slot `slot` of the hand's row (counted with the card still in its old place). Null when it stays. */
export function moveInHandCommand(hand: DeckObject, cardId: string, slot: number): Command | null {
  const row = handRow(hand).map((c) => c.id);
  const from = row.indexOf(cardId);
  if (from < 0) return null;
  const to = Math.min(row.length - 1, Math.max(0, slot > from ? slot - 1 : slot));
  if (to === from) return null;
  row.splice(from, 1);
  row.splice(to, 0, cardId);
  return { type: 'ArrangeDeck', id: hand.id, cardIds: row.reverse() };
}

/** Turns every card of the hand face up (or face down) as one undo step. Null when they all lie that way already. */
export function turnHandCommand(hand: DeckObject, faceUp: boolean): Command | null {
  const commands = hand.cards
    .filter((c) => drawnFaceUp(hand, c) !== faceUp)
    .map((c): Command => ({ type: 'FlipDeckCard', deckId: hand.id, cardId: c.id }));
  return commands.length === 0 ? null : commands.length === 1 ? commands[0] : { type: 'Batch', commands };
}

export { newId as handCardId };
