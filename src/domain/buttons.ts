import { applyCommand, type Command } from './commands';
import { MARK_ANCHOR_KINDS } from './annotations';
import { objectCenter } from './geometry';
import { joinsHolder } from './holders';
import { newId } from './ids';
import {
  alignsRotation,
  bagAccepts,
  bagCount,
  bagItemWeight,
  dieFaceCount,
  displayName,
  drawnFaceUp,
  homeDeckMap,
  isHand,
  isHolder,
  ownerDecksById,
  raisedWhenMoved,
  sortByStacking,
  stackingComparator,
  tokenCount,
  withoutCardRotation,
} from './objects';
import { randomInt, secureRandomSource, type RandomSource } from './random';
import {
  bagOf,
  cardRotationOf,
  defaultBagDrawPosition,
  defaultDrawPosition,
  homeDeckOf,
  pointInObject,
  rollDieCommand,
  shuffleBagCommand,
  shuffleDeckCommand,
  shufflePiecesCommand,
  tokenSourceOf,
  tokenStackInHolder,
  tokensTakenFrom,
  topFaceUp,
} from './rules';
import type {
  BagObject,
  ButtonObject,
  ButtonStep,
  CardAttributes,
  CardDef,
  CardFilter,
  CardObject,
  CheckboxObject,
  ConditionMeasure,
  CheckStep,
  CounterStep,
  DeckObject,
  DieObject,
  FlipMode,
  FlipStep,
  IfStep,
  MessageStep,
  MoveStep,
  ObjectId,
  ObjectKind,
  PickStep,
  RecallStep,
  RepeatStep,
  RollStep,
  RotateStep,
  SortStep,
  StepOrientation,
  StepType,
  TableState,
  TabletopObject,
  TimerStep,
  TokenObject,
} from './types';
import { timerFinished } from './timer';
import { compareNumbers, COMPARE_SYMBOLS, describeFilter, matchesFilter, numericAttribute } from './cardFilter';
import { MAX_REPEAT } from './types';

export { MAX_STEPS, MAX_DEPTH } from './steps';

export const STEP_TYPES: StepType[] = [
  'move',
  'pick',
  'recall',
  'rotate',
  'flip',
  'shuffle',
  'sort',
  'roll',
  'counter',
  'check',
  'timer',
  'clear',
  'message',
  'click',
  'if',
  'repeat',
];

export const STEP_LABELS: Record<StepType, string> = {
  move: 'Move objects',
  pick: 'Pick cards',
  recall: 'Recall objects',
  rotate: 'Rotate',
  flip: 'Flip',
  shuffle: 'Shuffle',
  sort: 'Sort',
  roll: 'Roll or set dice',
  counter: 'Change counter',
  check: 'Check boxes',
  timer: 'Timer',
  clear: 'Clear drawings',
  message: 'Show message',
  click: 'Click a button',
  if: 'If / else',
  repeat: 'Repeat',
};

/** Most steps one click runs (a Repeat counts every round), so a button can't hang the page. */
export const MAX_RUN_STEPS = 10_000;

export const BUTTON_LABEL_PADDING = 6;
const MIN_FONT_SIZE = 6;

/** Largest label size for a button: its own setting, or (auto) one that suits the button's height. */
export function buttonMaxFontSize(b: Pick<ButtonObject, 'fontSize' | 'height'>): number {
  return b.fontSize ?? Math.max(10, Math.min(72, b.height * 0.42));
}

/**
 * Largest whole font size up to `max` at which `text`, word-wrapped, fits in `width` x `height`.
 * `measure(s, size)` is the rendered width of `s`; lines are `size` tall.
 */
export function fitFontSize(
  text: string,
  width: number,
  height: number,
  max: number,
  measure: (s: string, size: number) => number,
): number {
  const top = Math.max(MIN_FONT_SIZE, Math.floor(max));
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return top;
  const fits = (size: number) => {
    if (words.some((w) => measure(w, size) > width)) return false;
    let lines = 1;
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (measure(next, size) <= width) line = next;
      else {
        lines++;
        line = w;
      }
    }
    return lines * size <= height;
  };
  if (fits(top)) return top;
  let lo = MIN_FONT_SIZE;
  let hi = top;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function createStep(type: StepType): ButtonStep {
  const base = { id: newId(), objectIds: [] as ObjectId[] };
  switch (type) {
    case 'move':
      return { ...base, type, targetIds: [], deckMode: 'top', orientation: 'keep' };
    case 'pick':
      return { ...base, type, targetIds: [], orientation: 'keep', choose: 'edit' };
    case 'rotate':
      return { ...base, type, mode: 'by', degrees: 90 };
    case 'flip':
      return { ...base, type, mode: 'toggle' };
    case 'sort':
      return { ...base, type, by: 'original' };
    case 'counter':
      return { ...base, type, mode: 'add', amount: 1 };
    case 'check':
      return { ...base, type, mode: 'toggle' };
    case 'timer':
      return { ...base, type, mode: 'start' };
    case 'if':
      return { ...base, type, op: 'ge', value: 1, thenSteps: [], elseSteps: [] };
    case 'repeat':
      return { ...base, type, times: 2, steps: [] };
    case 'message':
      return { ...base, type, text: 'Message', show: 'toast' };
    case 'recall':
    case 'shuffle':
    case 'roll':
    case 'click':
    case 'clear':
      return { ...base, type };
  }
}

/** Kinds a step type can act on (a holder also stands for what lies on it). Unlisted types accept any object. */
const STEP_KINDS: Partial<Record<StepType, ObjectKind[]>> = {
  recall: ['card', 'deck', 'token', 'die', 'counter', 'label', 'image', 'bag'],
  pick: ['deck'],
  flip: ['card', 'deck'],
  shuffle: ['deck', 'bag'],
  sort: ['deck'],
  roll: ['die', 'deck'],
  counter: ['counter', 'deck'],
  check: ['checkbox', 'board', 'deck'],
  timer: ['timer'],
  clear: [...MARK_ANCHOR_KINDS],
  if: ['die', 'counter', 'deck', 'bag', 'token', 'checkbox', 'card'],
  repeat: [],
  message: [],
  click: ['button'],
};

export function stepAcceptsObject(type: StepType, o: TabletopObject): boolean {
  if ((type === 'roll' || type === 'counter' || type === 'check') && o.kind === 'deck') return !o.isPile;
  return STEP_KINDS[type]?.includes(o.kind) ?? true;
}

export type PickField = 'objects' | 'target' | 'value';

/** Steps with destinations (`targetIds`). */
const hasTargets = (step: ButtonStep): step is MoveStep | PickStep => step.type === 'move' || step.type === 'pick';

/** Steps whose number can come from objects on the table (`valueFrom`). */
export type ValueStep = MoveStep | FlipStep | RollStep | CounterStep | IfStep | RepeatStep | MessageStep;
const VALUE_STEPS = new Set<StepType>(['move', 'flip', 'roll', 'counter', 'if', 'repeat', 'message']);
export const takesValue = (step: ButtonStep): step is ValueStep => VALUE_STEPS.has(step.type);

/** Kinds with a number a step can use (`objectValue`). */
const VALUE_KINDS = new Set<ObjectKind>(['die', 'counter', 'deck', 'bag', 'token', 'checkbox']);
export const hasValue = (o: TabletopObject) => VALUE_KINDS.has(o.kind);

/**
 * The number an object stands for in a step's `valueFrom`: a die's face (a custom face's label when it is a number,
 * otherwise its position), a counter's value, the cards in a holder / pile, the pieces in a bag, the tokens in a
 * stack, 1 for a checked checkbox; 0 for anything else.
 */
