import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '../domain/commands';
import { createStep, planButton } from '../domain/buttons';
import { sceneBounds } from '../domain/geometry';
import {
  createHand,
  DEFAULT_HAND_PANEL,
  handPanelCommand,
  handPanelLook,
  handRow,
  moveInHandCommand,
  putIntoHandCommand,
  takeFromHandCommand,
  turnHandCommand,
} from '../domain/hand';
import { pointInObject } from '../domain/holders';
import { cardTurnOf, createObject, handOf } from '../domain/objects';
import { seededSource } from '../domain/random';
import { parseGame } from '../domain/schema';
import { HAND_CARD_HEIGHT_RANGE, HAND_PANEL_WIDTH_RANGE } from '../domain/types';
import type { ButtonStep, CardObject, DeckObject, MoveStep, TableState, TokenObject } from '../domain/types';
import { fixtureGame, tableOf } from './fixtures';

function setup() {
  const g = fixtureGame();
  const hand = createHand({ x: 5000, y: 5000 }, 50);
  g.objects.push(hand);
  let s: TableState = tableOf(g);
  const deck = () => s.objects.find((o) => o.name === 'Deck') as DeckObject;
  const handNow = () => handOf(s.objects)!;
  const row = () => handRow(handNow()).map((c) => c.name);
  const apply = (cmd: Parameters<typeof applyCommand>[1] | null) => {
    if (!cmd) throw new Error('no command');
    s = applyCommand(s, cmd);
  };
  /** Draws the deck's top card onto the table and returns it. */
  const draw = () => {
    const id = `card-${deck().cards[0].name}`;
    apply({ type: 'DrawCard', deckId: deck().id, cardId: id, position: { x: 0, y: 0 }, faceUp: true });
    return s.objects.find((o) => o.id === id) as CardObject;
  };
  return {
    g,
    hand,
    get s() {
      return s;
    },
    deck,
    handNow,
    row,
    apply,
    draw,
  };
}

