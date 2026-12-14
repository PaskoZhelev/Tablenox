import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { CheckboxField, ColorField, NumberField, SelectField, TextField } from '../components/fields';
import { chooseStepCards, focusObject, runButton } from '../canvas/actions';
import type { ObjectPatch } from '../domain/commands';
import {
  buttonMaxFontSize,
  CARD_CHECKS,
  hasValue,
  createStep,
  describeStep,
  MAX_STEPS,
  pickableCards,
  picksInEdit,
  presetPickCards,
  STEP_LABELS,
  STEP_TYPES,
  withPickHolders,
  type PickField,
  type ValueStep,
} from '../domain/buttons';
import { displayName, kindLabel } from '../domain/objects';
import { COMPARE_OPS } from '../domain/cardFilter';
import { branchWord, childLists, countSteps, findStep, isBlock, MAX_DEPTH, stepPath, withChildLists } from '../domain/steps';
import {
  MAX_REPEAT,
  type ButtonObject,
  type ButtonStep,
  type CardFilter,
  type CompareOp,
  type ConditionMeasure,
  type MoveStep,
  type ObjectId,
  type PickStep,
  type StepType,
  type TableState,
  type TabletopObject,
} from '../domain/types';
import { useTableStore } from '../state/tableStore';

type Update = (patch: ObjectPatch, coalesceKey?: string) => void;

const STEP_ICONS: Record<StepType, IconName> = {
  move: 'move',
  pick: 'card',
  recall: 'recall',
  rotate: 'rotate',
  flip: 'flip',
  shuffle: 'shuffle',
  sort: 'sort',
  roll: 'dice',
  counter: 'counter',
  check: 'checkbox',
  timer: 'timer',
  clear: 'eraser',
  message: 'alert',
  click: 'button',
  if: 'sliders',
  repeat: 'redo',
};

const STEP_HINTS: Record<StepType, string> = {
  move: 'Moves objects onto a destination. A holder, pile or bag gives up its cards or pieces (the container itself stays); pieces lying on a listed holder move too. A bag destination takes cards, piles, tokens, dice and the like in. A bag gives up its top or bottom pieces: add a Shuffle step first to draw at random.',
  pick: 'Takes chosen cards from holders or piles and puts them onto the destination (dealt in turn with several), or next to the holder without one. Choose the cards now (e.g. for a scenario set-up button), or let the player choose them in a dialog when the button runs (Cancel stops the whole button). Cards chosen now that have left the holder are fetched from wherever they are (another holder, a pile, a bag or the table).',
  recall:
    'Sends things back where they came from: cards to their holder, tokens to the stack they were taken from, pieces to their bag. A holder with its own card list gathers all its cards back (like "Gather & reset"); a token stack gathers its tokens; a bag takes back everything that came out of it.',
  rotate: 'Rotates objects about their centre.',
  flip: 'Flips cards. A holder or pile turns its cards over as a whole; loose cards lying on a listed holder flip too. Random turns each card (or holder) over or not at random.',
  shuffle: 'Shuffles the cards in holders and piles, and the pieces in bags.',
  sort: 'Orders the cards in holders and piles: in the original deck order, by card name, or turns their current order around.',
  roll: 'Rolls dice, or turns them to a chosen face (a holder stands for the dice lying on it).',
  counter: 'Changes counters, within their minimum and maximum (a holder stands for the counters lying on it).',
  check: 'Checks, unchecks or toggles checkboxes. A board or holder stands for every checkbox lying on it (e.g. to clear a sheet).',
  timer:
    'Starts, pauses, resets or restarts timers (e.g. start a turn timer when the turn begins). Start also begins a new countdown when one ran out.',
  clear:
    'Removes every pen stroke, stamp and text note drawn on the picked boards and images (e.g. to wipe a score sheet for a new game). Marks drawn on the table itself stay.',
  message:
    'Shows a text after the button ran, e.g. what an automated opponent did. {value} in the text becomes the value of the objects picked below, as it is when this step is reached.',
  click:
    "Runs other automation buttons' steps right here, as if they were clicked, as part of this click (one undo step). Use it to share steps between buttons. A button that is already running is skipped, so buttons can't click each other in a loop.",
  if: 'Checks the table when it is reached: the steps under Then run when the check is true, the ones under Else when it is not. The steps after the If run in both cases.',
  repeat:
    'Runs the steps under it several times, e.g. deal one card to each player 3 times, or as many times as a die shows. Each round sees what the round before did.',
};

const objectLabel = (o: TabletopObject) => (o.name.trim() ? `${o.name} (${kindLabel(o)})` : kindLabel(o));

/** Toggles pick mode for one step field: clicks on the table then choose objects for it. */
function PickToggle({ buttonId, stepId, field }: { buttonId: ObjectId; stepId: string; field: PickField }) {
  const active = useTableStore((s) => s.picking?.buttonId === buttonId && s.picking.stepId === stepId && s.picking.field === field);
  const label = field === 'target' ? 'Pick destinations on table' : field === 'value' ? 'Pick values on table' : 'Pick on table';
  return (
    <button
      type="button"
      className={`btn btn-small ${active ? 'is-active' : ''}`}
      aria-pressed={active}
      title={
        field === 'target'
          ? 'Click destinations on the table; click again to remove one'
          : field === 'value'
            ? 'Click dice, counters, holders, bags, token stacks or checkboxes on the table; click again to remove one'
            : 'Click objects on the table; Shift+drag to box-select several'
      }
      onClick={() => useTableStore.getState().setPicking(active ? null : { buttonId, stepId, field })}
    >
      <Icon name="select" size={14} /> {active ? 'Done picking' : label}
    </button>
  );
}

