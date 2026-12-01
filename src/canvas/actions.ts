import { fitBounds, NO_INSETS, zoomBy, zoomToCenter, ZOOM_STEP, type Insets } from '../domain/camera';
import { objectBounds, objectCenter, sceneBounds, snapPosition } from '../domain/geometry';
import { alignCommand, distributeCommand, type AlignMode, type DistributeAxis } from '../domain/align';
import {
  bagCount,
  createObject,
  dieFaceCount,
  dieFaceLabel,
  displayName,
  hasPlayMovable,
  kindLabel,
  maxZ,
  ownerDeckOf,
  onTable,
  resolveCardLook,
  sortByZ,
  tokenCount,
} from '../domain/objects';
import {
  applyPick,
  canPick,
  describeObjects,
  pickableCards,
  planButtonRun,
  STEP_LABELS,
  withPickCards,
  type ButtonMessage,
} from '../domain/buttons';
import { findStep, replaceStep } from '../domain/steps';
import { cardTextColor, standardDeck } from '../domain/cards';
import {
  arrangeTopCardsCommand,
  bagDrawCommand,
  bagOf,
  drawCardCommand,
  drawCardsCommand,
  drawManyFromBagCommand,
  drawPickedCardsCommand,
  flipDeckCardCommand,
  formPileCommand,
  homeDeckOf,
  nextRotation,
  pileableObjects,
  pileHasHome,
  resolveDrop,
  rollDieCommand,
  shuffleBagCommand,
  shuffleDeckCommand,
  shuffleHolderCommand,
  shufflePiecesCommand,
  splitTokensCommand,
  tokensTakenFrom,
} from '../domain/rules';
import { newId, nowIso } from '../domain/ids';
import { copyObjects as clipboardOf, pasteObjects as pastedObjects, pasteOffset } from '../domain/clipboard';
import { readClipboard, writeClipboard } from '../persistence/clipboard';
import { timerToggleCommand } from '../domain/timer';
import type { Command } from '../domain/commands';
import type {
  CardDef,
  DeckObject,
  DrawSide,
  HolderLayout,
  HoverZoom,
  ObjectKind,
  SortBy,
  TabletopObject,
  TokenShape,
  Vec2,
} from '../domain/types';
import { currentTable, MULTI_BAR, useTableStore } from '../state/tableStore';
import { alertDialog, arrangeCardsDialog, pickDialog, pickManyDialog, promptDialog, toast, type PickableItem } from '../state/uiStore';
import { screenToWorld } from '../domain/camera';
import { secureRandomSource, seededSource } from '../domain/random';
import { loadAssetImage } from '../objects/useAssetImage';

/** Gameplay/editing actions shared by the canvas, inspector and keyboard shortcuts. */

function find(id: string): TabletopObject | undefined {
  return currentTable().objects.find((o) => o.id === id);
}

/** A drag places freely (no stacking, holders, slots or grid) with Shift held or the "Place freely" toggle on. */
export function placesFreely(evt?: { shiftKey?: boolean } | null): boolean {
  return !!evt?.shiftKey || useTableStore.getState().ui.freePlace;
}

export function dropObject(id: string, position: Vec2, free = false): void {
  const { dispatch, mode } = useTableStore.getState();
  dispatch(resolveDrop(currentTable(), id, { x: Math.round(position.x), y: Math.round(position.y) }, mode, { free }));
}

export function toggleLock(id: string): void {
  useTableStore.getState().dispatch({ type: 'ToggleLock', id });
}

/** Boards, holders and bags: allow or stop moving them in Play mode. */
export function togglePlayMovable(id: string): void {
  const o = find(id);
  if (o && hasPlayMovable(o)) useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { playMovable: !o.playMovable } });
}

export function setZOrder(id: string, direction: 'front' | 'back'): void {
  useTableStore.getState().dispatch({ type: 'SetZIndex', id, direction });
}

export function setDieValue(id: string, value: number): void {
  const o = find(id);
  if (o?.kind === 'die')
    useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { value: Math.min(dieFaceCount(o), Math.max(1, value)) } });
}