export function objectValue(o: TabletopObject): number {
  switch (o.kind) {
    case 'die': {
      const label = o.faces?.[o.value - 1]?.label.trim() ?? '';
      return /^-?\d+(\.\d+)?$/.test(label) ? Number(label) : o.value;
    }
    case 'counter':
      return o.value;
    case 'deck':
      return o.cards.length;
    case 'bag':
      return bagCount(o);
    case 'token':
      return tokenCount(o);
    case 'checkbox':
      return o.checked ? 1 : 0;
    default:
      return 0;
  }
}

/** Sum of the values of the listed objects in `state` (missing ones count 0). */
export function sumOfValues(state: TableState, ids: readonly ObjectId[]): number {
  return ids.reduce((sum, id) => {
    const o = state.objects.find((x) => x.id === id);
    return o ? sum + objectValue(o) : sum;
  }, 0);
}

/**
 * A card's attributes: the ones of the definition in its owning holder's card list (so edits there count for cards
 * that are out), otherwise its own copy. Works for cards in holders (`CardDef`) and on the table (`CardObject`).
 */
export function cardAttributes(state: TableState, card: CardDef | CardObject): CardAttributes | undefined {
  const defId = 'kind' in card ? card.cardDefId : card.id;
  const owner = defId ? ownerDecksById(state.objects).get(defId) : undefined;
  const def = owner?.initialCards.find((c) => c.id === defId);
  return def ? def.attributes : card.attributes;
}

const passes = (state: TableState, card: CardDef | CardObject, where: CardFilter | undefined) =>
  !where || matchesFilter(cardAttributes(state, card), where);

/** Checks of an If step that look at cards (they read holders / piles and loose cards, not dice or counters). */
export const CARD_CHECKS = new Set<ConditionMeasure>(['top', 'any', 'count', 'attribute']);

/** The cards an If step looks at in `o`: a holder's / pile's cards (top first), or a loose card itself. */
const cardsIn = (o: TabletopObject | undefined): (CardDef | CardObject)[] => (o?.kind === 'deck' ? o.cards : o?.kind === 'card' ? [o] : []);

/** The number an If step's number checks compare (see `ConditionMeasure`), as `state` has it. */
export function conditionValue(state: TableState, step: IfStep): number {
  const measure = step.measure ?? 'value';
  let sum = 0;
  for (const id of step.objectIds) {
    const o = state.objects.find((x) => x.id === id);
    if (!o) continue;
    const cards = cardsIn(o);
    if (measure === 'value') sum += objectValue(o);
    else if (measure === 'attribute') sum += cards[0] ? numericAttribute(cardAttributes(state, cards[0]), step.attribute ?? '') : 0;
    else sum += cards.filter((c) => passes(state, c, step.where)).length;
  }
  return sum;
}

/** Whether an If step's condition holds in `state`. */
export function conditionHolds(state: TableState, step: IfStep): boolean {
  const objects = step.objectIds.map((id) => state.objects.find((x) => x.id === id)).filter((o) => cardsIn(o).length || o?.kind === 'deck');
  switch (step.measure) {
    case 'top':
      // Every picked holder / pile has a top card that matches (an empty one doesn't).
      return (
        objects.length > 0 &&
        objects.every((o) => {
          const top = cardsIn(o)[0];
          return !!top && passes(state, top, step.where);
        })
      );
    case 'any':
      return objects.some((o) => cardsIn(o).some((c) => passes(state, c, step.where)));
    default: {
      const right = step.valueFrom ? sumOfValues(state, step.valueFrom) : step.value;
      return compareNumbers(conditionValue(state, step), step.op, right);
    }
  }
}
/** A message step's text with `{value}` filled in from `state`. */
export function messageText(state: TableState, step: MessageStep): string {
  if (!step.valueFrom) return step.text;
  const v = sumOfValues(state, step.valueFrom);
  return step.text.replaceAll('{value}', String(Math.round(v * 100) / 100));
}

/** Whether `o` can be chosen for a step's object list, destination or value (a button never targets itself). */
export function canPick(step: ButtonStep, field: PickField, o: TabletopObject, buttonId: ObjectId): boolean {
  if (o.id === buttonId) return false;
  if (field === 'value') return takesValue(step) && hasValue(o);
  if (field === 'target') return hasTargets(step);
  // Card checks read holders, piles and loose cards; "a number on the table" reads everything with a value.
  if (step.type === 'if') return CARD_CHECKS.has(step.measure ?? 'value') ? o.kind === 'deck' || o.kind === 'card' : hasValue(o);
  return stepAcceptsObject(step.type, o);
}

/** Ids currently chosen in a step field. */
export function pickedIds(step: ButtonStep, field: PickField): ObjectId[] {
  if (field === 'objects') return step.objectIds;
  if (field === 'value') return takesValue(step) ? (step.valueFrom ?? []) : [];
  return hasTargets(step) ? step.targetIds : [];
}

/** `ids` with a pick applied: `toggle` adds or removes one id, `add` adds every given id (box selection). */
function pickInto(list: ObjectId[], ids: ObjectId[], how: 'toggle' | 'add'): ObjectId[] {
  if (how === 'toggle' && ids.length === 1 && list.includes(ids[0])) return list.filter((id) => id !== ids[0]);
  const added = [...new Set(ids)].filter((id) => !list.includes(id));
  return added.length ? [...list, ...added] : list;
}

/**
 * Applies a table pick to a step's object list, (move / pick steps) its destinations or (value steps) the objects
 * its number comes from: `toggle` adds or removes one object, `add` adds every given object (box selection).
 */
export function applyPick(step: ButtonStep, field: PickField, ids: ObjectId[], how: 'toggle' | 'add'): ButtonStep {
  if (ids.length === 0) return step;
  if (field === 'value') {
    if (!takesValue(step)) return step;
    const current = step.valueFrom ?? [];
    const valueFrom = pickInto(current, ids, how);
    return valueFrom === current ? step : { ...step, valueFrom };
  }
  if (field === 'target') {
    if (!hasTargets(step)) return step;
    const targetIds = pickInto(step.targetIds, ids, how);
    return targetIds === step.targetIds ? step : { ...step, targetIds };
  }
  const objectIds = pickInto(step.objectIds, ids, how);
  if (objectIds === step.objectIds) return step;
  return step.type === 'pick' ? withPickHolders(step, objectIds) : { ...step, objectIds };
}

/** Whether a Pick step's cards are set up with the step (rather than chosen when the button runs). */
export const picksInEdit = (step: PickStep) => step.choose === 'edit';

/** A Pick step with a new holder list; cards set up for holders no longer listed are dropped. */
export function withPickHolders(step: PickStep, objectIds: ObjectId[]): PickStep {
  if (!step.cards) return { ...step, objectIds };
  const kept = Object.entries(step.cards).filter(([holderId]) => objectIds.includes(holderId));
  return { ...step, objectIds, cards: kept.length ? Object.fromEntries(kept) : undefined };
}

/** A Pick step with the cards set up for one holder (card definition ids; none = nothing set up for it). */
export function withPickCards(step: PickStep, holderId: ObjectId, cardIds: readonly string[]): PickStep {
  const { [holderId]: _old, ...rest } = step.cards ?? {};
  const cards = cardIds.length ? { ...rest, [holderId]: [...new Set(cardIds)] } : rest;
  return { ...step, cards: Object.keys(cards).length ? cards : undefined };
}

/**
 * The cards a Pick step can be set up with for a holder / pile: a holder's definition (every card it owns,
 * wherever it is now), otherwise the cards in it.
 */