function Chip({ id, objects, onRemove }: { id: ObjectId; objects: TabletopObject[]; onRemove: () => void }) {
  const o = objects.find((x) => x.id === id);
  const name = o ? displayName(o) : 'missing object';
  return (
    <li className={`pick-chip ${o ? '' : 'is-missing'}`}>
      {o ? (
        <button
          type="button"
          className="pick-chip-name"
          title={`${objectLabel(o)}: click to select it and show it on the table`}
          onClick={() => focusObject(o.id)}
        >
          {name}
        </button>
      ) : (
        <span className="pick-chip-name">{name}</span>
      )}
      <button type="button" className="pick-remove" aria-label={`Remove ${name}`} onClick={onRemove}>
        <Icon name="close" size={12} />
      </button>
    </li>
  );
}

/** Chosen objects as removable chips and a "pick on table" toggle. */
function ObjectPicker({
  label,
  ids,
  allObjects,
  pick,
  onChange,
  source,
  field = 'objects',
}: {
  label: string;
  ids: ObjectId[];
  allObjects: TabletopObject[];
  pick: { buttonId: ObjectId; stepId: string };
  onChange: (ids: ObjectId[]) => void;
  /** A move step's "what to move" list, styled apart from its destination. */
  source?: boolean;
  field?: PickField;
}) {
  return (
    <div className={`field ${source ? 'pick-source' : ''}`}>
      <span className={source ? 'pick-heading' : undefined}>
        {source && <Icon name="select" size={14} />} {label}
      </span>
      {ids.length > 0 && (
        <ul className="pick-list" aria-label={label}>
          {ids.map((id) => (
            <Chip key={id} id={id} objects={allObjects} onRemove={() => onChange(ids.filter((x) => x !== id))} />
          ))}
        </ul>
      )}
      <div className="pick-row">
        <PickToggle {...pick} field={field} />
      </div>
    </div>
  );
}

/** A value step without `valueFrom` (back to the typed number). */
function withoutValueFrom<T extends ValueStep>(step: T): T {
  const { valueFrom: _from, ...rest } = step;
  return rest as T;
}

/**
 * Where a step's number comes from: typed in (`children`, the number field) or the sum of the values of objects
 * picked on the table, read when the step runs (so a die rolled by an earlier step counts with its new face).
 */
function ValueSource({
  step,
  objects,
  pick,
  onChange,
  children,
  label = 'Number to use',
}: {
  step: ValueStep;
  objects: TabletopObject[];
  pick: { buttonId: ObjectId; stepId: string };
  onChange: (next: ValueStep) => void;
  children: ReactNode;
  label?: string;
}) {
  const fromTable = step.valueFrom !== undefined;
  return (
    <>
      <SelectField
        label={label}
        value={fromTable ? 'table' : 'typed'}
        options={[
          { value: 'typed', label: 'A fixed number (enter it below)' },
          { value: 'table', label: 'The value of objects on the table (read when the button runs)' },
        ]}
        onChange={(source) => {
          if (source === 'table') return onChange({ ...step, valueFrom: step.valueFrom ?? [] });
          const s = useTableStore.getState();
          if (s.picking?.stepId === step.id && s.picking.field === 'value') s.setPicking(null);
          onChange(withoutValueFrom(step));
        }}
      />
      {fromTable ? (
        <>
          <ObjectPicker
            label="Use the value of"
            field="value"
            ids={step.valueFrom ?? []}
            allObjects={objects}
            pick={pick}
            onChange={(valueFrom) => onChange({ ...step, valueFrom })}
          />
          <p className="hint">
            When the step runs: a die’s face, a counter’s value, the cards in a holder or pile, the pieces in a bag, the tokens in a stack,
            1 for a checked box. Several objects are added up. Earlier steps count, so a die rolled in a step above gives its new face.
          </p>
        </>
      ) : (
        children
      )}
    </>
  );
}

/** A move or pick step's destinations: one or more objects, picked on the table. */
function TargetPicker({
  step,
  allObjects,
  pick,
  onChange,
}: {
  step: MoveStep | PickStep;
  allObjects: TabletopObject[];
  pick: { buttonId: ObjectId; stepId: string };
  onChange: (targetIds: ObjectId[]) => void;
}) {
  const ids = step.targetIds;
  const heading = step.type === 'pick' ? 'Where the picked cards go' : 'Where to move it';
  return (
    <div className="field pick-target">
      <span className="pick-heading">
        <Icon name="move" size={14} /> {heading}
      </span>
      {ids.length > 0 && (
        <ul className="pick-list" aria-label={heading}>
          {ids.map((id) => (
            <Chip key={id} id={id} objects={allObjects} onRemove={() => onChange(ids.filter((x) => x !== id))} />
          ))}
        </ul>
      )}
      <div className="pick-row">
        <PickToggle {...pick} field="target" />
      </div>
      {ids.length > 1 && (
        <p className="hint">
          {step.type === 'pick'
            ? 'The picked cards are dealt to these destinations in turn.'
            : 'Cards are dealt to these destinations in turn (the number below is how many each one gets).'}
        </p>
      )}
      {ids.length === 0 && step.type === 'pick' && <p className="hint">Without a destination the cards are put next to the holder.</p>}
    </div>
  );
}