/** Shows every face of a die (images, labels or pips) and turns the clicked one up. */
export async function pickDieFace(id: string): Promise<void> {
  const o = find(id);
  if (o?.kind !== 'die') return;
  const custom = !!o.faces && o.faces.length > 0;
  const items = Array.from({ length: dieFaceCount(o) }, (_, i): PickableItem => {
    const value = i + 1;
    const face = o.faces?.[i];
    return {
      id: String(value),
      name: dieFaceLabel(o, value),
      faceText: custom ? face?.label || String(value) : String(value),
      faceColor: o.color,
      textColor: o.pipColor,
      faceAssetId: face?.assetId,
      shape: 'die',
      ...(!custom && o.sides === 6 ? { pips: value } : {}),
    };
  });
  const picked = await pickDialog({
    title: `Choose the face of ${displayName(o)}`,
    message: 'The face you click is turned up.',
    listLabel: 'Faces',
    items,
    currentId: String(o.value),
  });
  if (picked) setDieValue(id, Number(picked));
}

export function setCounterValue(id: string, value: number): void {
  const o = find(id);
  if (o?.kind === 'counter' && Number.isFinite(value))
    useTableStore.getState().dispatch({ type: 'IncrementCounter', id, delta: value - o.value });
}

const NEXT_DRAW_SIDE: Record<DrawSide, DrawSide> = { keep: 'faceUp', faceUp: 'faceDown', faceDown: 'keep' };

/** Cycles how cards come out of a holder: as they lie → face up → face down. */
export function cycleDrawSide(id: string): void {
  const o = find(id);
  if (o?.kind === 'deck') useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { drawSide: NEXT_DRAW_SIDE[o.drawSide] } });
}

/** Cycles how cards lie when put into a holder: as they were → face up → face down. */
export function cyclePutSide(id: string): void {
  const o = find(id);
  if (o?.kind === 'deck')
    useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { putSide: NEXT_DRAW_SIDE[o.putSide ?? 'keep'] } });
}

export function flipCard(id: string): void {
  if (find(id)?.kind === 'card') useTableStore.getState().dispatch({ type: 'FlipCard', id });
}

/** Checks or unchecks a checkbox (`checked` missing: toggles it). */
export function toggleCheckbox(id: string, checked?: boolean): void {
  const o = find(id);
  if (o?.kind === 'checkbox') useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { checked: checked ?? !o.checked } });
}

/** Starts, pauses or (when a countdown ran out) restarts a timer. */
export function toggleTimer(id: string): void {
  const o = find(id);
  if (o?.kind === 'timer') useTableStore.getState().dispatch(timerToggleCommand(o, Date.now()));
}

export function resetTimer(id: string): void {
  if (find(id)?.kind === 'timer') useTableStore.getState().dispatch({ type: 'ResetTimer', id });
}

export function rotateBy(id: string, degrees: number): void {
  const o = find(id);
  if (!o) return;
  useTableStore.getState().dispatch({
    type: 'TransformObject',
    id,
    position: o.position,
    width: o.width,
    height: o.height,
    rotation: o.rotation + degrees,
  });
}

/** Turns `o` to its next allowed angle (clockwise, or anticlockwise with `dir` -1); see `nextRotation`. */
export function rotateStep(id: string, dir: 1 | -1 = 1): void {
  const o = find(id);
  const next = o ? nextRotation(currentTable(), o, dir) : null;
  if (o && next !== null) rotateBy(id, next - o.rotation);
}

export function rollDie(id: string): void {
  const o = find(id);
  if (o?.kind === 'die') useTableStore.getState().dispatch(rollDieCommand(o));
}

/**
 * Runs a button's steps as one undo step. A Pick step asks the player to choose cards first: the plan stops
 * there, the dialog shows the holder as it is at that point, and the run is planned again with the choice
 * (same random seed and time, so earlier shuffles and rolls stay the same). Cancel stops the whole run.
 */
export async function runButton(id: string): Promise<void> {
  const seed = secureRandomSource();
  const now = Date.now();
  const picks: Record<string, string[]> = {};
  for (;;) {
    const o = find(id);
    if (o?.kind !== 'button') return;
    const run = planButtonRun(currentTable(), o, seededSource(seed), now, picks);
    if (run.done) {
      useTableStore.getState().dispatch(run.command);
      await showMessages(o.label.trim() || 'Button', run.messages);
      return;
    }
    const { deck, key, step } = run.pick;
    const many = step.targetIds.length > 1;
    const chosen = await pickManyDialog({
      title: `${o.label.trim() || 'Button'}: pick card(s) from ${displayName(deck)}`,
      message: `Top card first. Click the cards you want; they go ${step.targetIds.length ? `to ${describeObjects(currentTable(), step.targetIds)}${many ? ' in turn' : ''}` : 'next to the holder'}.`,
      listLabel: 'Cards',
      items: cardPickItems(deck),
      confirmLabel: 'Take',
    });
    if (!chosen) return;
    picks[key] = chosen;
  }
}