export function pickableCards(deck: DeckObject): CardDef[] {
  return !deck.isPile && deck.initialCards.length > 0 ? deck.initialCards : deck.cards;
}

/** The cards set up for `holderId` that it can still give (see `pickableCards`), in holder order. */
export function presetPickCards(step: PickStep, deck: DeckObject): CardDef[] {
  const wanted = new Set(step.cards?.[deck.id] ?? []);
  return pickableCards(deck).filter((c) => wanted.has(c.id));
}

/** Kinds that never count as lying on a holder (surfaces and controls). */
const NOT_HOLDER_CONTENT = new Set<TabletopObject['kind']>(['board', 'button', 'bag']);

/**
 * The objects a step acts on: the listed objects, where a holder stands for itself (its own cards) followed
 * by the loose pieces lying on it.
 */
export function resolveTargets(state: TableState, ids: readonly ObjectId[]): TabletopObject[] {
  const seen = new Set<ObjectId>();
  const out: TabletopObject[] = [];
  const add = (o: TabletopObject) => {
    if (seen.has(o.id)) return;
    seen.add(o.id);
    out.push(o);
  };
  const sorted = sortByStacking(state.objects);
  const cmp = stackingComparator(state.objects);
  for (const id of ids) {
    const o = state.objects.find((x) => x.id === id);
    if (!o) continue;
    add(o);
    if (isHolder(o)) {
      sorted
        .filter((m) => !NOT_HOLDER_CONTENT.has(m.kind) && !isHolder(m) && cmp(m, o) > 0 && pointInObject(objectCenter(m), o))
        .forEach(add);
    }
  }
  return out;
}

/** Cards the player chose for Pick steps while a button runs: `pickKey(stepId, holderId)` → card ids. */
export type PickChoices = Readonly<Record<string, readonly string[]>>;

export const pickKey = (stepId: string, holderId: ObjectId) => `${stepId}:${holderId}`;

/** A Pick step waiting for the player: the holder / pile as it is at that point of the run. */
export interface PendingPick {
  key: string;
  step: PickStep;
  deck: DeckObject;
}

class PickNeeded {
  readonly pick: PendingPick;
  constructor(pick: PendingPick) {
    this.pick = pick;
  }
}

/** Text a button shows after it ran (Show message steps, or a note that it was stopped). */
export interface ButtonMessage {
  text: string;
  show: 'toast' | 'dialog';
}

/** Applies commands to a working copy so that later steps see the effect of earlier ones. */
class Plan {
  commands: Command[] = [];
  state: TableState;
  readonly picks: PickChoices;
  /** Stop at a Pick step without a choice (instead of skipping it). */
  readonly interactive: boolean;
  readonly messages: ButtonMessage[] = [];
  /** Steps run so far (`MAX_RUN_STEPS`). */
  executed = 0;
  stopped = false;
  /** Buttons whose steps are running (the clicked one and those its Click steps run), so A → B → A can't loop. */
  readonly running = new Set<ObjectId>();
  /** Times each step was reached, so a Pick step in a Repeat asks again every round. */
  private readonly passes = new Map<string, number>();

  constructor(state: TableState, picks: PickChoices = {}, interactive = false) {
    this.state = state;
    this.picks = picks;
    this.interactive = interactive;
  }

  emit(cmd: Command): void {
    this.commands.push(cmd);
    this.state = applyCommand(this.state, cmd);
  }

  find(id: ObjectId | undefined): TabletopObject | undefined {
    return id === undefined ? undefined : this.state.objects.find((o) => o.id === id);
  }

  /** How often step `id` was reached before (0 the first time), counting this time. */
  pass(id: string): number {
    const n = this.passes.get(id) ?? 0;
    this.passes.set(id, n + 1);
    return n;
  }
}

const normalizeDegrees = (d: number) => ((d % 360) + 360) % 360;

/** A value step's number when it runs: the sum of its `valueFrom` objects now, or the typed `typed`. */
function stepValue(plan: Plan, step: ValueStep, typed: number): number;
function stepValue(plan: Plan, step: ValueStep, typed: number | undefined): number | undefined;
function stepValue(plan: Plan, step: ValueStep, typed: number | undefined): number | undefined {
  return step.valueFrom ? sumOfValues(plan.state, step.valueFrom) : typed;
}

/** A Move / Flip step's count (missing = all); one taken from the table is a whole number, at least 0. */
function stepCount(plan: Plan, step: MoveStep | FlipStep): number | undefined {
  const n = stepValue(plan, step, step.count);
  return n === undefined ? undefined : Math.max(0, Math.round(n));
}

function setOrientation(plan: Plan, card: CardObject, orientation: StepOrientation): void {
  if (orientation === 'keep' || card.faceUp === (orientation === 'faceUp')) return;
  plan.emit({ type: 'FlipCard', id: card.id });
}

/** Draws `count` cards from a deck/pile (not placing them anywhere); returns the new card ids in draw order. */
function drawCards(plan: Plan, deck: DeckObject, count: number, from: 'top' | 'bottom', orientation: StepOrientation): string[] {
  const cards = from === 'top' ? deck.cards : [...deck.cards].reverse();
  const ids: string[] = [];
  for (const c of cards.slice(0, count)) {
    const cardId = newId();
    ids.push(cardId);
    plan.emit({
      type: 'DrawCard',
      deckId: deck.id,
      cardId,
      position: defaultDrawPosition(deck),
      faceUp: orientation === 'keep' ? drawnFaceUp(deck, c) : orientation === 'faceUp',
      fromBottom: from === 'bottom',
    });
  }
  return ids;
}

/** Moves cards between decks, keeping their relative order. */
function moveCardsToDeck(plan: Plan, source: DeckObject, target: DeckObject, count: number, from: 'top' | 'bottom', o: StepOrientation) {
  const ids = drawCards(plan, source, count, from, o);
  // The last card added ends on top, so add from the one that has to end up lowest.
  const addOrder = from === 'top' ? [...ids].reverse() : ids;
  for (const cardId of addOrder) plan.emit({ type: 'AddCardToDeck', cardId, deckId: target.id });
}

/** Top-most card or pile lying on `target`, other than `exceptId`: where further cards are stacked. */
function stackTop(plan: Plan, target: TabletopObject, exceptId: string): TabletopObject | undefined {
  const cmp = stackingComparator(plan.state.objects);
  return plan.state.objects
    .filter(
      (o) =>
        (o.kind === 'card' || (o.kind === 'deck' && o.isPile)) &&
        o.id !== exceptId &&
        o.id !== target.id &&
        cmp(o, target) > 0 &&
        pointInObject(objectCenter(o), target),
    )
    .sort((a, b) => cmp(b, a))[0];
}

/**
 * Puts an item onto a destination that doesn't hold cards itself (a token, a board...): a card joins the
 * pile or forms a pile with the card already moved there (so the count shows), a pile merges into a pile
 * there, anything else is centred on the destination.
 */
