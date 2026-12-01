import { describe, expect, it } from 'vitest';
import { applyCommand } from '../domain/commands';
import {
  canPick,
  cardAttributes,
  conditionHolds,
  conditionValue,
  createStep,
  describeStep,
  MAX_RUN_STEPS,
  pickKey,
  planButton,
  planButtonRun,
} from '../domain/buttons';
import { formatAttributes, matchesFilter, parseAttributes } from '../domain/cardFilter';
import { pasteObjects, copyObjects } from '../domain/clipboard';
import { cardObjectFromDef, createObject, sameCardLook } from '../domain/objects';
import { seededSource } from '../domain/random';
import { parseGame, SchemaError } from '../domain/schema';
import { countSteps, findStep, mapSteps, replaceStep, stepPath } from '../domain/steps';
import type {
  ButtonObject,
  ButtonStep,
  CardDef,
  CardFilter,
  CardObject,
  CounterObject,
  DeckObject,
  DieObject,
  IfStep,
  MessageStep,
  MoveStep,
  PickStep,
  RepeatStep,
  TableState,
  TabletopObject,
  TokenObject,
} from '../domain/types';
import { fixtureGame, tableOf } from './fixtures';

const get = <T extends TabletopObject>(s: TableState, id: string) => s.objects.find((o) => o.id === id) as T;
const step = <T extends ButtonStep>(type: T['type'], ids: string[], patch: Partial<T> = {}) =>
  ({ ...createStep(type), objectIds: ids, ...patch }) as T;

const TYPES = ['enemy', 'ally', 'enemy', 'item', 'enemy'];

/** The fixture with the deck's cards C1–C5 given `type` and `cost` = card number, and a counter starting at 0. */
function setup() {
  const game = fixtureGame();
  const deck = game.objects.find((o): o is DeckObject => o.kind === 'deck' && o.name === 'Deck')!;
  const defs: CardDef[] = deck.initialCards.map((c, i) => ({ ...c, attributes: { type: TYPES[i], cost: String(i + 1) } }));
  deck.initialCards = defs;
  deck.cards = [...defs];
  const button: ButtonObject = { ...createObject('button', { center: { x: 0, y: 500 }, zIndex: 99 }), steps: [] };
  game.objects.push(button);
  const state = tableOf(game);
  const of = <T extends TabletopObject>(kind: T['kind'], name?: string) =>
    state.objects.find((o) => o.kind === kind && (!name || o.name === name)) as T;
  const counter = of<CounterObject>('counter');
  const s0 = { ...state, objects: state.objects.map((o) => (o.id === counter.id ? { ...counter, value: 0, max: 1000 } : o)) };
  return { state: s0, button, deck, holder: of<DeckObject>('deck', 'Holder'), die: of<DieObject>('die'), counter };
}

function run(state: TableState, button: ButtonObject, steps: ButtonStep[], seed = 1): TableState {
  const cmd = planButton(state, { ...button, steps }, seededSource(seed));
  return cmd ? applyCommand(state, cmd) : state;
}

const setDie = (s: TableState, id: string, value: number) => ({
  ...s,
  objects: s.objects.map((o) => (o.id === id ? { ...o, value } : o)),
});

describe('step lists inside blocks', () => {
  const inner = step('roll', ['d']);
  const deeper = step('counter', ['c']);
  const repeat = step<RepeatStep>('repeat', [], { steps: [deeper] });
  const block = step<IfStep>('if', ['d'], { thenSteps: [inner], elseSteps: [repeat] });
  const steps = [step('shuffle', ['x']), block];

  it('counts, finds, names and replaces steps at any depth', () => {
    expect(countSteps(steps)).toBe(5);
    expect(findStep(steps, deeper.id)).toBe(deeper);
    expect(stepPath(steps, block.id)).toBe('2');
    expect(stepPath(steps, inner.id)).toBe('2 then 1');
    expect(stepPath(steps, deeper.id)).toBe('2 else 1 repeat 1');
    expect(stepPath(steps, 'nope')).toBeNull();
    const changed = { ...deeper, amount: 7 };
    const next = replaceStep(steps, changed);
    expect(findStep(next, deeper.id)).toEqual(changed);
    expect(next[0]).toBe(steps[0]);
    expect(mapSteps(steps, (s) => s)).toBe(steps);
  });
});