/** A button's messages after it ran: toasts at once, then the dialogs one after the other. */
async function showMessages(title: string, messages: readonly ButtonMessage[]): Promise<void> {
  for (const m of messages) if (m.show === 'toast') toast(m.text, 'info', 6000);
  for (const m of messages) if (m.show === 'dialog') await alertDialog({ title, message: m.text });
}

/**
 * Sets up the cards a Pick step takes from one of its holders / piles (Edit mode): shows the holder's cards
 * with the current choice selected; confirming with nothing selected clears it.
 */
export async function chooseStepCards(buttonId: string, stepId: string, holderId: string): Promise<void> {
  const button = find(buttonId);
  const step = button?.kind === 'button' ? findStep(button.steps, stepId) : undefined;
  const deck = find(holderId);
  if (step?.type !== 'pick' || deck?.kind !== 'deck') return;
  const cards = pickableCards(deck);
  if (cards.length === 0) return;
  const chosen = await pickManyDialog({
    title: `Cards to take from ${displayName(deck)}`,
    message: 'Click the cards this step takes when the button runs (cards that have left the holder are fetched from wherever they are).',
    listLabel: 'Cards',
    items: cardPickItems(deck, cards),
    selectedIds: step.cards?.[holderId] ?? [],
    allowEmpty: true,
    confirmLabel: 'Use',
  });
  if (!chosen) return;
  // Look the button up again: it may have changed while the dialog was open.
  const now = find(buttonId);
  const current = now?.kind === 'button' ? findStep(now.steps, stepId) : undefined;
  if (now?.kind !== 'button' || current?.type !== 'pick' || !current.objectIds.includes(holderId)) return;
  const next = withPickCards(current, holderId, chosen);
  useTableStore.getState().dispatch({
    type: 'UpdateObject',
    id: now.id,
    patch: { steps: replaceStep(now.steps, next) },
  });
}

/**
 * Pick mode: adds/removes table objects in the step being edited (its object list or a move step's destinations).
 * A single click on an object the step can't use explains why.
 */
export function pickOnTable(ids: string[], how: 'toggle' | 'add'): void {
  const { picking, dispatch, setPicking } = useTableStore.getState();
  if (!picking) return;
  const button = find(picking.buttonId);
  const step = button?.kind === 'button' ? findStep(button.steps, picking.stepId) : undefined;
  if (!button || button.kind !== 'button' || !step) return setPicking(null);
  const objects = currentTable().objects;
  const usable = ids.filter((id) => {
    const o = objects.find((x) => x.id === id);
    return !!o && canPick(step, picking.field, o, button.id);
  });
  if (usable.length === 0) {
    const o = ids.length === 1 ? objects.find((x) => x.id === ids[0]) : undefined;
    if (o && o.id !== button.id) {
      toast(
        picking.field === 'value'
          ? `A ${kindLabel(o).toLowerCase()} has no number to use. Pick dice, counters, holders, piles, bags, token stacks or checkboxes.`
          : `A ${kindLabel(o).toLowerCase()} can't be used in a “${STEP_LABELS[step.type]}” step.`,
      );
    }
    return;
  }
  const next = applyPick(step, picking.field, usable, how);
  if (next !== step) {
    dispatch(
      { type: 'UpdateObject', id: button.id, patch: { steps: replaceStep(button.steps, next) } },
      { coalesceKey: `pick:${step.id}:${picking.field}` },
    );
  }
}

/** Selects an object (e.g. from an automation step's list) and pans to it when it is off screen. */
export function focusObject(id: string): void {
  const o = find(id);
  const s = useTableStore.getState();
  if (!o) return;
  s.select(id);
  s.setSelectionBar(null);
  s.flashObject(id);
  const b = objectBounds(o);
  const { camera, viewport } = s;
  // The right-hand drawer covers part of the table.
  const visibleWidth = Math.max(200, viewport.width - 330);
  const left = b.x * camera.scale + camera.x;
  const top = b.y * camera.scale + camera.y;
  const inView = left >= 0 && top >= 0 && left + b.width * camera.scale <= visibleWidth && top + b.height * camera.scale <= viewport.height;
  if (inView) return;
  const c = objectCenter(o);
  s.setCamera({ ...camera, x: visibleWidth / 2 - c.x * camera.scale, y: viewport.height / 2 - c.y * camera.scale });
}