function placeOnto(plan: Plan, target: TabletopObject, id: string, rotation: number | undefined): void {
  const item = plan.find(id);
  if (!item) return;
  const top = stackTop(plan, target, id);
  if (item.kind === 'card' && top?.kind === 'deck') return plan.emit({ type: 'AddCardToDeck', cardId: id, deckId: top.id });
  if (item.kind === 'card' && top?.kind === 'card') {
    return plan.emit({ type: 'MergeCards', cardId: id, targetCardId: top.id, pileId: newId() });
  }
  if (item.kind === 'deck' && item.isPile && top?.kind === 'deck') {
    return plan.emit({ type: 'MergePileIntoDeck', pileId: id, deckId: top.id });
  }
  const c = objectCenter(target);
  const position = { x: Math.round(c.x - item.width / 2), y: Math.round(c.y - item.height / 2) };
  // A token moved into a slot that already holds an identical stack joins it (as a player's drop would).
  const stack = item.kind === 'token' && isHolder(target) ? tokenStackInHolder(plan.state, target, item) : undefined;
  if (stack) return plan.emit({ type: 'MergeTokens', id, targetId: stack.id });
  // A piece moved onto a holder goes into it (lining up in a spread); moved anywhere else, it leaves its holder.
  const into = isHolder(target) && joinsHolder(item) ? target.id : joinsHolder(item) && item.holderId ? null : undefined;
  plan.emit({
    type: 'MoveObject',
    id,
    position,
    toFront: raisedWhenMoved(item),
    rotation,
    ...(into !== undefined ? { holderId: into } : {}),
  });
}

/**
 * Takes `count` pieces out of a bag (not placing them anywhere); returns the ids of the objects now on the
 * table, in draw order. A token stack gives up its tokens one by one.
 */
function drawFromBag(plan: Plan, bag: BagObject, count: number, from: 'top' | 'bottom', orientation: StepOrientation): string[] {
  const entries = from === 'top' ? bag.items : [...bag.items].reverse();
  const ids: string[] = [];
  for (const entry of entries) {
    const n = Math.min(count - ids.length, bagItemWeight(entry));
    for (let k = 0; k < n; k++) {
      const fresh = newId();
      plan.emit({ type: 'BagDraw', bagId: bag.id, itemId: entry.id, newId: fresh, position: defaultBagDrawPosition(bag) });
      // The last token of a stack (and any other entry) comes out as itself.
      const id = plan.find(fresh) ? fresh : entry.id;
      const drawn = plan.find(id);
      if (drawn?.kind === 'card') setOrientation(plan, drawn, orientation);
      ids.push(id);
    }
    if (ids.length >= count) break;
  }
  return ids;
}

/** Puts an object that is on the table onto a destination: into a holder/pile/bag, or onto any other object. */
function deliver(plan: Plan, target: TabletopObject, id: string, rotation: number | undefined): void {
  const item = plan.find(id);
  if (!item) return;
  if (target.kind === 'bag') return plan.emit({ type: 'BagPut', bagId: target.id, objectId: id });
  if (target.kind === 'deck' && item.kind === 'card') return plan.emit({ type: 'AddCardToDeck', cardId: id, deckId: target.id });
  if (target.kind === 'deck' && item.kind === 'deck' && item.isPile) {
    return plan.emit({ type: 'MergePileIntoDeck', pileId: id, deckId: target.id });
  }
  // The hand only holds cards: other pieces stay where they are.
  if (isHand(target)) return;
  placeOnto(plan, target, id, rotation);
}

/**
 * Move step: holders, piles and bags give up cards or pieces (the container itself never moves); cards go
 * into a destination holder/pile, pieces into a destination bag, and everything is stacked on any other
 * destination; other pieces are centred on the destination. With several destinations, cards and pieces
 * from containers are dealt to them in turn, `count` each, and loose pieces go one per destination in turn.
 */
function planMove(plan: Plan, step: MoveStep): void {
  const targets = step.targetIds.map((id) => plan.find(id)).filter((t): t is TabletopObject => !!t);
  const count = stepCount(plan, step);
  if (targets.length === 1) moveToOne(plan, step, count, targets[0]);
  else if (targets.length > 1)
    dealToMany(
      plan,
      step,
      count,
      targets.map((t) => t.id),
    );
}

const alignedRotation = (target: TabletopObject) => (isHolder(target) && alignsRotation(target) ? target.rotation : undefined);

/** Takes `n` tokens off a token stack, as a new stack lying where it lies; all of them = the stack itself. Returns what moves. */
function takeTokens(plan: Plan, token: TokenObject, n: number): string {
  if (n >= tokenCount(token)) return token.id;
  const fresh = newId();
  plan.emit({ type: 'SplitTokens', id: token.id, newId: fresh, count: n, position: token.position });
  return plan.find(fresh) ? fresh : token.id;
}

/**
 * Draws a holder's / pile's cards matching the step's filter, the first `n` of them from its top or bottom (all when
 * missing); returns the loose card ids in draw order.
 */
function drawMatching(plan: Plan, deck: DeckObject, n: number | undefined, step: MoveStep): string[] {
  const ordered = step.deckMode === 'top' ? deck.cards : [...deck.cards].reverse();
  const picked = ordered.filter((c) => passes(plan.state, c, step.where)).slice(0, n ?? Infinity);
  return drawChosen(plan, deck.id, picked, step.orientation);
}

function moveToOne(plan: Plan, step: MoveStep, n: number | undefined, target: TabletopObject): void {
  const into = target.kind === 'deck' ? target : undefined;
  const rotation = alignedRotation(target);
  for (const listed of resolveTargets(plan.state, step.objectIds)) {
    // Earlier iterations may have consumed it (an emptied pile, a merged card).
    const src = plan.find(listed.id);
    if (!src || src.id === target.id) continue;
    if (step.where) {
      // Filtered: only cards move, from holders / piles or lying loose.
      if (src.kind === 'deck') {
        const ids = drawMatching(plan, src, n, step);
        // The last card put into a holder / bag ends on top, so add from the one that has to end up lowest.
        const reverse = into ? step.deckMode === 'top' : target.kind === 'bag';
        for (const id of reverse ? [...ids].reverse() : ids) deliver(plan, target, id, rotation);
      } else if (src.kind === 'card' && passes(plan.state, src, step.where)) {
        setOrientation(plan, src, step.orientation);
        deliver(plan, target, src.id, rotation);
      }
      continue;
    }
    if (src.kind === 'bag') {
      if (isHand(target)) {
        // Only the bag's cards and piles can go into the hand.
        const entries = src.items.filter((i) => i.kind === 'card' || i.kind === 'deck');
        const ordered = step.deckMode === 'bottom' ? [...entries].reverse() : entries;
        for (const entry of ordered.slice(0, n ?? ordered.length)) {
          plan.emit({ type: 'BagDraw', bagId: src.id, itemId: entry.id, newId: newId(), position: defaultBagDrawPosition(src) });
          const drawn = plan.find(entry.id);
          if (drawn?.kind === 'card') setOrientation(plan, drawn, step.orientation);
          if (drawn) deliver(plan, target, entry.id, rotation);
        }
        continue;
      }
      const count = Math.min(n ?? bagCount(src), bagCount(src));
      for (const id of drawFromBag(plan, src, count, step.deckMode, step.orientation)) deliver(plan, target, id, rotation);
    } else if (src.kind === 'deck') {
      const count = Math.min(n ?? src.cards.length, src.cards.length);
      if (count === 0) continue;
      if (into) moveCardsToDeck(plan, src, into, count, step.deckMode, step.orientation);
      else {
        const ids = drawCards(plan, src, count, step.deckMode, step.orientation);
        // The last card put into a bag ends on top, so add from the one that has to end up lowest.
        for (const cardId of target.kind === 'bag' ? [...ids].reverse() : ids) deliver(plan, target, cardId, rotation);
      }
    } else if (src.kind === 'card') {
      setOrientation(plan, src, step.orientation);
      deliver(plan, target, src.id, rotation);
    } else if (src.kind === 'token' && n !== undefined) {
      // A token stack gives up `count` tokens, like a holder gives up cards.
      if (n > 0 && !isHand(target)) deliver(plan, target, takeTokens(plan, src, n), rotation);
    } else if (target.kind !== 'bag' || bagAccepts(src)) {
      deliver(plan, target, src.id, rotation);
    }
  }
}