describe('If / else and Repeat', () => {
  it('runs Then or Else depending on a die rolled by an earlier step; the steps after the block always run', () => {
    const { state, button, die, counter } = setup();
    const steps = [
      step('roll', [die.id]),
      step<IfStep>('if', [die.id], {
        op: 'ge',
        value: 4,
        thenSteps: [step('counter', [counter.id], { amount: 100 }), step('counter', [counter.id], { amount: 100 })],
        elseSteps: [step('counter', [counter.id], { amount: 10 })],
      }),
      step('counter', [counter.id], { amount: 1 }),
    ];
    const seen = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      const s = run(state, button, steps, seed);
      const face = get<DieObject>(s, die.id).value;
      seen.add(face >= 4 ? 201 : 11);
      expect(get<CounterObject>(s, counter.id).value).toBe(face >= 4 ? 201 : 11);
    }
    expect(seen).toEqual(new Set([201, 11]));
  });

  it('compares with the value of other objects, with every comparison', () => {
    const { state, button, die, counter } = setup();
    const s = setDie(setDie(state, die.id, 3), counter.id, 3);
    const check = (op: IfStep['op']) =>
      get<CounterObject>(
        run(s, button, [
          step<IfStep>('if', [die.id], { op, valueFrom: [counter.id], thenSteps: [step('counter', [counter.id], { amount: 1 })] }),
        ]),
        counter.id,
      ).value === 4;
    expect(['eq', 'ne', 'lt', 'le', 'gt', 'ge'].map((op) => check(op as IfStep['op']))).toEqual([true, false, false, true, false, true]);
  });

  it('repeats a typed number of times or as many times as an object says, each round seeing the last one', () => {
    const { state, button, deck, holder, die, counter } = setup();
    const deal = step<MoveStep>('move', [deck.id], { targetIds: [holder.id], count: 1 });
    const twice = run(state, button, [step<RepeatStep>('repeat', [], { times: 2, steps: [deal] })]);
    expect(get<DeckObject>(twice, holder.id).cards.map((c) => c.name)).toEqual(['C2', 'C1']);
    const byDie = run(setDie(state, die.id, 3), button, [
      step<RepeatStep>('repeat', [], { valueFrom: [die.id], steps: [step('counter', [counter.id], { amount: 5 })] }),
    ]);
    expect(get<CounterObject>(byDie, counter.id).value).toBe(15);
    // Repeat inside Repeat: 3 × 4.
    const nested = run(state, button, [
      step<RepeatStep>('repeat', [], {
        times: 3,
        steps: [step<RepeatStep>('repeat', [], { times: 4, steps: [step('counter', [counter.id])] })],
      }),
    ]);
    expect(get<CounterObject>(nested, counter.id).value).toBe(12);
    expect(planButton(state, { ...button, steps: [step<RepeatStep>('repeat', [], { times: 0, steps: [deal] })] })).toBeNull();
  });

  it('stops a run that would take more than the step budget, and says so', () => {
    const { state, button, counter } = setup();
    const loop = (inner: ButtonStep) => step<RepeatStep>('repeat', [], { times: 100, steps: [inner] });
    const r = planButtonRun(state, { ...button, steps: [loop(loop(loop(step('counter', [counter.id]))))] }, seededSource(1), 0, {});
    expect(r.done).toBe(true);
    if (!r.done) return;
    expect(r.messages).toEqual([{ text: `Stopped after ${MAX_RUN_STEPS} steps (check the Repeat steps).`, show: 'toast' }]);
    const after = applyCommand(state, r.command!);
    expect(get<CounterObject>(after, counter.id).value).toBe(1000); // its maximum: it did run, then stopped
  });

  it('asks again for a Pick step in every round of a Repeat', () => {
    const { state, button, deck, holder } = setup();
    const pick = step<PickStep>('pick', [deck.id], { targetIds: [holder.id], choose: 'run' });
    const steps = [step<RepeatStep>('repeat', [], { times: 2, steps: [pick] })];
    const first = planButtonRun(state, { ...button, steps }, seededSource(1), 0, {});
    expect(first).toMatchObject({ done: false, pick: { key: pickKey(pick.id, deck.id) } });
    const [c1, c2] = deck.cards.map((c) => c.id);
    const second = planButtonRun(state, { ...button, steps }, seededSource(1), 0, { [pickKey(pick.id, deck.id)]: [c1] });
    expect(second).toMatchObject({ done: false, pick: { key: pickKey(`${pick.id}#1`, deck.id) } });
    const done = planButtonRun(state, { ...button, steps }, seededSource(1), 0, {
      [pickKey(pick.id, deck.id)]: [c1],
      [pickKey(`${pick.id}#1`, deck.id)]: [c2],
    });
    expect(done.done).toBe(true);
    if (done.done) expect(get<DeckObject>(applyCommand(state, done.command!), holder.id).cards.map((c) => c.id)).toEqual([c2, c1]);
  });

  it('describes blocks and messages', () => {
    const { state, deck, die } = setup();
    expect(describeStep(state, step<IfStep>('if', [die.id], { op: 'ge', value: 5 }))).toBe(`If (value of ${die.name}) ≥ 5`);
    expect(
      describeStep(
        state,
        step<IfStep>('if', [deck.id], { measure: 'count', op: 'gt', value: 1, where: { attribute: 'type', op: 'eq', value: 'enemy' } }),
      ),
    ).toBe('If (number of cards in Deck with type = enemy) > 1');
    expect(describeStep(state, step<IfStep>('if', [deck.id], { measure: 'attribute', attribute: 'cost', op: 'lt', value: 3 }))).toBe(
      'If (cost on the top card of Deck) < 3',
    );
    expect(describeStep(state, step<RepeatStep>('repeat', [], { times: 1 }))).toBe('Repeat 1 time');
    expect(describeStep(state, step<MessageStep>('message', [], { text: 'Hi', show: 'dialog' }))).toBe('Show “Hi” in a dialog');
  });
});