export function drawFromDeck(id: string, position?: Vec2): string | null {
  const o = find(id);
  if (o?.kind !== 'deck') return null;
  const cmd = drawCardCommand(o, position);
  if (!cmd || cmd.type !== 'DrawCard') return null;
  useTableStore.getState().dispatch(cmd);
  return cmd.cardId;
}

export function shuffleDeck(id: string): void {
  const o = find(id);
  if (o?.kind !== 'deck') return;
  const s = useTableStore.getState();
  // Holders shuffle their pieces too; with nothing to shuffle the (no-op) card shuffle still runs.
  s.dispatch(shuffleHolderCommand(currentTable().objects, o) ?? shuffleDeckCommand(o));
}

/** Shuffles the stack of pieces (in a holder or a loose pile) that piece `id` lies in. */
export function shufflePieceStack(id: string): void {
  const cmd = shufflePiecesCommand(currentTable().objects, id);
  if (cmd) useTableStore.getState().dispatch(cmd);
}

export function drawCardsFromDeck(id: string, count: number, from: 'top' | 'bottom'): void {
  const o = find(id);
  if (o?.kind !== 'deck') return;
  const cmd = drawCardsCommand(o, count, from);
  if (cmd) useTableStore.getState().dispatch(cmd);
}

/** Asks how many cards to draw, then draws them from the top or bottom of the deck. */
export async function promptDrawCards(id: string, from: 'top' | 'bottom'): Promise<void> {
  const o = find(id);
  if (o?.kind !== 'deck' || o.cards.length === 0) return;
  const v = await promptDialog({
    title: `Draw cards from the ${from}`,
    label: `Number of cards (1-${o.cards.length})`,
    defaultValue: '1',
  });
  const n = v === null ? NaN : Number(v.trim());
  if (Number.isInteger(n) && n > 0) drawCardsFromDeck(id, n, from);
}

export function flipDeck(id: string): void {
  if (find(id)?.kind === 'deck') useTableStore.getState().dispatch({ type: 'FlipDeck', id });
}

/** A holder's / pile's cards (or the given ones of it) as picker items (fronts and backs). */
export function cardPickItems(deck: DeckObject, cards: readonly CardDef[] = deck.cards): PickableItem[] {
  const objects = currentTable().objects;
  return cards.map((c) => {
    const look = resolveCardLook(c, deck, ownerDeckOf(objects, c.id));
    return {
      id: c.id,
      name: c.name,
      faceText: c.faceText,
      faceColor: c.faceColor,
      faceAssetId: c.faceAssetId,
      textColor: cardTextColor(c.faceText),
      backColor: look.backColor,
      backAssetId: look.backAssetId,
    };
  });
}