function dealToMany(plan: Plan, step: MoveStep, count: number | undefined, targetIds: ObjectId[]): void {
  const isTarget = new Set(targetIds);
  const n = targetIds.length;
  const deliverTo = (i: number, id: string) => {
    const target = plan.find(targetIds[i % n]);
    if (target) deliver(plan, target, id, alignedRotation(target));
  };
  // Loose pieces take turns across all sources, so four listed cards and four destinations give one each.
  let turn = 0;
  for (const listed of resolveTargets(plan.state, step.objectIds)) {
    const src = plan.find(listed.id);
    if (!src || isTarget.has(src.id)) continue;
    if (step.where) {
      if (src.kind === 'deck')
        drawMatching(plan, src, count === undefined ? undefined : count * n, step).forEach((id, i) => deliverTo(i, id));
      else if (src.kind === 'card' && passes(plan.state, src, step.where)) {
        setOrientation(plan, src, step.orientation);
        deliverTo(turn++, src.id);
      }
      continue;
    }
    if (src.kind === 'bag' || src.kind === 'deck') {
      const available = src.kind === 'bag' ? bagCount(src) : src.cards.length;
      const total = Math.min(count === undefined ? available : count * n, available);
      if (total === 0) continue;
      const ids =
        src.kind === 'bag'
          ? drawFromBag(plan, src, total, step.deckMode, step.orientation)
          : drawCards(plan, src, total, step.deckMode, step.orientation);
      // Dealt like cards at a table: one to each destination in turn, round after round.
      ids.forEach((id, i) => deliverTo(i, id));
    } else if (src.kind === 'card') {
      setOrientation(plan, src, step.orientation);
      deliverTo(turn++, src.id);
    } else if (src.kind === 'token' && count !== undefined) {
      // A token stack deals `count` tokens to each destination, while it has them.
      let left = tokenCount(src);
      for (let i = 0; i < n && left > 0 && count > 0; i++) {
        const now = plan.find(src.id);
        if (now?.kind !== 'token') break;
        const take = Math.min(count, left);
        left -= take;
        deliverTo(i, takeTokens(plan, now, take));
      }
    } else {
      const target = plan.find(targetIds[turn % n]);
      if (target && (target.kind !== 'bag' || bagAccepts(src))) deliverTo(turn++, src.id);
    }
  }
}

/** Draws the chosen cards of a holder / pile one by one (in holder order); returns the new card ids. */
function drawChosen(plan: Plan, deckId: ObjectId, picked: CardDef[], orientation: StepOrientation): string[] {
  const ids: string[] = [];
  for (const c of picked) {
    const now = plan.find(deckId);
    if (now?.kind !== 'deck') break;
    const index = now.cards.findIndex((x) => x.id === c.id);
    if (index < 0) continue;
    const cardId = newId();
    ids.push(cardId);
    plan.emit({
      type: 'DrawCard',
      deckId,
      cardId,
      position: defaultDrawPosition(now),
      faceUp: orientation === 'keep' ? drawnFaceUp(now, c) : orientation === 'faceUp',
      index,
    });
  }
  return ids;
}

/** Whether a card lies on / in one of the step's destinations already (so it stays where it is). */
function onTarget(plan: Plan, targets: readonly TabletopObject[], o: TabletopObject): boolean {
  const cmp = stackingComparator(plan.state.objects);
  return targets.some((t) => t.kind !== 'deck' && t.kind !== 'bag' && cmp(o, t) > 0 && pointInObject(objectCenter(o), t));
}

/**
 * Takes a card (by definition id) out of wherever it is now (another holder or pile, a bag, or lying loose on
 * the table) as a loose card with the step's side; returns its id. Cards already in or on a destination, and
 * ones in a pile inside a bag, stay where they are.
 */
function fetchCard(plan: Plan, defId: string, skip: ReadonlySet<ObjectId>, targets: readonly TabletopObject[], o: StepOrientation) {
  for (const obj of plan.state.objects) {
    if (skip.has(obj.id)) continue;
    if (obj.kind === 'card' && obj.cardDefId === defId) {
      if (onTarget(plan, targets, obj)) return undefined;
      setOrientation(plan, obj, o);
      return obj.id;
    }
    if (obj.kind === 'deck') {
      const def = obj.cards.find((c) => c.id === defId);
      if (def) return drawChosen(plan, obj.id, [def], o)[0];
    }
    if (obj.kind === 'bag') {
      const item = obj.items.find((i) => i.kind === 'card' && i.cardDefId === defId);
      if (!item) continue;
      plan.emit({ type: 'BagDraw', bagId: obj.id, itemId: item.id, newId: newId(), position: defaultBagDrawPosition(obj) });
      const drawn = plan.find(item.id);
      if (drawn?.kind !== 'card') return undefined;
      setOrientation(plan, drawn, o);
      return drawn.id;
    }
  }
  return undefined;
}

/** Cards set up for a Pick step that have left the holder / pile: fetched from wherever they are, in holder order. */
function fetchMissing(plan: Plan, deck: DeckObject, chosen: readonly string[], targets: readonly TabletopObject[], o: StepOrientation) {
  const here = new Set(deck.cards.map((c) => c.id));
  const order = pickableCards(deck).map((c) => c.id);
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  const missing = [...new Set(chosen)].filter((id) => !here.has(id)).sort((a, b) => rank(a) - rank(b));
  const skip = new Set<ObjectId>([deck.id, ...targets.map((t) => t.id)]);
  return missing.map((id) => fetchCard(plan, id, skip, targets, o)).filter((id): id is string => !!id);
}

/** Puts a Pick step's chosen cards next to the holder: one card, or one pile (holder order, top first). */
function pickNextTo(plan: Plan, step: PickStep, deck: DeckObject, picked: CardDef[], chosen: readonly string[] | null): void {
  const position = defaultDrawPosition(deck);
  let spot: string | undefined;
  if (picked.length === 1) spot = drawChosen(plan, deck.id, picked, step.orientation)[0];
  else if (picked.length > 1) {
    spot = newId();
    const ids = picked.map((c) => c.id);
    plan.emit({ type: 'DrawCards', deckId: deck.id, pileId: spot, position, count: ids.length, cardIds: ids });
    const pile = plan.find(spot);
    if (pile?.kind === 'deck' && step.orientation !== 'keep') {
      const faceUp = step.orientation === 'faceUp';
      plan.emit({ type: 'UpdateObject', id: spot, patch: { cards: pile.cards.map((c) => ({ ...c, faceUp })) } });
    }
  }
  if (!chosen) return;
  // Cards fetched from elsewhere go under the ones taken from the holder.
  for (const cardId of fetchMissing(plan, deck, chosen, [], step.orientation)) {
    const there = plan.find(spot);
    if (there?.kind === 'deck') {
      plan.emit({ type: 'AddCardToDeck', cardId, deckId: there.id, index: there.cards.length });
      continue;
    }
    plan.emit({ type: 'MoveObject', id: cardId, position, toFront: true });
    if (there?.kind === 'card') {
      spot = newId();
      plan.emit({ type: 'MergeCards', cardId: there.id, targetCardId: cardId, pileId: spot });
    } else spot = cardId;
  }
}

/**
 * Pick step: takes chosen cards from each listed holder / pile: the ones set up with the step (fetched from
 * wherever they are now when they have left it), or the ones the player chose while the button runs
 * (`plan.picks`; an interactive run stops here to ask). They go onto the destination (dealt in turn with
 * several), or next to the holder (one pile).
 */