/** A Pick step's cards set up in Edit mode: per listed holder, the chosen cards and a button to change them. */
function PickCardsSetup({ step, buttonId, allObjects }: { step: PickStep; buttonId: ObjectId; allObjects: TabletopObject[] }) {
  if (step.objectIds.length === 0) return <p className="hint">Pick holders on the table first, then choose their cards here.</p>;
  return (
    <div className="field">
      <span className="pick-heading">
        <Icon name="card" size={14} /> Cards to take
      </span>
      <ul className="pick-cards" aria-label="Cards to take">
        {step.objectIds.map((id) => {
          const deck = allObjects.find((o) => o.id === id);
          if (deck?.kind !== 'deck') return null;
          const name = displayName(deck);
          const all = pickableCards(deck);
          const chosen = presetPickCards(step, deck);
          const shown = chosen.slice(0, 4).map((c) => c.name || 'card');
          const summary =
            chosen.length === 0
              ? 'No cards chosen'
              : `${chosen.length} of ${all.length}: ${shown.join(', ')}${chosen.length > shown.length ? ` +${chosen.length - shown.length} more` : ''}`;
          return (
            <li key={id} className="pick-cards-row">
              <span className="pick-cards-name">{name}</span>
              <span className="pick-cards-summary" data-testid={`pick-cards-${id}`}>
                {summary}
              </span>
              <button
                type="button"
                className="btn btn-small"
                aria-label={`Choose cards from ${name}`}
                disabled={all.length === 0}
                onClick={() => chooseStepCards(buttonId, step.id, id)}
              >
                <Icon name="card" size={14} /> Choose cards…
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function StepFields({
  step,
  buttonId,
  objects,
  onChange,
}: {
  step: ButtonStep;
  buttonId: ObjectId;
  objects: TabletopObject[];
  onChange: (next: ButtonStep) => void;
}) {
  const pick = { buttonId, stepId: step.id };
  const picker = (
    <ObjectPicker
      label={
        step.type === 'move'
          ? 'What to move'
          : step.type === 'pick'
            ? 'Holders to pick from'
            : step.type === 'if'
              ? 'Objects to check'
              : step.type === 'click'
                ? 'Buttons to click'
                : step.type === 'clear'
                  ? 'Boards / images to clear'
                  : 'Objects'
      }
      source={step.type === 'move' || step.type === 'pick'}
      ids={step.objectIds}
      allObjects={objects}
      pick={pick}
      onChange={(objectIds) => onChange(step.type === 'pick' ? withPickHolders(step, objectIds) : { ...step, objectIds })}
    />
  );
  switch (step.type) {
    case 'move':
      return (
        <>
          {picker}
          <TargetPicker step={step} allObjects={objects} pick={pick} onChange={(targetIds) => onChange({ ...step, targetIds })} />
          <ValueSource step={step} objects={objects} pick={pick} onChange={onChange}>
            <NumberField
              label={
                step.targetIds.length > 1
                  ? 'Cards or pieces each destination gets from each holder / pile / bag (empty = deal them all)'
                  : 'Cards or pieces taken from each holder / pile / bag (empty = all)'
              }
              value={step.count ?? null}
              min={1}
              max={5000}
              allowEmpty
              emptyLabel="all"
              onCommit={(count) => onChange({ ...step, count: count === null ? undefined : Math.round(count) })}
            />
          </ValueSource>
          <SelectField
            label="Take from the"
            value={step.deckMode}
            options={[
              { value: 'top', label: 'Top' },
              { value: 'bottom', label: 'Bottom' },
            ]}
            onChange={(deckMode) => onChange({ ...step, deckMode })}
          />
          <SelectField
            label="Face of moved cards"
            value={step.orientation}
            options={[
              { value: 'keep', label: 'As the holder gives them' },
              { value: 'faceUp', label: 'Face up' },
              { value: 'faceDown', label: 'Face down' },
            ]}
            onChange={(orientation) => onChange({ ...step, orientation })}
          />
          <CardFilterFields where={step.where} onChange={(where) => onChange({ ...step, where })} />
        </>
      );
    case 'pick':
      return (
        <>
          {picker}
          <SelectField
            label="Cards are chosen"
            value={step.choose ?? 'run'}
            options={[
              { value: 'edit', label: 'Now, with the step' },
              { value: 'run', label: 'By the player when the button runs' },
            ]}
            onChange={(choose) => onChange({ ...step, choose })}
          />
          {picksInEdit(step) && <PickCardsSetup step={step} buttonId={buttonId} allObjects={objects} />}
          <TargetPicker step={step} allObjects={objects} pick={pick} onChange={(targetIds) => onChange({ ...step, targetIds })} />
          <SelectField
            label="Face of picked cards"
            value={step.orientation}
            options={[
              { value: 'keep', label: 'As the holder gives them' },
              { value: 'faceUp', label: 'Face up' },
              { value: 'faceDown', label: 'Face down' },
            ]}
            onChange={(orientation) => onChange({ ...step, orientation })}
          />
        </>
      );
    case 'rotate':
      return (
        <>
          {picker}
          <SelectField
            label="Rotation"
            value={step.mode}
            options={[
              { value: 'by', label: 'Rotate by (clockwise)' },
              { value: 'to', label: 'Rotate to' },
            ]}
            onChange={(mode) => onChange({ ...step, mode })}
          />
          <NumberField label="Degrees" value={step.degrees} onCommit={(degrees) => onChange({ ...step, degrees: degrees ?? 0 })} />
          <p className="hint">A holder stays as it is: the cards in it and the pieces lying on it are turned.</p>
        </>
      );
    case 'flip':
      return (
        <>
          {picker}
          <SelectField
            label="Flip"
            value={step.mode}
            options={[
              { value: 'toggle', label: 'Toggle' },
              { value: 'faceUp', label: 'Face up' },
              { value: 'faceDown', label: 'Face down' },
              { value: 'random', label: 'Random' },
            ]}
            onChange={(mode) => onChange({ ...step, mode })}
          />
          <ValueSource step={step} objects={objects} pick={pick} onChange={onChange}>
            <NumberField
              label="Cards to flip (empty = all)"
              value={step.count ?? null}
              min={1}
              max={5000}
              allowEmpty
              emptyLabel="all"
              onCommit={(count) => onChange({ ...step, count: count === null ? undefined : Math.round(count) })}
            />
          </ValueSource>
          <p className="hint">
            With a number, only the first cards flip: the top ones of each holder or pile (turned over where they lie) and the first loose
            cards in the list.
          </p>
          <CardFilterFields where={step.where} onChange={(where) => onChange({ ...step, where })} />
        </>
      );
    case 'sort':
      return (
        <>
          {picker}
          <SelectField
            label="Sort by"
            value={step.by}
            options={[
              { value: 'original', label: 'Original deck order' },
              { value: 'name', label: 'Card name' },
              { value: 'reverse', label: 'Reverse the current order' },
            ]}
            onChange={(by) => onChange({ ...step, by })}
          />
        </>
      );
    case 'counter':
      return (
        <>
          {picker}
          <SelectField
            label="Counter"
            value={step.mode}
            options={[
              { value: 'add', label: 'Add (negative to subtract)' },
              { value: 'subtract', label: 'Subtract' },
              { value: 'set', label: 'Set to' },
            ]}
            onChange={(mode) => onChange({ ...step, mode })}
          />
          <ValueSource step={step} objects={objects} pick={pick} onChange={onChange}>
            <NumberField label="Amount" value={step.amount} onCommit={(amount) => onChange({ ...step, amount: amount ?? 0 })} />
          </ValueSource>
        </>
      );
    case 'check':
      return (
        <>
          {picker}
          <SelectField
            label="Checkboxes"
            value={step.mode}
            options={[
              { value: 'toggle', label: 'Toggle' },
              { value: 'check', label: 'Check' },
              { value: 'uncheck', label: 'Uncheck' },
            ]}
            onChange={(mode) => onChange({ ...step, mode })}
          />
        </>
      );
    case 'timer':
      return (
        <>
          {picker}
          <SelectField
            label="Timer"
            value={step.mode}
            options={[
              { value: 'start', label: 'Start' },
              { value: 'pause', label: 'Pause' },
              { value: 'toggle', label: 'Start or pause (toggle)' },
              { value: 'reset', label: 'Reset (stop at the start)' },
              { value: 'restart', label: 'Restart (reset and start)' },
            ]}
            onChange={(mode) => onChange({ ...step, mode })}
          />
        </>
      );
    case 'recall':
      return (
        <>
          {picker}
          <SelectField
            label="Card rotation in the holders"
            value={step.rotation ?? 'reset'}
            options={[
              { value: 'reset', label: 'Turn back to how they were set up' },
              { value: 'keep', label: 'Keep as they are' },
            ]}
            onChange={(rotation) => onChange({ ...step, rotation: rotation === 'reset' ? undefined : rotation })}
          />
          <SelectField
            label="Face of recalled cards"
            value={step.orientation ?? 'faceDown'}
            options={[
              { value: 'faceDown', label: 'Face down' },
              { value: 'faceUp', label: 'Face up' },
              { value: 'keep', label: 'As they come back' },
            ]}
            onChange={(orientation) => onChange({ ...step, orientation: orientation === 'faceDown' ? undefined : orientation })}
          />
          <CheckboxField
            label="Shuffle after recalling"
            checked={!!step.shuffle}
            onChange={(shuffle) => onChange({ ...step, shuffle: shuffle || undefined })}
          />
        </>
      );
    case 'roll':
      return (
        <>
          {picker}
          <SelectField
            label="Dice"
            value={step.mode ?? 'roll'}
            options={[
              { value: 'roll', label: 'Roll' },
              { value: 'set', label: 'Set to a face' },
            ]}
            onChange={(mode) =>
              onChange(
                mode === 'set'
                  ? { ...step, mode, value: step.value ?? 1 }
                  : { ...withoutValueFrom(step), mode: undefined, value: undefined },
              )
            }
          />
          {step.mode === 'set' && (
            <>
              <ValueSource step={step} objects={objects} pick={pick} onChange={onChange}>
                <NumberField
                  label="Face"
                  value={step.value ?? 1}
                  min={1}
                  max={1000}
                  onCommit={(value) => onChange({ ...step, value: Math.max(1, Math.round(value ?? 1)) })}
                />
              </ValueSource>
              <p className="hint">
                The face number: the value for a numbered die, the position in the list for a die with custom faces. A die with fewer faces
                shows its last one.
              </p>
            </>
          )}
        </>
      );
    case 'shuffle':
    case 'click':
    case 'clear':
      return picker;
    case 'if': {
      const measure = step.measure ?? 'value';
      const cardCheck = CARD_CHECKS.has(measure);
      const filter = step.where ?? { attribute: '', op: 'eq' as const, value: '' };
      return (
        <>
          <SelectField
            label="What should the If check?"
            value={measure}
            options={IF_CHECKS.map((m) => ({ value: m, label: IF_CHECK_LABELS[m] }))}
            onChange={(next) => {
              const { measure: _m, attribute: _a, where: _w, ...rest } = step;
              onChange({
                ...rest,
                ...(next === 'value' ? {} : { measure: next }),
                ...(next === 'top' || next === 'any' || next === 'count' ? { where: filter } : {}),
                ...(next === 'attribute' ? { attribute: step.attribute ?? '' } : {}),
                // Objects that the new check can't read are dropped.
                objectIds: step.objectIds.filter((id) => {
                  const o = objects.find((x) => x.id === id);
                  return !!o && (CARD_CHECKS.has(next) ? o.kind === 'deck' || o.kind === 'card' : hasValue(o));
                }),
              });
            }}
          />
          <p className="hint">{IF_HINTS[measure]}</p>
          <ObjectPicker
            label={cardCheck ? 'Holder (or pile / card) to look at' : 'Die, counter, holder… to read'}
            source
            ids={step.objectIds}
            allObjects={objects}
            pick={pick}
            onChange={(objectIds) => onChange({ ...step, objectIds })}
          />
          {(measure === 'top' || measure === 'any' || measure === 'count') && (
            <AttributeTest where={filter} onChange={(where) => onChange({ ...step, where })} />
          )}
          {measure === 'attribute' && (
            <TextField
              label="Attribute name (it holds a number, e.g. cost=4)"
              value={step.attribute ?? ''}
              placeholder="e.g. cost"
              onCommit={(attribute) => onChange({ ...step, attribute })}
            />
          )}
          {measure !== 'top' && measure !== 'any' && (
            <>
              <SelectField
                label="Comparison"
                value={step.op}
                options={COMPARE_OPS.map((op) => ({ value: op, label: COMPARE_LABELS[op] }))}
                onChange={(op) => onChange({ ...step, op })}
              />
              <ValueSource step={step} objects={objects} pick={pick} onChange={onChange} label="Compare with">
                <NumberField label="Fixed number" value={step.value} onCommit={(value) => onChange({ ...step, value: value ?? 0 })} />
              </ValueSource>
            </>
          )}
          <p className="if-preview" data-testid="if-preview">
            <span>The check reads:</span> <strong>{describeStep({ objects, annotations: NO_ANNOTATIONS }, step)}</strong>
          </p>
        </>
      );
    }
    case 'repeat':
      return (
        <>
          <ValueSource step={step} objects={objects} pick={pick} onChange={onChange} label="How many times">
            <NumberField
              label="Times"
              value={step.times}
              min={0}
              max={MAX_REPEAT}
              onCommit={(times) => onChange({ ...step, times: Math.min(MAX_REPEAT, Math.max(0, Math.round(times ?? 0))) })}
            />
          </ValueSource>
          <p className="hint">At most {MAX_REPEAT} times. A number from the table is rounded; 0 or less runs the steps no times.</p>
        </>
      );
    case 'message':
      return (
        <>
          <TextField
            label="Text"
            multiline
            maxLength={2000}
            value={step.text}
            placeholder="e.g. The enemy attacks for {value}"
            onCommit={(text) => onChange({ ...step, text })}
          />
          <SelectField
            label="Show it as"
            value={step.show}
            options={[
              { value: 'toast', label: 'A note that fades away' },
              { value: 'dialog', label: 'A dialog closed with OK' },
            ]}
            onChange={(show) => onChange({ ...step, show })}
          />
          <ObjectPicker
            label="{value} in the text is the value of"
            field="value"
            ids={step.valueFrom ?? []}
            allObjects={objects}
            pick={pick}
            onChange={(ids) => onChange(ids.length ? { ...step, valueFrom: ids } : withoutValueFrom(step))}
          />
        </>
      );
  }
}

const COMPARE_LABELS: Record<CompareOp, string> = {
  eq: 'is equal to (=)',
  ne: 'is not equal to (≠)',
  lt: 'is less than (<)',
  le: 'is at most (≤)',
  gt: 'is more than (>)',
  ge: 'is at least (≥)',
};

/** Tests on an attribute's value, which is often a word. */
const TEST_LABELS: Record<CompareOp, string> = {
  eq: 'is',
  ne: 'is not',
  lt: 'is less than',
  le: 'is at most',
  gt: 'is more than',
  ge: 'is at least',
};

const NO_ANNOTATIONS: TableState['annotations'] = { strokes: [], text: [] };

const IF_CHECKS: ConditionMeasure[] = ['top', 'any', 'count', 'attribute', 'value'];

const IF_CHECK_LABELS: Record<ConditionMeasure, string> = {
  top: 'Top card has an attribute',
  any: 'Any card has an attribute',
  count: 'Number of cards with an attribute',
  attribute: 'Number on the top card (e.g. cost)',
  value: 'Value of a die, counter or holder',
};
const IF_HINTS: Record<ConditionMeasure, string> = {
  top: 'Example: If the top card of Deck has type = enemy. Pick the holder, then write the attribute (type), the test (is) and the value (enemy). Then runs when its top card matches; an empty holder doesn’t.',
  any: 'Example: If Hand has a card with type = monster. Pick the holder, then write the attribute (type), the test (is) and the value (monster). Then runs when at least one of its cards matches, wherever it lies in the holder.',
  count:
    'Example: If (number of cards in Hand with type = enemy) is at least 2. Pick the holder, write the attribute test, then the comparison and the number.',
  attribute:
    'Example: If (cost on the top card of Market) is more than 3. Pick the holder and write the attribute name; its top card’s value is compared with the number. A card without it, or with a word, counts 0.',
  value:
    'Example: If (value of White die) is at least 5, or If (value of Deck) = 0 for an empty deck. Reads a die’s face, a counter’s value, how many cards a holder or pile has, the pieces in a bag, the tokens in a stack, 1 for a checked box (several objects are added up).',
};

/** "Attribute name" "is / is not / …" "Attribute value", e.g. type is enemy. */
function AttributeTest({ where, onChange }: { where: CardFilter; onChange: (where: CardFilter) => void }) {
  return (
    <div className="filter-fields">
      <TextField
        label="Attribute name"
        value={where.attribute}
        placeholder="e.g. type"
        onCommit={(attribute) => onChange({ ...where, attribute })}
      />
      <SelectField
        label="Test"
        value={where.op}
        options={COMPARE_OPS.map((op) => ({ value: op, label: TEST_LABELS[op] }))}
        onChange={(op) => onChange({ ...where, op })}
      />
      <TextField label="Attribute value" value={where.value} placeholder="e.g. enemy" onCommit={(value) => onChange({ ...where, value })} />
      <p className="hint">
        Cards get attributes in their holder’s card list, e.g. type=enemy, cost=3. Upper and lower case don’t matter; numbers compare as
        numbers.
      </p>
    </div>
  );
}

/** Move / Flip: "Only cards with an attribute" and, when ticked, the attribute test. */
function CardFilterFields({ where, onChange }: { where?: CardFilter; onChange: (where: CardFilter | undefined) => void }) {
  return (
    <>
      <CheckboxField
        label="Only cards with an attribute (e.g. type is enemy)"
        checked={!!where}
        onChange={(on) => onChange(on ? { attribute: '', op: 'eq', value: '' } : undefined)}
      />
      {where && <AttributeTest where={where} onChange={onChange} />}
    </>
  );
}
/** Step types that can be added in a list inside `depth` blocks (blocks only while there is room to nest). */
const stepTypesAt = (depth: number) => STEP_TYPES.filter((t) => depth < MAX_DEPTH || (t !== 'if' && t !== 'repeat'));

/** How many levels of blocks a step holds, itself included (0 for a plain step). */
function blockLevels(step: ButtonStep): number {
  return isBlock(step) ? 1 + Math.max(0, ...childLists(step).flatMap((list) => list.map(blockLevels))) : 0;
}

interface StepCtx {
  buttonId: ObjectId;
  present: TableState;
  open: string | null;
  setOpen: (id: string | null) => void;
  /** The button holds `MAX_STEPS` steps. */
  full: boolean;
}

/** "+ Add a step here…" for a list inside a block. */
function AddStepSelect({
  depth,
  disabled,
  label,
  onAdd,
}: {
  depth: number;
  disabled: boolean;
  label: string;
  onAdd: (s: ButtonStep) => void;
}) {
  return (
    <select
      className="step-add-select"
      aria-label={label}
      value=""
      disabled={disabled}
      onChange={(e) => {
        const type = e.target.value as StepType | '';
        if (type) onAdd(createStep(type));
      }}
    >
      <option value="">+ Add a step here…</option>
      {stepTypesAt(depth).map((t) => (
        <option key={t} value={t}>
          {STEP_LABELS[t]}
        </option>
      ))}
    </select>
  );
}

/**
 * One list of steps (the button's, or one inside a block). `depth` = blocks around it; `prefix` names the place of
 * its steps ("2 then "); `onMoveOut` takes a step out of the block this list belongs to.
 */
function StepList({
  steps,
  onChange,
  depth,
  prefix,
  ctx,
  label,
  onMoveOut,
}: {
  steps: ButtonStep[];
  onChange: (next: ButtonStep[]) => void;
  depth: number;
  prefix: string;
  ctx: StepCtx;
  label: string;
  onMoveOut?: (step: ButtonStep) => void;
}) {
  const move = (index: number, delta: -1 | 1) => {
    const to = index + delta;
    if (to < 0 || to >= steps.length) return;
    const next = [...steps];
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
  };
  return (
    <ol className="step-list" aria-label={label}>
      {steps.map((step, i) => {
        const above = steps[i - 1];
        const canMoveIn = !!above && isBlock(above) && depth + 1 + blockLevels(step) <= MAX_DEPTH;
        return (
          <StepItem
            key={step.id}
            step={step}
            index={i}
            count={steps.length}
            path={`${prefix}${i + 1}`}
            depth={depth}
            ctx={ctx}
            onChange={(next) => onChange(steps.map((s) => (s.id === next.id ? next : s)))}
            onMove={(delta) => move(i, delta)}
            onDelete={() => onChange(steps.filter((s) => s.id !== step.id))}
            onMoveIn={
              canMoveIn
                ? () => {
                    const lists = childLists(above);
                    const block = withChildLists(above, [[...lists[0], step], ...lists.slice(1)]);
                    onChange(steps.flatMap((s, j) => (j === i ? [] : j === i - 1 ? [block] : [s])));
                  }
                : undefined
            }
            onMoveOut={onMoveOut ? () => onMoveOut(step) : undefined}
            onLift={(child) => {
              // A step taken out of this block goes right after it.
              const lists = childLists(step).map((list) => list.filter((s) => s.id !== child.id));
              onChange(steps.flatMap((s) => (s.id === step.id ? [withChildLists(step, lists), child] : [s])));
            }}
          />
        );
      })}
    </ol>
  );
}

function StepItem({
  step,
  index,
  count,
  path,
  depth,
  ctx,
  onChange,
  onMove,
  onDelete,
  onMoveIn,
  onMoveOut,
  onLift,
}: {
  step: ButtonStep;
  index: number;
  count: number;
  path: string;
  depth: number;
  ctx: StepCtx;
  onChange: (next: ButtonStep) => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
  onMoveIn?: () => void;
  onMoveOut?: () => void;
  onLift: (child: ButtonStep) => void;
}) {
  const expanded = ctx.open === step.id;
  const lists = childLists(step);
  return (
    <li className={`step-item ${expanded ? 'is-open' : ''} ${lists.length ? 'is-block' : ''}`}>
      <div className="step-head">
        <span className="card-def-index">{index + 1}</span>
        <Icon name={STEP_ICONS[step.type]} size={14} />
        <button
          type="button"
          className="step-summary"
          aria-expanded={expanded}
          title="Edit this step"
          onClick={() => ctx.setOpen(expanded ? null : step.id)}
        >
          {describeStep(ctx.present, step)}
        </button>
        {onMoveOut && (
          <button
            type="button"
            className="btn btn-small btn-icon"
            aria-label={`Move step ${path} out of its block`}
            title="Move out of the block (it goes right after it)"
            onClick={onMoveOut}
          >
            <Icon name="chevronLeft" size={14} />
          </button>
        )}
        {onMoveIn && (
          <button
            type="button"
            className="btn btn-small btn-icon"
            aria-label={`Move step ${path} into the block above`}
            title="Move into the block above (at its end)"
            onClick={onMoveIn}
          >
            <Icon name="chevronRight" size={14} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-small btn-icon"
          aria-label={`Move step ${path} up`}
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          <Icon name="front" size={14} />
        </button>
        <button
          type="button"
          className="btn btn-small btn-icon"
          aria-label={`Move step ${path} down`}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          <Icon name="backward" size={14} />
        </button>
        <button
          type="button"
          className="btn btn-small btn-icon"
          aria-label={`Delete step ${path}`}
          title={lists.length ? 'Delete this step and the steps inside it' : 'Delete this step'}
          onClick={() => {
            onDelete();
            if (expanded) ctx.setOpen(null);
          }}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
      {expanded && (
        <div className="step-body">
          <p className="hint">{STEP_HINTS[step.type]}</p>
          <StepFields step={step} buttonId={ctx.buttonId} objects={ctx.present.objects} onChange={onChange} />
        </div>
      )}
      {lists.length > 0 && (
        <div className="step-block">
          {lists.map((list, k) => {
            const word = branchWord(step, k);
            const heading = step.type === 'if' ? (k === 0 ? 'Then' : 'Else') : 'Each time';
            const setList = (next: ButtonStep[]) =>
              onChange(
                withChildLists(
                  step,
                  lists.map((l, j) => (j === k ? next : l)),
                ),
              );
            return (
              <div key={word} className="step-branch" role="group" aria-label={`${heading} (step ${path})`}>
                <div className="step-branch-head">
                  {heading}
                  {step.type === 'if' && (
                    <span className="step-branch-note">{k === 0 ? 'runs when the check is true' : 'runs when it is not'}</span>
                  )}
                </div>
                {list.length > 0 ? (
                  <StepList
                    steps={list}
                    onChange={setList}
                    depth={depth + 1}
                    prefix={`${path} ${word} `}
                    ctx={ctx}
                    label={`${heading} steps of step ${path}`}
                    onMoveOut={onLift}
                  />
                ) : (
                  <p className="hint step-branch-empty">No steps yet.</p>
                )}
                <AddStepSelect
                  depth={depth + 1}
                  disabled={ctx.full}
                  label={`Add a step to ${heading} (step ${path})`}
                  onAdd={(s) => {
                    setList([...list, s]);
                    ctx.setOpen(s.id);
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
    </li>
  );
}

function StepsEditor({ o, update }: { o: ButtonObject; update: Update }) {
  const present = useTableStore((s) => s.history.present);
  const [open, setOpen] = useState<string | null>(null);
  // Pick mode belongs to this button's open step: it ends when that step closes or the editor goes away.
  useEffect(() => {
    const s = useTableStore.getState();
    if (s.picking?.buttonId === o.id && s.picking.stepId !== open) s.setPicking(null);
  }, [open, o.id]);
  useEffect(
    () => () => {
      const s = useTableStore.getState();
      if (s.picking?.buttonId === o.id) s.setPicking(null);
    },
    [o.id],
  );
  const steps = o.steps;
  const setSteps = (next: ButtonStep[]) => update({ steps: next });
  const total = countSteps(steps);
  const ctx: StepCtx = { buttonId: o.id, present, open, setOpen, full: total >= MAX_STEPS };
  return (
    <section className="inspector-section">
      <h3>Steps</h3>
      {steps.length === 0 ? (
        <p className="hint">No steps yet. Add one below.</p>
      ) : (
        <StepList steps={steps} onChange={setSteps} depth={0} prefix="" ctx={ctx} label="Button steps" />
      )}
      <h3>Add a step</h3>
      <div className="step-type-grid" role="group" aria-label="Add a step">
        {STEP_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            className="step-type-btn"
            title={STEP_HINTS[t]}
            disabled={ctx.full}
            onClick={() => {
              const step = createStep(t);
              setSteps([...steps, step]);
              setOpen(step.id);
            }}
          >
            <Icon name={STEP_ICONS[t]} size={16} />
            <span>{STEP_LABELS[t]}</span>
          </button>
        ))}
      </div>
      {ctx.full && <p className="hint">A button holds at most {MAX_STEPS} steps, counting the ones inside If and Repeat blocks.</p>}
      <div className="button-row">
        <button type="button" className="btn btn-small" disabled={steps.length === 0} onClick={() => runButton(o.id)}>
          <Icon name="play" size={14} /> Run (test)
        </button>
      </div>
      <p className="hint">
        Clicking the button in Play mode runs the steps from top to bottom, as a single undo step. If and Repeat blocks hold any number of
        steps (up to {MAX_STEPS} in the whole button, {MAX_DEPTH} blocks inside each other); the steps after a block run once it is done.
        Use ‹ and › to move a step out of a block or into the block above it.
      </p>
    </section>
  );
}
/** Inspector fields of an automation button; its steps are edited in the automations panel. */
export function ButtonFields({ o, update }: { o: ButtonObject; update: Update }) {
  const n = countSteps(o.steps);
  return (
    <>
      <section className="inspector-section">
        <h3>Automations</h3>
        <button type="button" className="btn automations-open" onClick={() => useTableStore.getState().openAutomations(o.id)}>
          <Icon name="bolt" size={16} /> Automations
          <span className="badge">{n === 0 ? 'no steps' : `${n} step${n === 1 ? '' : 's'}`}</span>
        </button>
      </section>
      <section className="inspector-section">
        <h3>Button</h3>
        <TextField label="Label" value={o.label} onCommit={(label) => update({ label })} />
        <CheckboxField
          label="Auto text size (fit the button)"
          checked={o.fontSize === undefined}
          onChange={(auto) => update({ fontSize: auto ? undefined : Math.round(buttonMaxFontSize(o)) })}
        />
        {o.fontSize !== undefined && (
          <NumberField
            label="Text size"
            value={o.fontSize}
            min={6}
            max={200}
            onCommit={(fontSize) => update({ fontSize: fontSize ?? 18 })}
          />
        )}
        <p className="hint">The label always shrinks to fit when the button is too small for it.</p>
        <ColorField label="Colour" value={o.color} onChange={(color) => update({ color }, `color:${o.id}`)} />
        <ColorField label="Text colour" value={o.textColor} onChange={(textColor) => update({ textColor }, `text:${o.id}`)} />
      </section>
    </>
  );
}

/** Edit-mode drawer with a button's automation steps (replaces the properties panel while open). */
export function AutomationPanel() {
  const id = useTableStore((s) => s.automationButtonId);
  const button = useTableStore((s) => s.history.present.objects.find((o) => o.id === s.automationButtonId));
  const missing = !!id && button?.kind !== 'button';
  useEffect(() => {
    // The button went away (deleted, undone): close the panel.
    if (missing) useTableStore.getState().openAutomations(null);
  }, [missing]);
  if (!button || button.kind !== 'button') return null;
  const update: Update = (patch, coalesceKey) =>
    useTableStore.getState().dispatch({ type: 'UpdateObject', id: button.id, patch }, { coalesceKey });
  const close = () => useTableStore.getState().openAutomations(null);
  const backToProperties = () => {
    const s = useTableStore.getState();
    s.openAutomations(null);
    s.select(button.id);
    s.setUi({ inspectorOpen: true });
  };
  return (
    <aside className="inspector-drawer automation-drawer" aria-label="Automations">
      <button type="button" className="hud-btn drawer-close" aria-label="Close automations panel" title="Close (Esc)" onClick={close}>
        <Icon name="close" size={16} />
      </button>
      <div className="inspector">
        <div className="inspector-heading">
          <h2 title={button.name}>
            <Icon name="bolt" size={16} /> Automations · {button.label || button.name}
          </h2>
        </div>
        <button type="button" className="btn btn-small btn-link" onClick={backToProperties}>
          ← Button properties
        </button>
        <StepsEditor o={button} update={update} />
      </div>
    </aside>
  );
}

/** Shown over the table while objects are picked for a button step. */
export function PickBanner() {
  const picking = useTableStore((s) => s.picking);
  const button = useTableStore((s) => s.history.present.objects.find((o) => o.id === s.picking?.buttonId));
  const steps = button?.kind === 'button' ? button.steps : [];
  const step = picking ? findStep(steps, picking.stepId) : undefined;
  const missing = !!picking && !step;
  useEffect(() => {
    // The step or button went away (undo, delete): leave pick mode.
    if (missing) useTableStore.getState().setPicking(null);
  }, [missing]);
  if (!picking || button?.kind !== 'button' || !step) return null;
  const what = `step ${stepPath(steps, step.id)} (${STEP_LABELS[step.type]}) of "${button.label || button.name}"`;
  return (
    <div className="pick-banner" role="status" data-testid="pick-banner">
      <Icon name="select" size={16} />
      <span>
        {picking.field === 'target'
          ? `Click destinations for ${what}; click one again to remove it. Shift+drag to select several.`
          : picking.field === 'value'
            ? `Click the objects whose value ${what} uses (dice, counters, holders, bags, token stacks, checkboxes); click one again to remove it.`
            : `Click objects to add or remove them for ${what}. Shift+drag to select several.`}
      </span>
      <button type="button" className="btn btn-small" onClick={() => useTableStore.getState().setPicking(null)}>
        Done (Esc)
      </button>
    </div>
  );
}