describe('Show message steps', () => {
  it('collects the messages of the steps that ran, with {value} as it is when the step is reached', () => {
    const { state, button, die } = setup();
    const steps = [
      step('roll', [die.id], { mode: 'set', value: 2 }),
      step<MessageStep>('message', [], { text: 'Rolled {value}!', valueFrom: [die.id] }),
      step<IfStep>('if', [die.id], {
        op: 'eq',
        value: 6,
        thenSteps: [step<MessageStep>('message', [], { text: 'Six' })],
        elseSteps: [step<MessageStep>('message', [], { text: 'Not six', show: 'dialog' })],
      }),
    ];
    const r = planButtonRun(state, { ...button, steps }, seededSource(1), 0, {});
    expect(r.done && r.messages).toEqual([
      { text: 'Rolled 2!', show: 'toast' },
      { text: 'Not six', show: 'dialog' },
    ]);
    // A button with only a message changes nothing on the table, but still shows it.
    const only = planButtonRun(state, { ...button, steps: [step<MessageStep>('message', [], { text: 'Hello' })] }, seededSource(1), 0, {});
    expect(only).toEqual({ done: true, command: null, messages: [{ text: 'Hello', show: 'toast' }] });
  });
});

describe('Click a button steps', () => {
  /** `setup()` plus a second button `other` with `steps`, on the table. */
  function withOther(steps: ButtonStep[]) {
    const s = setup();
    const other: ButtonObject = { ...s.button, id: 'other', name: 'Other', label: 'Other', steps };
    return { ...s, other, state: { ...s.state, objects: [...s.state.objects, other] } };
  }

  it("runs the other button's steps in place, in the same command, seeing the earlier steps", () => {
    const { state, button, counter } = withOther([]);
    const other = {
      ...get<ButtonObject>(state, 'other'),
      steps: [step('counter', [counter.id], { mode: 'set', amount: 0 }), step('counter', [counter.id], { amount: 2 })],
    };
    const s = { ...state, objects: state.objects.map((o) => (o.id === other.id ? other : o)) };
    const after = run(s, button, [
      step('counter', [counter.id], { amount: 100 }),
      step('click', [other.id]),
      step('counter', [counter.id], { amount: 10 }),
    ]);
    expect(get<CounterObject>(after, counter.id).value).toBe(12);
    expect(describeStep(s, step('click', [other.id]))).toBe('Click Other');
  });

  it("skips a button that is already running, so buttons clicking each other don't loop", () => {
    const { state, button, counter } = withOther([]);
    const other = { ...get<ButtonObject>(state, 'other'), steps: [step('counter', [counter.id]), step('click', [button.id])] };
    const self = { ...button, steps: [step('counter', [counter.id], { amount: 10 }), step('click', [other.id, other.id])] };
    const s = { ...state, objects: state.objects.map((o) => (o.id === other.id ? other : o.id === button.id ? self : o)) };
    const r = planButtonRun(s, self, seededSource(1), 0, {});
    expect(r.done).toBe(true);
    if (!r.done) return;
    // Clicked twice in a row: it runs twice; its click back on the first button is skipped both times.
    expect(get<CounterObject>(applyCommand(s, r.command!), counter.id).value).toBe(12);
    expect(r.messages).toEqual([]);
  });

  it("stops at the other button's Pick step for the player and returns its messages", () => {
    const { state, button, deck, holder } = withOther([]);
    const pick = step<PickStep>('pick', [deck.id], { targetIds: [holder.id], choose: 'run' });
    const other = { ...get<ButtonObject>(state, 'other'), steps: [pick, step<MessageStep>('message', [], { text: 'Picked' })] };
    const s = { ...state, objects: state.objects.map((o) => (o.id === other.id ? other : o)) };
    const self = { ...button, steps: [step('click', [other.id])] };
    expect(planButtonRun(s, self, seededSource(1), 0, {})).toMatchObject({ done: false, pick: { key: pickKey(pick.id, deck.id) } });
    const c1 = deck.cards[0].id;
    const done = planButtonRun(s, self, seededSource(1), 0, { [pickKey(pick.id, deck.id)]: [c1] });
    expect(done.done && done.messages).toEqual([{ text: 'Picked', show: 'toast' }]);
    if (done.done) expect(get<DeckObject>(applyCommand(s, done.command!), holder.id).cards.map((c) => c.id)).toEqual([c1]);
  });

  it('only buttons can be clicked, never the button itself', () => {
    const { state, button, counter } = withOther([]);
    const click = step('click', []);
    expect(canPick(click, 'objects', get(state, 'other'), button.id)).toBe(true);
    expect(canPick(click, 'objects', get(state, button.id), button.id)).toBe(false);
    expect(canPick(click, 'objects', get(state, counter.id), button.id)).toBe(false);
  });
});