describe('the hand', () => {
  it('takes cards in where they are dropped, left to right; a pile keeps its order with its top card on the right', () => {
    const t = setup();
    const c1 = t.draw();
    const c2 = t.draw();
    t.apply(putIntoHandCommand(t.s.objects, t.handNow(), [c1.id]));
    t.apply(putIntoHandCommand(t.s.objects, t.handNow(), [c2.id]));
    expect(t.row()).toEqual(['C1', 'C2']);
    // Dropped before the first card.
    const c3 = t.draw();
    t.apply(putIntoHandCommand(t.s.objects, t.handNow(), [c3.id], 0));
    expect(t.row()).toEqual(['C3', 'C1', 'C2']);
    // A pile (C5 on top of C4) and a loose card together, in slot 1: one undo step.
    t.apply({ type: 'DrawCards', deckId: t.deck().id, pileId: 'pile', position: { x: 0, y: 0 }, count: 2 });
    const loose = t.s.objects.find((o) => o.kind === 'card' && !o.id.startsWith('card-')) as CardObject;
    // The loose card lies below the newer pile, so it goes in first (on the left).
    const cmd = putIntoHandCommand(t.s.objects, t.handNow(), ['pile', loose.id, t.deck().id], 1)!;
    expect(cmd.type).toBe('Batch');
    t.apply(cmd);
    expect(t.row().slice(0, 4)).toEqual(['C3', 'Card', 'C5', 'C4']);
    expect(t.s.objects.some((o) => o.id === 'pile')).toBe(false);
    // Nothing that could go in: no command.
    expect(putIntoHandCommand(t.s.objects, t.handNow(), [t.deck().id])).toBeNull();
  });

  it('moves a card along the row and takes one out onto the table lying as it was put in', () => {
    const t = setup();
    for (let i = 0; i < 3; i++) {
      const card = t.draw();
      t.apply(putIntoHandCommand(t.s.objects, t.handNow(), [card.id]));
    }
    expect(t.row()).toEqual(['C1', 'C2', 'C3']);
    const id = (name: string) => t.handNow().cards.find((c) => c.name === name)!.id;
    t.apply(moveInHandCommand(t.handNow(), id('C1'), 3));
    expect(t.row()).toEqual(['C2', 'C3', 'C1']);
    t.apply(moveInHandCommand(t.handNow(), id('C1'), 1));
    expect(t.row()).toEqual(['C2', 'C1', 'C3']);
    expect(moveInHandCommand(t.handNow(), id('C1'), 1)).toBeNull();
    expect(moveInHandCommand(t.handNow(), id('C1'), 2)).toBeNull();
    // Turned face down in the hand, it comes out face down.
    t.apply({ type: 'FlipDeckCard', deckId: t.handNow().id, cardId: id('C3') });
    const out = takeFromHandCommand(t.handNow(), id('C3'), { x: 10.4, y: 20 })!;
    expect(out).toMatchObject({ type: 'DrawCard', faceUp: false, position: { x: 10, y: 20 } });
    t.apply(out);
    expect(t.row()).toEqual(['C2', 'C1']);
    // Turn all face down / up: only the cards lying the other way turn, as one step.
    t.apply({ type: 'FlipDeckCard', deckId: t.handNow().id, cardId: id('C1') });
    const down = turnHandCommand(t.handNow(), false)!;
    expect(down).toMatchObject({ type: 'FlipDeckCard', cardId: id('C2') });
    t.apply(down);
    expect(turnHandCommand(t.handNow(), false)).toBeNull();
    t.apply(turnHandCommand(t.handNow(), true));
    expect(t.handNow().cards.map((c) => c.faceUp)).toEqual([true, true]);
  });

  it('keeps a card’s angle when it doesn’t rotate cards to match, and gives it back on the table', () => {
    const t = setup();
    const turned = () => {
      const card = t.draw();
      t.apply({ type: 'UpdateObject', id: card.id, patch: { rotation: 180 } });
      t.apply(putIntoHandCommand(t.s.objects, t.handNow(), [card.id]));
      return t.handNow().cards[0];
    };
    // Matching (the default): it lies upright in the hand and comes out upright.
    const upright = turned();
    expect(upright).not.toHaveProperty('rotation');
    const first = takeFromHandCommand(t.handNow(), upright.id, { x: 0, y: 0 }) as Extract<Command, { type: 'DrawCard' }>;
    t.apply(first);
    expect(t.s.objects.find((o) => o.id === first.cardId)?.rotation).toBe(0);
    t.apply({ type: 'UpdateObject', id: t.handNow().id, patch: { alignRotation: false } });
    const kept = turned();
    expect(kept.rotation).toBe(180);
    expect(cardTurnOf(t.handNow(), kept)).toBe(180);
    const out = takeFromHandCommand(t.handNow(), kept.id, { x: 0, y: 0 }) as Extract<Command, { type: 'DrawCard' }>;
    t.apply(out);
    expect(t.s.objects.find((o) => o.id === out.cardId)?.rotation).toBe(180);
  });

  it('is not on the table: not hit, not counted for Fit everything; it survives a save and load', () => {
    const t = setup();
    const inside = { x: t.hand.position.x + 10, y: t.hand.position.y + 10 };
    expect(pointInObject(inside, t.hand)).toBe(false);
    const bounds = sceneBounds(t.s.objects)!;
    expect(bounds.x + bounds.width).toBeLessThan(t.hand.position.x);
    expect(handOf(parseGame(JSON.parse(JSON.stringify(t.g))).objects)?.id).toBe(t.hand.id);
  });

  it('automations deal cards into it (they show on the right) and never move other pieces there; its cards return to their holders', () => {
    const t = setup();
    const token = { ...(t.s.objects.find((o) => o.kind === 'token') as TokenObject), count: 5 };
    t.apply({ type: 'UpdateObject', id: token.id, patch: { count: 5 } });
    const move = (ids: string[], count?: number): ButtonStep =>
      ({ ...createStep('move'), objectIds: ids, targetIds: [t.handNow().id], count }) as MoveStep;
    const button = {
      ...createObject('button', { center: { x: 0, y: 0 }, zIndex: 99 }),
      steps: [move([t.deck().id], 2), move([token.id], 2)],
    };
    t.apply(planButton(t.s, button, seededSource(1)));
    // Two cards at once keep the deck's order: its top card is the hand's top card, on the right.
    expect(t.row()).toEqual(['C2', 'C1']);
    expect((t.s.objects.find((o) => o.id === token.id) as TokenObject).count).toBe(5);
    expect(t.s.objects.filter((o) => o.kind === 'token')).toHaveLength(1);
    t.apply({ type: 'ReturnPile', id: t.handNow().id });
    expect(t.handNow().cards).toEqual([]);
    expect(t.deck().cards).toHaveLength(5);
    // From a bag only its cards go in; its token stays in the bag.
    const bag = t.s.objects.find((o) => o.kind === 'bag')!;
    const loose = t.s.objects.find((o) => o.kind === 'card')!;
    t.apply({ type: 'BagPut', bagId: bag.id, objectId: token.id });
    t.apply({ type: 'BagPut', bagId: bag.id, objectId: loose.id });
    t.apply(planButton(t.s, { ...button, steps: [move([bag.id])] }, seededSource(1)));
    expect(t.row()).toEqual(['Card']);
    expect((t.s.objects.find((o) => o.id === bag.id) as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([token.id]);
  });

  it('keeps its panel size within limits, changes only what differs, and saves its look', () => {
    const t = setup();
    expect(handPanelLook(t.handNow())).toEqual(DEFAULT_HAND_PANEL);
    t.apply(handPanelCommand(t.handNow(), { cardHeight: 9999, width: 10, opacity: 0 }));
    expect(t.handNow().panel).toEqual({ cardHeight: HAND_CARD_HEIGHT_RANGE[1], width: HAND_PANEL_WIDTH_RANGE[0], opacity: 0 });
    expect(handPanelLook(t.handNow())).toMatchObject({ color: DEFAULT_HAND_PANEL.color, opacity: 0 });
    expect(handPanelCommand(t.handNow(), { opacity: 0 })).toBeNull();
    t.apply(handPanelCommand(t.handNow(), { outlineColor: '#ff0000' }));
    const saved = parseGame(JSON.parse(JSON.stringify({ ...t.g, objects: t.s.objects })));
    expect((handOf(saved.objects) as DeckObject).panel).toEqual({ ...t.handNow().panel, outlineColor: '#ff0000' });
  });
});