function planPick(plan: Plan, step: PickStep): void {
  const targets = step.targetIds.map((id) => plan.find(id)).filter((t): t is TabletopObject => !!t);
  const preset = picksInEdit(step);
  const pass = plan.pass(step.id);
  // Later rounds of a Repeat ask again, under their own key.
  const keyId = pass === 0 ? step.id : `${step.id}#${pass}`;
  let turn = 0;
  for (const id of step.objectIds) {
    const deck = plan.find(id);
    if (deck?.kind !== 'deck' || (!preset && deck.cards.length === 0)) continue;
    const key = pickKey(keyId, deck.id);
    const chosen = preset ? (step.cards?.[deck.id] ?? []) : plan.picks[key];
    if (!chosen) {
      if (plan.interactive) throw new PickNeeded({ key, step, deck });
      continue;
    }
    if (chosen.length === 0) continue;
    const wanted = new Set(chosen);
    const picked = deck.cards.filter((c) => wanted.has(c.id));
    if (targets.length === 0) {
      pickNextTo(plan, step, deck, picked, preset ? chosen : null);
      continue;
    }
    const ids = [
      ...drawChosen(plan, deck.id, picked, step.orientation),
      ...(preset ? fetchMissing(plan, deck, chosen, targets, step.orientation) : []),
    ];
    if (targets.length === 1) {
      const target = targets[0];
      // The last card put into a holder / bag ends on top, so add from the one that has to end up lowest.
      const order = target.kind === 'deck' || target.kind === 'bag' ? [...ids].reverse() : ids;
      for (const cardId of order) deliver(plan, target, cardId, alignedRotation(target));
    } else {
      for (const cardId of ids) {
        const target = plan.find(targets[turn++ % targets.length].id);
        if (target) deliver(plan, target, cardId, alignedRotation(target));
      }
    }
  }
}

function planRecall(plan: Plan, step: RecallStep, random: RandomSource): void {
  const reset = new Set<ObjectId>();
  // Holders and bags the step gathers into, in order: the recall options apply to them afterwards.
  const gathered = new Set<ObjectId>();
  const resetOnce = (deckId: ObjectId) => {
    gathered.add(deckId);
    if (reset.has(deckId) || plan.find(deckId)?.kind !== 'deck') return;
    reset.add(deckId);
    plan.emit({ type: 'ResetDeck', deckId, keepCardTurn: true });
  };
  for (const listed of resolveTargets(plan.state, step.objectIds)) {
    const o = plan.find(listed.id);
    if (!o) continue;
    if (o.kind === 'bag') {
      gathered.add(o.id);
      plan.emit({ type: 'RecallToBag', bagId: o.id });
    } else if (o.kind === 'token') {
      // A stack gathers the tokens taken off it; a loose token goes back to its bag or stack.
      const taken = tokensTakenFrom(plan.state, o);
      const bag = bagOf(plan.state, o);
      if (taken.length > 0) taken.forEach((t) => plan.emit({ type: 'RecallToken', id: t.id }));
      else if (bag) plan.emit({ type: 'BagPut', bagId: bag.id, objectId: o.id });
      else if (tokenSourceOf(plan.state, o)) plan.emit({ type: 'RecallToken', id: o.id });
    } else if (o.kind === 'card') {
      const bag = bagOf(plan.state, o);
      const home = homeDeckOf(plan.state, o);
      if (bag) plan.emit({ type: 'BagPut', bagId: bag.id, objectId: o.id });
      else if (home && !home.isPile) {
        gathered.add(home.id);
        plan.emit({ type: 'AddCardToDeck', cardId: o.id, deckId: home.id });
      }
    } else if (o.kind === 'deck') {
      if (!o.isPile) gathered.add(o.id);
      if (!o.isPile && o.initialCards.length > 0) resetOnce(o.id);
      // Cards from other holders lying in this one go back to theirs.
      const homes = homeDeckMap(plan.state.objects);
      const now = plan.find(o.id);
      for (const c of now?.kind === 'deck' ? now.cards : []) {
        const home = homes.get(c.id);
        if (home && home !== o.id) resetOnce(home);
      }
    } else {
      const bag = bagOf(plan.state, o);
      if (bag) plan.emit({ type: 'BagPut', bagId: bag.id, objectId: o.id });
    }
  }
  for (const id of gathered) {
    let o = plan.find(id);
    if (o?.kind === 'deck' && !o.isPile) {
      if ((step.rotation ?? 'reset') === 'reset') {
        if (o.cardTurn !== undefined) plan.emit({ type: 'UpdateObject', id, patch: { cardTurn: undefined } });
        // Cards that kept their own angle when put in lie like the others again.
        if (o.cards.some((c) => c.rotation !== undefined))
          plan.emit({ type: 'UpdateObject', id, patch: { cards: o.cards.map(withoutCardRotation) } });
        o = plan.find(id);
        if (o?.kind !== 'deck') continue;
      }
      const side = step.orientation ?? 'faceDown';
      if (side !== 'keep') {
        const before = o.cards;
        const cards: CardDef[] = before.map(({ faceUp: _old, ...c }) => (side === 'faceUp' ? { ...c, faceUp: true } : c));
        if (cards.some((c, i) => c.faceUp !== before[i].faceUp)) plan.emit({ type: 'UpdateObject', id, patch: { cards } });
      }
      o = plan.find(id);
      if (step.shuffle && o?.kind === 'deck' && o.cards.length > 1) plan.emit(shuffleDeckCommand(o, random));
    } else if (step.shuffle && o?.kind === 'bag' && o.items.length > 1) {
      plan.emit(shuffleBagCommand(o, random));
    }
  }
}

function planRotate(plan: Plan, step: RotateStep): void {
  for (const o of resolveTargets(plan.state, step.objectIds)) {
    if (isHolder(o)) {
      // A holder stands for what is in it: its cards turn (`cardTurn`), the holder itself stays as it is.
      const target = normalizeDegrees(step.mode === 'by' ? cardRotationOf(o) + step.degrees : step.degrees);
      const turn = normalizeDegrees(target - (o.cardRotation ?? 0));
      plan.emit({ type: 'UpdateObject', id: o.id, patch: { cardTurn: turn === 0 ? undefined : turn } });
      continue;
    }
    const rotation = step.mode === 'by' ? o.rotation + step.degrees : step.degrees;
    plan.emit({ type: 'MoveObject', id: o.id, position: o.position, rotation: normalizeDegrees(rotation) });
  }
}

/** Whether a card (or a deck's top card) showing `faceUp` is turned over by a flip in `mode`. */
function flipsOver(mode: FlipMode, faceUp: boolean, random: RandomSource): boolean {
  if (mode === 'toggle') return true;
  if (mode === 'random') return randomInt(2, random) === 1;
  return faceUp !== (mode === 'faceUp');
}

function planFlip(plan: Plan, step: FlipStep, random: RandomSource): void {
  const count = stepCount(plan, step);
  let looseLeft = count ?? Infinity;
  for (const o of resolveTargets(plan.state, step.objectIds)) {
    if (o.kind === 'card') {
      if (looseLeft <= 0 || !passes(plan.state, o, step.where)) continue;
      looseLeft--;
      if (flipsOver(step.mode, o.faceUp, random)) plan.emit({ type: 'FlipCard', id: o.id });
    } else if (o.kind === 'deck' && o.cards.length > 0) {
      if (count === undefined && !step.where) {
        // A deck/pile is turned over as a whole when its top side isn't the requested one.
        if (flipsOver(step.mode, topFaceUp(o), random)) plan.emit({ type: 'FlipDeck', id: o.id });
      } else {
        // Only its top (matching) cards: each is turned over where it lies, so the order stays.
        const cards = o.cards.filter((c) => passes(plan.state, c, step.where)).slice(0, count ?? Infinity);
        for (const c of cards) {
          if (flipsOver(step.mode, c.faceUp === true, random)) plan.emit({ type: 'FlipDeckCard', deckId: o.id, cardId: c.id });
        }
      }
    }
  }
}