describe('card attributes and filters', () => {
  it('reads and writes attributes as text and compares numbers as numbers, words ignoring case', () => {
    expect(parseAttributes(' type = Enemy , cost=3,\nflag')).toEqual({ type: 'Enemy', cost: '3', flag: '' });
    expect(parseAttributes(' , ')).toBeUndefined();
    expect(formatAttributes({ type: 'enemy', cost: '3' })).toBe('type=enemy, cost=3');
    const attrs = { Type: 'Enemy', cost: '10' };
    expect(matchesFilter(attrs, { attribute: 'type', op: 'eq', value: 'enemy' })).toBe(true);
    expect(matchesFilter(attrs, { attribute: 'cost', op: 'gt', value: '9' })).toBe(true); // 10 > 9, not "10" < "9"
    expect(matchesFilter(attrs, { attribute: 'missing', op: 'eq', value: '' })).toBe(true);
    expect(matchesFilter(attrs, { attribute: 'missing', op: 'ne', value: 'x' })).toBe(true);
    expect(matchesFilter(undefined, { attribute: 'type', op: 'eq', value: 'enemy' })).toBe(false);
  });

  it("cards keep their attributes out of the holder; the owning definition's attributes win", () => {
    const { state, deck } = setup();
    const card = cardObjectFromDef(deck.cards[0], deck, { position: { x: 0, y: 0 }, faceUp: true, zIndex: 1 });
    expect(card.attributes).toEqual({ type: 'enemy', cost: '1' });
    expect(cardAttributes(state, card)).toEqual({ type: 'enemy', cost: '1' });
    const orphan: CardObject = { ...card, cardDefId: 'gone', attributes: { type: 'loose' } };
    expect(cardAttributes(state, orphan)).toEqual({ type: 'loose' });
    expect(sameCardLook(deck.cards[0], { ...deck.cards[0], id: 'copy' })).toBe(true);
    expect(sameCardLook(deck.cards[0], { ...deck.cards[0], attributes: { type: 'ally' } })).toBe(false);
  });

  it('a Move with a filter takes only matching cards (the first N), loose cards too, and skips other pieces', () => {
    const { state, button, deck, holder } = setup();
    const enemy = { attribute: 'type', op: 'eq' as const, value: 'enemy' };
    const all = run(state, button, [step<MoveStep>('move', [deck.id], { targetIds: [holder.id], where: enemy })]);
    expect(get<DeckObject>(all, holder.id).cards.map((c) => c.name)).toEqual(['C1', 'C3', 'C5']);
    expect(get<DeckObject>(all, deck.id).cards.map((c) => c.name)).toEqual(['C2', 'C4']);
    const two = run(state, button, [step<MoveStep>('move', [deck.id], { targetIds: [holder.id], count: 2, where: enemy })]);
    expect(get<DeckObject>(two, holder.id).cards.map((c) => c.name)).toEqual(['C1', 'C3']);
    const bottom = run(state, button, [
      step<MoveStep>('move', [deck.id], { targetIds: [holder.id], count: 1, deckMode: 'bottom', where: enemy }),
    ]);
    expect(get<DeckObject>(bottom, holder.id).cards.map((c) => c.name)).toEqual(['C5']);
    // Dealt in turn to two destinations; a token listed in the step stays.
    const token = state.objects.find((o): o is TokenObject => o.kind === 'token')!;
    const dealt = run(state, button, [
      step<MoveStep>('move', [deck.id, token.id], { targetIds: [holder.id, 'nowhere-else', token.id], where: enemy }),
    ]);
    expect(get<DeckObject>(dealt, holder.id).cards.length).toBeGreaterThan(0);
    expect(get(dealt, token.id).position).toEqual(token.position);
  });

  it('a Flip with a filter turns over only the matching cards where they lie', () => {
    const { state, button, deck } = setup();
    const s = run(state, button, [step('flip', [deck.id], { mode: 'faceUp', where: { attribute: 'cost', op: 'ge', value: '4' } })]);
    expect(get<DeckObject>(s, deck.id).cards.map((c) => !!c.faceUp)).toEqual([false, false, false, true, true]);
  });

  it('an If asks about the top card, any card, how many cards match, a number on the top card or a value', () => {
    const { state, deck, holder, die } = setup();
    const enemy: CardFilter = { attribute: 'type', op: 'eq', value: 'enemy' };
    const holds = (measure: IfStep['measure'], ids: string[], patch: Partial<IfStep> = {}) =>
      conditionHolds(state, step<IfStep>('if', ids, { measure, where: enemy, op: 'eq', value: 99, ...patch }));
    // Deck from the top: C1 enemy, C2 ally, C3 enemy, C4 item, C5 enemy (cost = card number); Holder is empty.
    expect(holds('top', [deck.id])).toBe(true);
    expect(holds('top', [deck.id], { where: { ...enemy, value: 'ALLY' } })).toBe(false);
    expect(holds('top', [deck.id], { where: { ...enemy, op: 'ne' } })).toBe(false);
    expect(holds('top', [deck.id, holder.id])).toBe(false); // the empty holder has no top card
    expect(holds('top', [])).toBe(false);
    expect(holds('any', [deck.id], { where: { ...enemy, value: 'item' } })).toBe(true); // 4th card down
    expect(holds('any', [deck.id], { where: { ...enemy, value: 'monster' } })).toBe(false);
    expect(holds('any', [holder.id, deck.id])).toBe(true);
    expect(holds('any', [holder.id])).toBe(false);
    expect(holds('count', [deck.id], { op: 'eq', value: 3 })).toBe(true);
    expect(holds('count', [deck.id], { op: 'ge', value: 4 })).toBe(false);
    expect(holds('attribute', [deck.id], { attribute: 'COST', op: 'eq', value: 1 })).toBe(true);
    expect(holds('value', [deck.id, holder.id], { op: 'eq', value: 5 })).toBe(true);
    expect(conditionValue(state, step<IfStep>('if', [deck.id], { measure: 'count', where: enemy }))).toBe(3);
    expect(describeStep(state, step<IfStep>('if', [deck.id], { measure: 'top', where: enemy }))).toBe(
      'If the top card of Deck has type = enemy',
    );
    expect(describeStep(state, step<IfStep>('if', [deck.id], { measure: 'any', where: { ...enemy, value: 'monster' } }))).toBe(
      'If Deck has a card with type = monster',
    );
    // Card checks pick holders, piles and cards; "a number on the table" picks what has a value.
    const card = state.objects.find((o) => o.kind === 'card')!;
    expect(canPick(step('if', []), 'objects', card, 'b')).toBe(false);
    expect(canPick(step('if', []), 'objects', die, 'b')).toBe(true);
    expect(canPick(step<IfStep>('if', [], { measure: 'top' }), 'objects', card, 'b')).toBe(true);
    expect(canPick(step<IfStep>('if', [], { measure: 'any' }), 'objects', die, 'b')).toBe(false);
  });
});
describe('blocks in saved games, copies and merged tokens', () => {
  const nested = (ids: { die: string; deck: string; holder: string; token: string }) => [
    step<IfStep>('if', [ids.die], {
      op: 'ge',
      value: 4,
      valueFrom: [ids.token],
      where: { attribute: 'type', op: 'eq', value: 'enemy' },
      thenSteps: [
        step<RepeatStep>('repeat', [], {
          times: 2,
          steps: [step<MoveStep>('move', [ids.deck], { targetIds: [ids.holder], where: { attribute: 'cost', op: 'lt', value: '3' } })],
        }),
      ],
      elseSteps: [step<MessageStep>('message', [], { text: 'No {value}', show: 'dialog', valueFrom: [ids.token] })],
    }),
  ];

  it('round-trips nested steps and card attributes, and limits the steps a button holds', () => {
    const { state, button, deck, holder, die } = setup();
    const token = state.objects.find((o) => o.kind === 'token')!;
    const steps = nested({ die: die.id, deck: deck.id, holder: holder.id, token: token.id });
    const game = { ...fixtureGame(), objects: [...state.objects.filter((o) => o.id !== button.id), { ...button, steps }] };
    const parsed = parseGame(JSON.parse(JSON.stringify(game)));
    expect(parsed.objects.find((o): o is ButtonObject => o.kind === 'button')!.steps).toEqual(steps);
    expect(parsed.objects.find((o): o is DeckObject => o.id === deck.id)!.cards[0].attributes).toEqual({ type: 'enemy', cost: '1' });
    const tooMany = step<RepeatStep>('repeat', [], { steps: Array.from({ length: 100 }, () => step('shuffle', [])) });
    const big = { ...game, objects: game.objects.map((o) => (o.kind === 'button' ? { ...o, steps: [tooMany] } : o)) };
    expect(() => parseGame(JSON.parse(JSON.stringify(big)))).toThrow(SchemaError);
  });

  it('pasting a button gives nested steps new ids and remaps their objects; merged tokens are followed inside blocks', () => {
    const { state, button, deck, holder, die } = setup();
    const token = { ...state.objects.find((o): o is TokenObject => o.kind === 'token')!, count: 3 };
    const twin: TokenObject = { ...token, id: 'twin', position: { x: 2000, y: 0 } };
    const steps = nested({ die: die.id, deck: deck.id, holder: holder.id, token: token.id });
    const btn = { ...button, steps };
    const s: TableState = {
      ...state,
      objects: [...state.objects.filter((o) => o.id !== button.id && o.id !== token.id), token, twin, btn],
    };
    const pasted = pasteObjects(copyObjects(s.objects, [btn.id, token.id], '2026-01-01T00:00:00.000Z')!, s, { x: 0, y: 0 });
    const copy = pasted.find((o): o is ButtonObject => o.kind === 'button')!;
    const ifCopy = copy.steps[0] as IfStep;
    expect(ifCopy.id).not.toBe(steps[0].id);
    expect(ifCopy.valueFrom).not.toEqual([token.id]);
    expect(ifCopy.objectIds).toEqual([die.id]);
    const repeatCopy = ifCopy.thenSteps[0] as RepeatStep;
    expect(repeatCopy.id).not.toBe((steps[0] as IfStep).thenSteps[0].id);
    expect(repeatCopy.steps[0]).toMatchObject({ objectIds: [deck.id], targetIds: [holder.id] });
    const merged = applyCommand(s, { type: 'MergeTokens', id: token.id, targetId: twin.id });
    const after = get<ButtonObject>(merged, btn.id).steps[0] as IfStep;
    expect(after.valueFrom).toEqual([twin.id]);
    expect((after.elseSteps[0] as MessageStep).valueFrom).toEqual([twin.id]);
  });
});