/** Shows every card of a holder/pile (top card first) and draws the chosen ones next to it (several as one pile). */
export async function pickCardsFromDeck(id: string): Promise<void> {
  const o = find(id);
  if (o?.kind !== 'deck' || o.cards.length === 0) return;
  const cardIds = await pickManyDialog({
    title: `Pick card(s) from ${displayName(o)}`,
    message: 'Top card first. Click the cards you want; they are placed next to the holder (several as one pile).',
    listLabel: 'Cards',
    items: cardPickItems(o),
    confirmLabel: 'Take',
  });
  // Look the holder up again: it may have changed while the dialog was open.
  const now = cardIds ? find(id) : undefined;
  const cmd = now?.kind === 'deck' && cardIds ? drawPickedCardsCommand(now, cardIds) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

export function sortDeck(id: string, by: SortBy): void {
  if (find(id)?.kind === 'deck') useTableStore.getState().dispatch({ type: 'SortDeck', id, by });
}

/**
 * Asks how many cards to look at, shows the top ones face up and applies what the player chose (back on top in any
 * order, to the bottom, or taken out next to the holder) as one undo step.
 */
export async function lookAtTopCards(id: string): Promise<void> {
  const o = find(id);
  if (o?.kind !== 'deck' || o.cards.length === 0) return;
  let n = 1;
  if (o.cards.length > 1) {
    const v = await promptDialog({
      title: `Look at the top cards of ${displayName(o)}`,
      label: `Number of cards (1-${o.cards.length})`,
      defaultValue: String(Math.min(3, o.cards.length)),
    });
    n = v === null ? NaN : Number(v.trim());
    if (!Number.isInteger(n) || n < 1) return;
  }
  const looked = o.cards.slice(0, n);
  const arrangement = await arrangeCardsDialog({
    title: `Top ${looked.length === 1 ? 'card' : `${looked.length} cards`} of ${displayName(o)}`,
    message: 'Drag the cards (or use the buttons) to put them back on top in any order, under the other cards, or take them out.',
    items: cardPickItems(o, looked),
  });
  // Look the holder up again: it may have changed while the dialog was open (then nothing happens).
  const now = arrangement ? find(id) : undefined;
  const cmd = now?.kind === 'deck' && arrangement ? arrangeTopCardsCommand(now, arrangement) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

/** Takes `count` tokens off a token stack and puts them next to it. */
export function takeTokens(id: string, count = 1): void {
  const o = find(id);
  const cmd = o?.kind === 'token' ? splitTokensCommand(o, count) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

/** Asks how many tokens to take off a stack, then puts them next to it as a new stack. */
export async function promptTakeTokens(id: string): Promise<void> {
  const o = find(id);
  if (o?.kind !== 'token' || tokenCount(o) < 2) return;
  const v = await promptDialog({
    title: 'Take tokens',
    label: `Number of tokens (1-${tokenCount(o) - 1})`,
    defaultValue: '1',
  });
  const n = v === null ? NaN : Number(v.trim());
  if (Number.isInteger(n) && n > 0) takeTokens(id, n);
}

/** Turns over the top card of a holder/pile, or the card at `index` in a spread, without taking it out. */
export function flipDeckCard(id: string, index = 0): void {
  const o = find(id);
  const cmd = o?.kind === 'deck' ? flipDeckCardCommand(o, index) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

export function setHolderLayout(id: string, layout: HolderLayout): void {
  if (find(id)?.kind === 'deck') useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { layout } });
}

export function resetDeck(id: string): void {
  useTableStore.getState().dispatch({ type: 'ResetDeck', deckId: id });
}

export function returnCardToDeck(cardId: string): void {
  const card = find(cardId);
  if (card?.kind !== 'card') return;
  const home = homeDeckOf(currentTable(), card);
  if (home) useTableStore.getState().dispatch({ type: 'AddCardToDeck', cardId, deckId: home.id });
}

/** Sends every card of a pile back to the holder that owns it. */
export function returnPileToHolders(id: string): void {
  if (find(id)?.kind === 'deck') useTableStore.getState().dispatch({ type: 'ReturnPile', id });
}

/**
 * Puts a token back on the stack it was taken off. A stack that tokens were taken off gathers all of them
 * back (the same as the Recall step in automations).
 */
export function recallTokens(id: string): void {
  const table = currentTable();
  const o = find(id);
  if (o?.kind !== 'token') return;
  const taken = tokensTakenFrom(table, o);
  const commands: Command[] = (taken.length ? taken : [o]).map((t) => ({ type: 'RecallToken', id: t.id }));
  useTableStore.getState().dispatch(commands.length === 1 ? commands[0] : { type: 'Batch', commands });
}

/** Puts an object that came from a bag back into it. */
export function returnToBag(id: string): void {
  const o = find(id);
  const bag = o ? bagOf(currentTable(), o) : undefined;
  if (o && bag) useTableStore.getState().dispatch({ type: 'BagPut', bagId: bag.id, objectId: o.id });
}

/** Puts everything that came from a bag back into it. */
export function recallToBag(id: string): void {
  if (find(id)?.kind === 'bag') useTableStore.getState().dispatch({ type: 'RecallToBag', bagId: id });
}

export function shuffleBag(id: string): void {
  const o = find(id);
  if (o?.kind === 'bag') useTableStore.getState().dispatch(shuffleBagCommand(o));
}

/** Draws `count` random pieces out of a bag and puts them next to it. */
export function drawFromBag(id: string, count = 1): void {
  const o = find(id);
  const cmd = o?.kind === 'bag' ? drawManyFromBagCommand(currentTable(), o, count) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

/** Asks how many pieces to draw from a bag. */
export async function promptDrawFromBag(id: string): Promise<void> {
  const o = find(id);
  if (o?.kind !== 'bag' || o.items.length === 0) return;
  const total = bagCount(o);
  const v = await promptDialog({ title: 'Draw from the bag', label: `Number of pieces (1-${total})`, defaultValue: '1' });
  const n = v === null ? NaN : Number(v.trim());
  if (Number.isInteger(n) && n > 0) drawFromBag(id, Math.min(n, total));
}

/** Takes one specific entry out of a bag (Edit-mode inspector list); a token stack gives up one token. */
export function takeFromBag(id: string, itemId: string): void {
  const o = find(id);
  const index = o?.kind === 'bag' ? o.items.findIndex((i) => i.id === itemId) : -1;
  const cmd = o?.kind === 'bag' && index >= 0 ? bagDrawCommand(o, index) : null;
  if (cmd) useTableStore.getState().dispatch(cmd);
}

export function incrementCounter(id: string, direction: 1 | -1): void {
  const o = find(id);
  if (o?.kind === 'counter') useTableStore.getState().dispatch({ type: 'IncrementCounter', id, delta: o.step * direction });
}

export function deleteObject(id: string): void {
  useTableStore.getState().dispatch({ type: 'DeleteObject', id });
}

/** Deletes every given object as one undo step. */
export function deleteObjects(ids: string[]): void {
  const { dispatch, select } = useTableStore.getState();
  if (ids.length === 0) return;
  if (dispatch({ type: 'Batch', commands: ids.map((id) => ({ type: 'DeleteObject', id }) as Command) })) select(null);
}

/** Locks every object, or unlocks them all when they are all locked already. */
export function toggleLockMany(ids: string[]): void {
  const objs = currentTable().objects.filter((o) => ids.includes(o.id));
  const locked = !objs.every((o) => o.locked);
  useTableStore.getState().dispatch({
    type: 'Batch',
    commands: objs.filter((o) => o.locked !== locked).map((o) => ({ type: 'ToggleLock', id: o.id }) as Command),
  });
}

export function nudgeObjects(ids: string[], dx: number, dy: number): void {
  const objs = currentTable().objects.filter((o) => ids.includes(o.id) && !o.locked);
  if (objs.length === 0) return;
  useTableStore.getState().dispatch(
    {
      type: 'Batch',
      commands: objs.map((o) => ({ type: 'MoveObject', id: o.id, position: { x: o.position.x + dx, y: o.position.y + dy } }) as Command),
    },
    { coalesceKey: `nudge:${objs.map((o) => o.id).join()}` },
  );
}

/** Lines up the edges or centres of objects (Edit mode multi-selection), as one undo step; locked ones stay put. */
export function alignObjects(ids: string[], mode: AlignMode): void {
  useTableStore.getState().dispatch(alignCommand(currentTable().objects, ids, mode));
}

/** Spaces three or more objects evenly along one axis, as one undo step. */
export function distributeObjects(ids: string[], axis: DistributeAxis): void {
  useTableStore.getState().dispatch(distributeCommand(currentTable().objects, ids, axis));
}

/** Gathers the selected loose cards and piles into one pile where `anchorId` lies, and selects it. */
export function formPile(ids: string[], anchorId?: string | null): void {
  const s = useTableStore.getState();
  const cmd = formPileCommand(currentTable(), ids, anchorId);
  if (cmd?.type === 'FormPile' && s.dispatch(cmd)) s.setSelection([cmd.pileId]);
}

function dispatchAll(commands: Command[]): void {
  if (commands.length) useTableStore.getState().dispatch(commands.length === 1 ? commands[0] : { type: 'Batch', commands });
}

/** Turns over every selected card and pile, as one undo step. */
export function flipObjects(ids: string[]): void {
  dispatchAll(
    pileableObjects(currentTable(), ids).map((o): Command =>
      o.kind === 'card' ? { type: 'FlipCard', id: o.id } : { type: 'FlipDeck', id: o.id },
    ),
  );
}

/** Sends every selected card (and the cards of every selected pile) back to its holder, as one undo step. */
export function returnCardsToHolders(ids: string[]): void {
  const table = currentTable();
  dispatchAll(
    pileableObjects(table, ids).flatMap((o): Command[] => {
      if (o.kind === 'deck') return pileHasHome(table, o) ? [{ type: 'ReturnPile', id: o.id }] : [];
      const home = homeDeckOf(table, o);
      return home ? [{ type: 'AddCardToDeck', cardId: o.id, deckId: home.id }] : [];
    }),
  );
}

/** Rolls every selected die, as one undo step. */
export function rollDice(ids: string[]): void {
  dispatchAll(currentTable().objects.flatMap((o) => (o.kind === 'die' && ids.includes(o.id) ? [rollDieCommand(o)] : [])));
}

export function selectAll(): void {
  const { mode, setSelection, setSelectionBar } = useTableStore.getState();
  if (mode !== 'edit') return;
  const ids = sortByZ(currentTable().objects.filter(onTable)).map((o) => o.id);
  setSelection(ids);
  setSelectionBar(ids.length > 1 ? MULTI_BAR : (ids[0] ?? null));
}

export function setHoverZoom(id: string, hoverZoom: HoverZoom | undefined): void {
  useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { hoverZoom } });
}

/** Whether the hover preview turns with the object (`undefined` = no own setting). */
export function setHoverRotate(id: string, hoverRotate: boolean | undefined): void {
  useTableStore.getState().dispatch({ type: 'UpdateObject', id, patch: { hoverRotate } });
}

export function duplicateObject(id: string): void {
  duplicateObjects([id]);
}

/** Duplicates objects (keeping their stacking order) as one undo step, then selects the copies. */
export function duplicateObjects(ids: string[]): void {
  const objects = currentTable().objects;
  const originals = sortByZ(objects.filter((o) => ids.includes(o.id)));
  if (originals.length === 0) return;
  let z = maxZ(objects);
  // Copies of a loose pile make a pile of their own.
  const stackIds = new Map<string, string>();
  const copies = originals.map((o) => {
    const copy = {
      ...structuredClone(o),
      id: newId(),
      position: { x: o.position.x + 24, y: o.position.y + 24 },
      zIndex: ++z,
      bagId: undefined,
      holderId: undefined,
      stackId: undefined as string | undefined,
    };
    if (o.stackId) {
      if (!stackIds.has(o.stackId)) stackIds.set(o.stackId, newId());
      copy.stackId = stackIds.get(o.stackId);
    }
    if (copy.kind === 'token') copy.sourceId = undefined;
    if (copy.kind === 'deck') {
      copy.cards = copy.cards.map((c) => ({ ...c, id: newId() }));
      copy.initialCards = copy.cards.map(({ rotation: _rotation, ...c }) => ({ ...c }));
    }
    if (copy.kind === 'bag') {
      // Entries keep their identity only in the original bag: the copy gets its own.
      copy.items = copy.items.map((i) => ({ ...i, id: newId(), bagId: copy.id }));
    }
    return copy;
  });
  const { dispatch, setSelection, setSelectionBar } = useTableStore.getState();
  if (dispatch({ type: 'Batch', commands: copies.map((object) => ({ type: 'AddObject', object }) as Command) })) {
    setSelection(copies.map((c) => c.id));
    setSelectionBar(copies.length > 1 ? MULTI_BAR : copies[0].id);
  }
}

/** The last paste: pasting the same copy again in the same view moves each new copy a step down and right. */
let lastPaste: { copiedAt: string; center: Vec2; count: number } | null = null;
const PASTE_STEP = 24;

/** Copies objects (Edit mode) so they can be pasted into this game or another one, also in another tab. */
export async function copyObjects(ids: string[]): Promise<void> {
  const data = clipboardOf(currentTable().objects, ids, nowIso());
  if (!data) return;
  lastPaste = null;
  try {
    await writeClipboard(data);
  } catch {
    // Browser storage refused it: it can still be pasted in this tab.
  }
  const what = data.objects.length === 1 ? `“${displayName(data.objects[0])}”` : `${data.objects.length} objects`;
  toast(`Copied ${what}. Paste with Ctrl+V, in this game or another one.`, 'success');
}

/** Pastes the last copied objects (from any game) in the middle of the view, selected, as one undo step. */
export async function pasteObjects(): Promise<void> {
  const data = await readClipboard();
  const s = useTableStore.getState();
  if (s.mode !== 'edit') return;
  if (!data) {
    toast('Nothing to paste: select objects and copy them first (Ctrl+C).');
    return;
  }
  const view = viewportCenterWorld();
  const again = lastPaste?.copiedAt === data.copiedAt && Math.hypot(lastPaste.center.x - view.x, lastPaste.center.y - view.y) < 1;
  const count = again && lastPaste ? lastPaste.count + 1 : 0;
  lastPaste = { copiedAt: data.copiedAt, center: view, count };
  let offset = pasteOffset(data, { x: view.x + count * PASTE_STEP, y: view.y + count * PASTE_STEP });
  if (s.ui.snapToGrid) {
    // The group moves as one, so that its first object lines up with the grid.
    const first = data.objects[0];
    const moved = { x: first.position.x + offset.x, y: first.position.y + offset.y };
    const snapped = snapPosition(first, moved, s.ui.gridSize);
    offset = { x: offset.x + snapped.x - moved.x, y: offset.y + snapped.y - moved.y };
  }
  const copies = pastedObjects(data, currentTable(), offset);
  if (s.dispatch({ type: 'Batch', commands: copies.map((object) => ({ type: 'AddObject', object }) as Command) })) {
    s.setSelection(copies.map((c) => c.id));
    s.setSelectionBar(copies.length > 1 ? MULTI_BAR : copies[0].id);
  }
}

/** World point at the centre of the visible viewport. */
export function viewportCenterWorld(): Vec2 {
  const { camera, viewport } = useTableStore.getState();
  return screenToWorld(camera, { x: viewport.width / 2, y: viewport.height / 2 });
}

/**
 * Adds an object at the centre of the view, or centred on `center` (world point, e.g. where a palette tile was
 * dropped). `withCards` fills a holder with a standard 52-card deck.
 */
export async function addObject(
  kind: ObjectKind,
  opts: { assetId?: string; withCards?: boolean; center?: Vec2; tokenShape?: TokenShape } = {},
): Promise<string> {
  const { dispatch, select } = useTableStore.getState();
  const center = opts.center ?? viewportCenterWorld();
  const obj = createObject(kind, { center, zIndex: maxZ(currentTable().objects) + 1 });
  if (obj.kind === 'deck' && opts.withCards) {
    obj.cards = standardDeck();
    obj.initialCards = [...obj.cards];
    obj.name = 'Deck';
  }
  if (obj.kind === 'token' && opts.tokenShape) {
    obj.shape = opts.tokenShape;
    obj.name = opts.tokenShape[0].toUpperCase() + opts.tokenShape.slice(1);
  }
  if (opts.assetId && (obj.kind === 'board' || obj.kind === 'image' || obj.kind === 'token')) {
    obj.assetId = opts.assetId;
    try {
      const img = await loadAssetImage(opts.assetId);
      // An image token is the picture itself, at its own size.
      const maxW = obj.kind === 'token' ? Infinity : 2000;
      const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
      obj.width = Math.max(1, Math.round(img.naturalWidth * scale));
      obj.height = Math.max(1, Math.round(img.naturalHeight * scale));
      obj.position = { x: Math.round(center.x - obj.width / 2), y: Math.round(center.y - obj.height / 2) };
      if (obj.kind === 'token') obj.shape = 'image';
    } catch {
      // keep default size
    }
  }
  if (kind === 'board') {
    // Boards go underneath everything else.
    obj.zIndex = Math.min(0, ...currentTable().objects.map((o) => o.zIndex)) - 1;
  }
  // Objects without a default name (bags) stay unnamed.
  if (kind === 'board' || obj.name) obj.name = uniqueName(kind === 'board' ? 'Board' : obj.name);
  const { mode, ui } = useTableStore.getState();
  if (mode === 'edit' && ui.snapToGrid) obj.position = snapPosition(obj, obj.position, ui.gridSize);
  dispatch({ type: 'AddObject', object: obj });
  select(obj.id);
  return obj.id;
}

function uniqueName(base: string): string {
  const names = new Set(currentTable().objects.map((o) => o.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

export function zoomIn(): void {
  const { camera, viewport, setCamera } = useTableStore.getState();
  setCamera(zoomBy(camera, { x: viewport.width / 2, y: viewport.height / 2 }, ZOOM_STEP));
}

export function zoomOut(): void {
  const { camera, viewport, setCamera } = useTableStore.getState();
  setCamera(zoomBy(camera, { x: viewport.width / 2, y: viewport.height / 2 }, 1 / ZOOM_STEP));
}

export function zoomReset(): void {
  const { camera, viewport, setCamera } = useTableStore.getState();
  setCamera(zoomToCenter(camera, viewport, 1));
}

/** Screen space covered by the floating top bar and tool column (measured), so fitting keeps the scene clear of them. */
function hudInsets(): Insets {
  const host = document.querySelector('.canvas-container')?.getBoundingClientRect();
  if (!host) return NO_INSETS;
  const top = document.querySelector('.hud-top')?.getBoundingClientRect();
  const tools = document.querySelector('.hud-tools')?.getBoundingClientRect();
  return {
    top: top ? Math.max(0, top.bottom - host.top) : 0,
    left: tools ? Math.max(0, tools.right - host.left) : 0,
    right: 0,
    bottom: 0,
  };
}

export function fitToScene(): void {
  const { viewport, setCamera, history } = useTableStore.getState();
  const bounds = sceneBounds(history.present.objects, history.present.annotations);
  // Less padding on phones, where every pixel counts.
  const padding = Math.min(48, Math.round(Math.min(viewport.width, viewport.height) * 0.06));
  setCamera(fitBounds(bounds, viewport, padding, hudInsets()));
}