/** The face a Set step turns `die` to: the step's value, kept within the die's faces. */
export function setDieFace(die: DieObject, value: number | undefined): number {
  return Math.min(dieFaceCount(die), Math.max(1, Math.round(value ?? 1)));
}

function planRoll(plan: Plan, step: RollStep, random: RandomSource): void {
  const face = step.mode === 'set' ? stepValue(plan, step, step.value) : undefined;
  for (const o of resolveTargets(plan.state, step.objectIds)) {
    if (o.kind !== 'die') continue;
    if (step.mode !== 'set') plan.emit(rollDieCommand(o, random));
    else {
      const value = setDieFace(o, face);
      if (value !== o.value) plan.emit({ type: 'UpdateObject', id: o.id, patch: { value } });
    }
  }
}

function planCounter(plan: Plan, step: CounterStep): void {
  const amount = stepValue(plan, step, step.amount);
  for (const o of resolveTargets(plan.state, step.objectIds)) {
    if (o.kind !== 'counter') continue;
    const delta = step.mode === 'add' ? amount : step.mode === 'subtract' ? -amount : amount - o.value;
    plan.emit({ type: 'IncrementCounter', id: o.id, delta });
  }
}

function planSort(plan: Plan, step: SortStep): void {
  for (const o of resolveTargets(plan.state, step.objectIds)) {
    if (o.kind === 'deck') plan.emit({ type: 'SortDeck', id: o.id, by: step.by });
  }
}

/** Checkboxes lying on a board (above it, centre inside it). */
function checkboxesOn(state: TableState, board: TabletopObject): CheckboxObject[] {
  const cmp = stackingComparator(state.objects);
  return state.objects.filter(
    (o): o is CheckboxObject => o.kind === 'checkbox' && cmp(o, board) > 0 && pointInObject(objectCenter(o), board),
  );
}

function planCheck(plan: Plan, step: CheckStep): void {
  const seen = new Set<ObjectId>();
  const boxes: CheckboxObject[] = [];
  for (const o of resolveTargets(plan.state, step.objectIds)) {
    const found = o.kind === 'checkbox' ? [o] : o.kind === 'board' ? checkboxesOn(plan.state, o) : [];
    for (const b of found) {
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      boxes.push(b);
    }
  }
  for (const b of boxes) {
    const checked = step.mode === 'toggle' ? !b.checked : step.mode === 'check';
    if (checked !== b.checked) plan.emit({ type: 'UpdateObject', id: b.id, patch: { checked } });
  }
}

function planTimer(plan: Plan, step: TimerStep, now: number): void {
  for (const o of resolveTargets(plan.state, step.objectIds)) {
    if (o.kind !== 'timer') continue;
    const running = o.startedAt !== undefined;
    const finished = timerFinished(o, now);
    const start = () => plan.emit({ type: 'StartTimer', id: o.id, at: now });
    const reset = () => plan.emit({ type: 'ResetTimer', id: o.id });
    switch (step.mode) {
      case 'start':
        // A countdown that ran out starts over; a running one keeps going.
        if (finished) {
          reset();
          start();
        } else if (!running) start();
        break;
      case 'pause':
        if (running) plan.emit({ type: 'PauseTimer', id: o.id, at: now });
        break;
      case 'toggle':
        if (finished) {
          reset();
          start();
        } else if (running) plan.emit({ type: 'PauseTimer', id: o.id, at: now });
        else start();
        break;
      case 'reset':
        reset();
        break;
      case 'restart':
        reset();
        start();
        break;
    }
  }
}

function planStep(plan: Plan, step: ButtonStep, random: RandomSource, now: number): void {
  switch (step.type) {
    case 'move':
      return planMove(plan, step);
    case 'pick':
      return planPick(plan, step);
    case 'recall':
      return planRecall(plan, step, random);
    case 'rotate':
      return planRotate(plan, step);
    case 'flip':
      return planFlip(plan, step, random);
    case 'shuffle':
      for (const o of resolveTargets(plan.state, step.objectIds)) {
        if (o.kind === 'deck' && o.cards.length > 1) plan.emit(shuffleDeckCommand(o, random));
        else if (o.kind === 'bag' && o.items.length > 1) plan.emit(shuffleBagCommand(o, random));
        // A holder also shuffles the stack of pieces in it.
        const pieces = isHolder(o) ? shufflePiecesCommand(plan.state.objects, o.id, random) : null;
        if (pieces) plan.emit(pieces);
      }
      return;
    case 'sort':
      return planSort(plan, step);
    case 'roll':
      return planRoll(plan, step, random);
    case 'counter':
      return planCounter(plan, step);
    case 'check':
      return planCheck(plan, step);
    case 'timer':
      return planTimer(plan, step, now);
    case 'clear': {
      const sheets = new Set(step.objectIds);
      const { strokes, text } = plan.state.annotations;
      const strokeIds = strokes.filter((s) => s.objectId && sheets.has(s.objectId)).map((s) => s.id);
      const textIds = text.filter((t) => t.objectId && sheets.has(t.objectId)).map((t) => t.id);
      if (strokeIds.length || textIds.length) plan.emit({ type: 'EraseAnnotations', strokeIds, textIds });
      return;
    }
    case 'message':
      plan.messages.push({ text: messageText(plan.state, step), show: step.show });
      return;
    case 'click':
      for (const id of step.objectIds) {
        const b = plan.find(id);
        if (b?.kind !== 'button' || plan.running.has(b.id) || plan.stopped) continue;
        runButtonSteps(plan, b, random, now);
      }
      return;
    case 'if':
      return runSteps(plan, conditionHolds(plan.state, step) ? step.thenSteps : step.elseSteps, random, now);
    case 'repeat': {
      const times = Math.min(MAX_REPEAT, Math.max(0, Math.round(stepValue(plan, step, step.times))));
      for (let i = 0; i < times && !plan.stopped; i++) runSteps(plan, step.steps, random, now);
      return;
    }
  }
}

/** Runs steps in order, until the run has used up `MAX_RUN_STEPS`. */
function runSteps(plan: Plan, steps: readonly ButtonStep[], random: RandomSource, now: number): void {
  for (const step of steps) {
    if (plan.stopped) return;
    if (++plan.executed > MAX_RUN_STEPS) {
      plan.stopped = true;
      plan.messages.push({ text: `Stopped after ${MAX_RUN_STEPS} steps (check the Repeat steps).`, show: 'toast' });
      return;
    }
    planStep(plan, step, random, now);
  }
}

/** Runs a button's steps, marked as running while they do (see `Plan.running`). */
function runButtonSteps(plan: Plan, button: ButtonObject, random: RandomSource, now: number): void {
  plan.running.add(button.id);
  try {
    runSteps(plan, button.steps, random, now);
  } finally {
    plan.running.delete(button.id);
  }
}

/**
 * The command that runs a button's steps in order, or null when nothing would change. Randomness, the time
 * (`now`, for timers) and new object ids are decided here, so the returned command replays deterministically.
 * Pick steps chosen at run time use the cards in `picks`; holders without a choice are skipped.
 */
export function planButton(
  state: TableState,
  button: ButtonObject,
  random: RandomSource = secureRandomSource,
  now: number = Date.now(),
  picks: PickChoices = {},
): Command | null {
  const plan = new Plan(state, picks);
  runButtonSteps(plan, button, random, now);
  return finishPlan(plan, state);
}

function finishPlan(plan: Plan, state: TableState): Command | null {
  if (plan.state === state || plan.commands.length === 0) return null;
  return { type: 'Batch', commands: plan.commands };
}

export type ButtonRun = { done: true; command: Command | null; messages: ButtonMessage[] } | { done: false; pick: PendingPick };

/**
 * Like `planButton`, but stops at the first Pick step holder without a choice in `picks` and returns it, so the
 * player can choose. Plan again with the choice added (and the same random source seed and `now`) to go on.
 * When done, also returns the messages to show.
 */
export function planButtonRun(state: TableState, button: ButtonObject, random: RandomSource, now: number, picks: PickChoices): ButtonRun {
  const plan = new Plan(state, picks, true);
  try {
    runButtonSteps(plan, button, random, now);
  } catch (e) {
    if (e instanceof PickNeeded) return { done: false, pick: e.pick };
    throw e;
  }
  return { done: true, command: finishPlan(plan, state), messages: plan.messages };
}

function nameOf(state: TableState, id: ObjectId): string {
  const o = state.objects.find((x) => x.id === id);
  return o ? displayName(o) : 'missing object';
}

/** Short list of object names for step summaries. */
export function describeObjects(state: TableState, ids: readonly ObjectId[]): string {
  if (ids.length === 0) return 'nothing selected';
  const names = ids.slice(0, 3).map((id) => nameOf(state, id));
  return ids.length > 3 ? `${names.join(', ')} +${ids.length - 3} more` : names.join(', ');
}

/** A value step's number in a summary: the typed one, or where it comes from, e.g. "(value of Die + Die 2)". */
function numberText(state: TableState, step: ValueStep, typed: number | undefined): string {
  if (!step.valueFrom) return String(typed);
  if (step.valueFrom.length === 0) return '(no value picked)';
  const names = step.valueFrom.slice(0, 3).map((id) => nameOf(state, id));
  const more = step.valueFrom.length > 3 ? ` +${step.valueFrom.length - 3} more` : '';
  return `(value of ${names.join(' + ')}${more})`;
}

/** One-line summary of a step, e.g. "Move top 2 cards of Deck to Hand". */
export function describeStep(state: TableState, step: ButtonStep): string {
  const what = describeObjects(state, step.objectIds);
  switch (step.type) {
    case 'move': {
      const to = step.targetIds.length ? describeObjects(state, step.targetIds) : 'no destination';
      const all = step.count === undefined && !step.valueFrom;
      const n = numberText(state, step, step.count);
      const subject = all ? what : `${step.deckMode} ${n} card${n === '1' ? '' : 's'} of ${what}`;
      const only = step.where ? ` (only ${describeFilter(step.where)})` : '';
      if (step.targetIds.length > 1) return `${all ? `Move ${what} to ${to} in turn` : `Move ${subject} to each of ${to}`}${only}`;
      return `Move ${subject} to ${to}${only}`;
    }
    case 'recall': {
      const extras = [
        step.orientation === 'faceUp' ? 'face up' : step.orientation === 'keep' ? 'keeping card sides' : '',
        step.shuffle ? 'shuffled' : '',
        step.rotation === 'keep' ? 'keeping card rotation' : '',
      ].filter(Boolean);
      return `Recall ${what}${extras.length ? ` (${extras.join(', ')})` : ''}`;
    }
    case 'rotate': {
      // A holder stands for its cards, so a step on one holder reads "the cards in …".
      const only = step.objectIds.length === 1 ? state.objects.find((x) => x.id === step.objectIds[0]) : undefined;
      const subject = only && isHolder(only) ? `the cards in ${what}` : what;
      return step.mode === 'by' ? `Rotate ${subject} by ${step.degrees}°` : `Rotate ${subject} to ${step.degrees}°`;
    }
    case 'flip': {
      const side = { toggle: '', faceUp: ' face up', faceDown: ' face down', random: ' at random' }[step.mode];
      const only = step.where ? ` (only ${describeFilter(step.where)})` : '';
      if (step.count === undefined && !step.valueFrom) return `Flip ${what}${side}${only}`;
      const n = numberText(state, step, step.count);
      return `Flip first ${n} card${n === '1' ? '' : 's'} of ${what}${side}${only}`;
    }
    case 'shuffle':
      return `Shuffle ${what}`;
    case 'sort':
      return step.by === 'reverse' ? `Reverse the order of ${what}` : `Sort ${what} by ${step.by === 'name' ? 'name' : 'original order'}`;
    case 'pick': {
      const to = step.targetIds.length ? describeObjects(state, step.targetIds) : 'next to the holder';
      const side = { keep: '', faceUp: ' face up', faceDown: ' face down' }[step.orientation];
      const inTurn = step.targetIds.length > 1 ? ' in turn' : '';
      if (!picksInEdit(step)) return `Pick cards from ${what} to ${to}${inTurn}${side}`;
      const n = step.objectIds.reduce((sum, id) => sum + (step.cards?.[id]?.length ?? 0), 0);
      return `Pick ${n} chosen card${n === 1 ? '' : 's'} from ${what} to ${to}${inTurn}${side}`;
    }
    case 'roll':
      return step.mode === 'set' ? `Set ${what} to face ${numberText(state, step, step.value ?? 1)}` : `Roll ${what}`;
    case 'counter': {
      const n = numberText(state, step, step.amount);
      if (step.mode === 'add') return `Change ${what} by ${n}`;
      return step.mode === 'subtract' ? `Lower ${what} by ${n}` : `Set ${what} to ${n}`;
    }
    case 'check':
      return step.mode === 'toggle' ? `Toggle ${what}` : step.mode === 'check' ? `Check ${what}` : `Uncheck ${what}`;
    case 'timer':
      return `${TIMER_STEP_VERBS[step.mode]} ${what}`;
    case 'if':
      if (step.measure === 'top' || step.measure === 'any') return `If ${conditionText(state, step)}`;
      return `If ${conditionText(state, step)} ${COMPARE_SYMBOLS[step.op]} ${numberText(state, step, step.value)}`;
    case 'repeat': {
      const n = numberText(state, step, step.times);
      return `Repeat ${n} time${n === '1' ? '' : 's'}`;
    }
    case 'message': {
      const text = step.text.length > 40 ? `${step.text.slice(0, 40)}…` : step.text;
      return `Show “${text}”${step.show === 'dialog' ? ' in a dialog' : ''}`;
    }
    case 'click':
      return `Click ${what}`;
    case 'clear':
      return `Clear the drawings on ${what}`;
  }
}

/** The left side of an If step's condition, e.g. "(cost of the top card of Deck)". */
function conditionText(state: TableState, step: IfStep): string {
  const what = step.objectIds.length
    ? step.objectIds
        .slice(0, 3)
        .map((id) => nameOf(state, id))
        .join(' + ')
    : 'nothing selected';
  const more = step.objectIds.length > 3 ? ` +${step.objectIds.length - 3} more` : '';
  const has = step.where ? describeFilter(step.where) : '?';
  switch (step.measure ?? 'value') {
    case 'value':
      return `(value of ${what}${more})`;
    case 'top':
      return `the top card of ${what}${more} has ${has}`;
    case 'any':
      return `${what}${more} has a card with ${has}`;
    case 'count':
      return `(number of cards in ${what}${more} with ${has})`;
    case 'attribute':
      return `(${step.attribute?.trim() || '?'} on the top card of ${what}${more})`;
  }
}

const TIMER_STEP_VERBS: Record<TimerStep['mode'], string> = {
  start: 'Start',
  pause: 'Pause',
  toggle: 'Start or pause',
  reset: 'Reset',
  restart: 'Restart',
};
