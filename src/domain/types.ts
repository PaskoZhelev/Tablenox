export type ObjectId = string;
export type Vec2 = { x: number; y: number };

export const SCHEMA_VERSION = 1 as const;

/** Size of the enlarged preview shown while hovering an object. `off` disables it explicitly. */
export type HoverZoom = 'off' | 'small' | 'medium' | 'large' | 'xlarge';
export const HOVER_ZOOM_SIZES: HoverZoom[] = ['off', 'small', 'medium', 'large', 'xlarge'];

export interface BaseObject {
  id: ObjectId;
  kind: ObjectKind;
  name: string;
  /** Top-left corner of the unrotated bounding box, in world units. Rotation is about the centre. */
  position: Vec2;
  width: number;
  height: number;
  /** Degrees, clockwise. */
  rotation: number;
  zIndex: number;
  locked: boolean;
  visible: boolean;
  /** Zoom on hover. Missing means off (cards: same as the deck they belong to). */
  hoverZoom?: HoverZoom;
  /**
   * The zoomed view is turned like the object on the table (true) or always upright (false). Missing means upright
   * (cards, holders and piles: same as the deck their card belongs to).
   */
  hoverRotate?: boolean;
  /**
   * Angles (degrees, from `ROTATION_CHOICES`) the Rotate action / `R` steps through. Missing means
   * `DEFAULT_ROTATIONS` (cards and piles: their deck's setting). A single angle means it can't be rotated.
   */
  rotations?: number[];
  /** Bag this object was last put into or drawn from; "recall" sends it back there. */
  bagId?: ObjectId;
  /**
   * Holder this piece was put into (not cards or piles: they join its cards). It moves with the holder and, in a
   * spread, lines up after the holder's cards; moving it off the holder takes it out.
   */
  holderId?: ObjectId;
  /**
   * Loose pile (on the table, not in a holder) this piece lies in: pieces sharing it and lying on the same centre are
   * one pile with a count badge on its top piece (`pieceStacks`), like a pile of cards. Never set together with `holderId`.
   */
  stackId?: string;
}

export interface BoardObject extends BaseObject {
  kind: 'board';
  assetId?: string;
  fill: string;
  /** Boards only move in Edit mode unless this is set. */
  playMovable?: boolean;
}

export interface ImageObject extends BaseObject {
  kind: 'image';
  assetId?: string;
}

/** A card stored inside a deck or pile (not on the table). */
export interface CardDef {
  id: string;
  name: string;
  faceAssetId?: string;
  faceText: string;
  faceColor: string;
  /** Back of this particular card; falls back to the back of the deck that owns its definition. */
  backAssetId?: string;
  backColor?: string;
  /** Card size when it differs from its owning deck (or it has none); otherwise the owner's size is used. */
  width?: number;
  height?: number;
  /** Side the card lies on inside a holder or pile. Undefined means face down. */
  faceUp?: boolean;
  /**
   * Holders only: degrees (clockwise, 0–359) the card is turned on top of the holder's card rotation, because it was
   * put in with *Rotate objects to match holder* off; it comes out turned like that. Missing means it lies like the
   * holder's other cards (and comes out upright). Piles and definitions never store one.
   */
  rotation?: number;
  /** Named values automations can test (`CardFilter`, If steps), e.g. `{ type: 'enemy', cost: '3' }`. Missing = none. */
  attributes?: CardAttributes;
}

/** A card's attributes: name → value (text; numbers compare as numbers). */
export type CardAttributes = Record<string, string>;

export interface CardObject extends BaseObject {
  kind: 'card';
  faceUp: boolean;
  faceAssetId?: string;
  backAssetId?: string;
  faceText: string;
  faceColor: string;
  backColor: string;
  /** Deck this card was last drawn from. */
  sourceDeckId?: ObjectId;
  cardDefId?: string;
  /** Copied from its definition when it comes out; the owning definition's attributes win while it has one. */
  attributes?: CardAttributes;
}

export type HolderLayout = 'stack' | 'spread';

/** Where a spread's cards sit along the holder when they don't fill it: `start` = left (top when it runs down). */
export type SpreadAlign = 'start' | 'center' | 'end';

/** Which way a spread runs: a row or a column. Missing means along the holder's long side. */
export type SpreadDirection = 'horizontal' | 'vertical';

/** `keep`: a card comes out as it lies (cards without a stored side lie face down). */
export type DrawSide = 'keep' | 'faceUp' | 'faceDown';

/** Shapes of a holder's zone (`hexagon` has a point at the top, `hexagonFlat` a flat side). */
export const HOLDER_SHAPES = ['rectangle', 'circle', 'hexagon', 'hexagonFlat', 'octagon', 'triangle', 'diamond'] as const;
export type HolderShape = (typeof HOLDER_SHAPES)[number];

/**
 * A holder: a zone on the table that the cards live in (a "deck" is a holder with cards). Its cards are shown
 * stacked (drag draws the top card) or spread side by side (drag takes any card). A **pile** (`isPile`) is a
 * loose stack without a zone, created by dropping a card on a card; it disappears when empty.
 */
export interface DeckObject extends BaseObject {
  kind: 'deck';
  /**
   * Cards currently in the holder. Index 0 is the TOP (in a spread: the right-most card, or bottom-most when it runs
   * down; left-most / top-most when the spread is lined up at the end, `spreadsFromEnd`).
   */
  cards: CardDef[];
  /** Full, ordered card definition used by Reset (empty for piles and plain holders). */
  initialCards: CardDef[];
  backAssetId?: string;
  backColor: string;
  /** Side a card comes out with when taken from the holder: as it lies (default), or always face up / face down. */
  drawSide: DrawSide;
  /**
   * Holders only: side a card lies when it is put in (dropped, moved by an automation, returned, gathered by Gather &
   * reset): as it was (`keep`, also when missing), or always face up / face down.
   */
  putSide?: DrawSide;
  /** When true, every card may carry its own back (image/colour) instead of the shared deck back. */
  individualBacks?: boolean;
  /** Piles are created by dropping a card on a card and disappear when empty. */
  isPile: boolean;
  /**
   * The player's hand (at most one per game, never a pile): shown in the hand panel at the bottom of the screen instead
   * of on the table, so it has no place there (not drawn, hit, box-selected or counted for *Fit everything*).
   */
  hand?: boolean;
  /** The hand only: size and look of the hand panel (missing fields = the defaults, see `handPanelLook`). */
  panel?: HandPanelLook;
  /**
   * Holders only: where their cards are drawn among the cards of the other holders on the same board (higher = on
   * top; missing = 0, then by `zIndex`). Raised when cards are dropped in or the holder is brought to the front, so
   * what the player just moved isn't hidden under a neighbouring holder's cards. The zone itself keeps its `zIndex`.
   */
  cardsZ?: number;
  /** How the cards are shown. Missing means `stack`. */
  layout?: HolderLayout;
  /** Spreads only: where the cards sit along the holder (left / centre / right, or top / centre / bottom). Missing means `center`. */
  spreadAlign?: SpreadAlign;
  /** Spreads only: a row (`horizontal`) or a column (`vertical`). Missing means along the long side (`spreadsVertically`). */
  spreadDirection?: SpreadDirection;
  /** Zone fill colour; missing means grey. */
  color?: string;
  /** Zone outline colour; missing means the fill colour. */
  strokeColor?: string;
  /** Opacity (0–1) of the zone fill; missing means `DEFAULT_HOLDER_FILL_OPACITY`. */
  fillOpacity?: number;
  /** Opacity (0–1) of the zone outline; missing means `DEFAULT_HOLDER_STROKE_OPACITY`. */
  strokeOpacity?: number;
  /** Zone outline style; missing means dashed. */
  strokeStyle?: 'dashed' | 'solid';
  /** Shape of the zone, stretched to fill its box; missing means a rounded rectangle. */
  zoneShape?: HolderShape;
  /** Holders only: pieces other than cards (tokens, dice…) dropped on it are centred on it, like in a slot. Missing means on; `false` turns it off. */
  snapToCenter?: boolean;
  /** Holders only: degrees (clockwise, 0–359) the cards inside are turned; missing means upright. They come out upright. */
  cardRotation?: number;
  /**
   * Holders only: extra degrees (0–359) a Rotate automation step turned the cards by, on top of `cardRotation`.
   * Gather & reset clears it (a Recall step can keep it). Missing means 0.
   */
  cardTurn?: number;
  /** Text shown next to the zone; empty means no text. */
  label?: string;
  /** Where the label sits relative to the zone; missing means above. */
  labelPosition?: 'above' | 'below';
  /**
   * Objects dropped onto the holder take on its rotation, and cards put in lie like its other cards. Missing means
   * on; `false` turns it off: pieces keep their rotation and cards keep the angle they had (`CardDef.rotation`).
   */
  alignRotation?: boolean;
  /** Holders only move in Edit mode unless this is set (piles always move). */
  playMovable?: boolean;
  /** Size of the cards this holder owns; missing means the holder's own size. */
  cardWidth?: number;
  cardHeight?: number;
}

/** Size and look of the hand panel (screen pixels, so it is the same whatever the camera does). */
export interface HandPanelLook {
  /** Height of the cards in the panel. */
  cardHeight?: number;
  /** Widest the panel gets; it stays centred and never gets wider than the screen. */
  width?: number;
  /** Background colour and its opacity (0–1; 0 = see-through). */
  color?: string;
  opacity?: number;
  /** Outline colour and its opacity (0–1; 0 = no outline). */
  outlineColor?: string;
  outlineOpacity?: number;
}

/** Limits of `HandPanelLook.cardHeight` / `width`, in pixels. */
export const HAND_CARD_HEIGHT_RANGE = [60, 400] as const;
export const HAND_PANEL_WIDTH_RANGE = [280, 4000] as const;

export const TOKEN_SHAPES = [
  'circle',
  'square',
  'triangle',
  'star',
  'hexagon',
  'diamond',
  'heart',
  'pawn',
  'meeple',
  'cube',
  'cylinder',
  'image',
] as const;
export type TokenShape = (typeof TOKEN_SHAPES)[number];

export interface TokenObject extends BaseObject {
  kind: 'token';
  /** `image`: the token is its image as it is (its own outline, transparent parts included), not cut to a shape. */
  shape: TokenShape;
  color: string;
  assetId?: string;
  /** Number of identical tokens in this stack (shown with a count badge); missing means one. */
  count?: number;
  /** Stack this token was taken off; "recall" puts it back there. */
  sourceId?: ObjectId;
}

export const MAX_TOKEN_STACK = 999;

export interface CounterObject extends BaseObject {
  kind: 'counter';
  label: string;
  value: number;
  min: number | null;
  max: number | null;
  step: number;
  color: string;
}

export type DieSides = 4 | 6 | 8 | 10 | 12 | 20;
export const DIE_SIDES: DieSides[] = [4, 6, 8, 10, 12, 20];

/** One face of a custom die. */
export interface DieFace {
  id: string;
  label: string;
  assetId?: string;
}

export interface DieObject extends BaseObject {
  kind: 'die';
  /** Number of sides of a standard (numbered) die. Ignored when `faces` is non-empty. */
  sides: DieSides;
  /** 1-based index of the face currently shown. */
  value: number;
  color: string;
  pipColor: string;
  /** Incremented on every roll, so the renderer can animate even if the value repeats. */
  rollCount: number;
  /** Custom faces (images and/or labels). Empty or missing means a standard numbered die. */
  faces?: DieFace[];
}

export interface LabelObject extends BaseObject {
  kind: 'label';
  text: string;
  fontSize: number;
  color: string;
  background: string | null;
  align: 'left' | 'center' | 'right';
}

/** What a checked checkbox shows. */
export type CheckMark = 'check' | 'cross' | 'dot' | 'fill';
export const CHECK_MARKS: CheckMark[] = ['check', 'cross', 'dot', 'fill'];
/** The box drawn around the mark; `none` shows only the mark (e.g. to tick boxes printed on a sheet). */
export type CheckboxShape = 'square' | 'circle' | 'none';

/** A checkbox: a click in Play mode checks / unchecks it. */
export interface CheckboxObject extends BaseObject {
  kind: 'checkbox';
  checked: boolean;
  mark: CheckMark;
  boxShape: CheckboxShape;
  /** Colour of the mark. */
  color: string;
  /** Colour of the box outline. */
  boxColor: string;
  /** Box background; null means transparent. */
  boxFill: string | null;
}

export type TimerMode = 'countdown' | 'stopwatch';

/**
 * A countdown or stopwatch. Its run state is stored (`startedAt` / `elapsedMs`), so a running timer keeps
 * counting across reloads; start, pause and reset are ordinary commands.
 */
export interface TimerObject extends BaseObject {
  kind: 'timer';
  /** Shown above the time; empty = none. */
  label: string;
  mode: TimerMode;
  /** Countdown length in seconds. */
  duration: number;
  color: string;
  textColor: string;
  /** Milliseconds counted before the current run (all of it while paused). */
  elapsedMs: number;
  /** When the current run started (epoch ms); missing while paused. */
  startedAt?: number;
  /** Beep when a countdown runs out. */
  sound: boolean;
}

/** Longest countdown: 99:59:59. */
export const MAX_TIMER_SECONDS = 359999;

/** What a bag can hold: loose pieces (and piles), never boards, buttons, holders or other bags. */
export type BagItem = CardObject | DeckObject | TokenObject | CounterObject | DieObject | LabelObject | ImageObject;

/**
 * A bag: a container that holds cards, piles, tokens, dice and the like out of sight. Pieces go in by being
 * dropped on it, come out by drawing (random from the pieces, or top/bottom of the order), and a bag can be
 * shuffled and recalled. Stored items keep their ids, so they come back as the very same objects.
 */
export interface BagObject extends BaseObject {
  kind: 'bag';
  /** Index 0 is the top. */
  items: BagItem[];
  color: string;
  /** Bags only move in Edit mode unless this is set. */
  playMovable?: boolean;
}

export type StepOrientation = 'keep' | 'faceUp' | 'faceDown';
export type DeckMoveMode = 'top' | 'bottom';
export type RotateMode = 'by' | 'to';
export type FlipMode = 'toggle' | 'faceUp' | 'faceDown' | 'random';
export type SortBy = 'original' | 'name' | 'reverse';
export type CounterMode = 'add' | 'subtract' | 'set';

interface StepBase {
  id: string;
  /** Targets of the step. A holder stands for its own cards plus the pieces lying on it. */
  objectIds: ObjectId[];
}

/**
 * Steps whose number can come from the table: when `valueFrom` is set (even empty), the number is the sum of these
 * objects' values (`objectValue`) as they are when the step runs, after the earlier steps; missing = the typed number.
 */
interface ValueFrom {
  valueFrom?: ObjectId[];
}

/** `eq` =, `ne` ≠, `lt` <, `le` ≤, `gt` >, `ge` ≥. */
export type CompareOp = 'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge';

/**
 * Only cards whose attribute compares true with `value`: as numbers when both are numbers, otherwise as text
 * (ignoring case). A card without the attribute has the empty text.
 */
export interface CardFilter {
  attribute: string;
  op: CompareOp;
  value: string;
}

/** Moves objects (or cards out of holders/piles) onto one or more destination objects. */
export interface MoveStep extends StepBase, ValueFrom {
  type: 'move';
  /**
   * Holders, piles or any other objects the items are moved onto. With several, cards from holders/piles/bags
   * are dealt to them in turn (`count` each) and loose pieces go one per destination in turn.
   */
  targetIds: ObjectId[];
  /** Holders/piles give up cards from their top or bottom (the holder itself never moves). */
  deckMode: DeckMoveMode;
  /**
   * Number of cards (or tokens of a token stack) each destination gets from each holder/pile/bag/token stack; missing
   * means all of them. Other pieces always move whole.
   */
  count?: number;
  orientation: StepOrientation;
  /** Only cards matching it move: from holders / piles the first `count` matching ones; other pieces and bags are skipped. */
  where?: CardFilter;
}

/** Sends cards back to their deck and gathers decks (like "Gather & reset"). */
export interface RecallStep extends StepBase {
  type: 'recall';
  /** Whether the gathered holders' cards turn back to their set-up rotation (missing = `reset`) or keep the turn a Rotate step gave them. */
  rotation?: 'reset' | 'keep';
  /** Side of the cards in the gathered holders afterwards; missing means face down (`keep` = as they come back). */
  orientation?: StepOrientation;
  /** Shuffle the gathered holders and bags afterwards. */
  shuffle?: boolean;
}

export interface RotateStep extends StepBase {
  type: 'rotate';
  mode: RotateMode;
  degrees: number;
}

export interface FlipStep extends StepBase, ValueFrom {
  type: 'flip';
  /** `random` = each card (or a holder/pile as a whole) is turned over or not at random. */
  mode: FlipMode;
  /**
   * Flip only the first cards: the top `count` of each holder/pile (turned over in place) and the first
   * `count` loose cards. Missing means all of them.
   */
  count?: number;
  /** Only cards matching it flip (each turned over where it lies in a holder / pile). */
  where?: CardFilter;
}

export interface ShuffleStep extends StepBase {
  type: 'shuffle';
}

export interface SortStep extends StepBase {
  type: 'sort';
  /** `reverse` turns the current order around. */
  by: SortBy;
}

/** When a Pick step's cards are chosen: set up in Edit mode (`edit`) or by the player when the button runs (`run`). */
export type PickChoice = 'edit' | 'run';

/**
 * Takes chosen cards from holders / piles (`objectIds`) and puts them onto the destinations (dealt in turn with
 * several), or next to the holder without one. The cards are either set up with the step (`cards`) or chosen by
 * the player while the button runs, in the same dialog as *Pick card(s)…*.
 */
export interface PickStep extends StepBase {
  type: 'pick';
  targetIds: ObjectId[];
  orientation: StepOrientation;
  /** Missing means `run` (steps from earlier builds). */
  choose?: PickChoice;
  /** `choose: 'edit'`: card definition ids per holder / pile id. Cards no longer in it when the button runs are fetched from wherever they are. */
  cards?: Record<ObjectId, string[]>;
}

export type RollMode = 'roll' | 'set';

/** Rolls dice, or (`set`) turns them to a chosen face. A holder stands for the dice lying on it. */
export interface RollStep extends StepBase, ValueFrom {
  type: 'roll';
  /** Missing means `roll`. */
  mode?: RollMode;
  /** `set`: 1-based face shown afterwards (clamped to each die's face count). */
  value?: number;
}

export interface CounterStep extends StepBase, ValueFrom {
  type: 'counter';
  mode: CounterMode;
  amount: number;
}

export type CheckMode = 'toggle' | 'check' | 'uncheck';

/** Checks, unchecks or toggles checkboxes (a board or holder stands for the checkboxes lying on it). */
export interface CheckStep extends StepBase {
  type: 'check';
  mode: CheckMode;
}

/** `start` also begins a new countdown when one ran out; `restart` = reset, then start. */
export type TimerStepMode = 'start' | 'pause' | 'toggle' | 'reset' | 'restart';

/** Starts, pauses, resets or restarts timers. */
export interface TimerStep extends StepBase {
  type: 'timer';
  mode: TimerStepMode;
}

/**
 * What an If step checks on its objects (`objectIds`):
 * - `value`: a number on the table: their values added up (`objectValue`: die face, counter, cards in a holder…),
 *   compared (`op`) with the number (`value` / `valueFrom`);
 * - `top`: yes / no: the top card of every picked holder / pile (or a picked loose card) matches `where`;
 * - `any`: yes / no: at least one card in the picked holders / piles (or a picked loose card) matches `where`;
 * - `count`: how many of their cards match `where`, compared with the number;
 * - `attribute`: the number in attribute `attribute` of their top cards, added up, compared with the number.
 */
export type ConditionMeasure = 'value' | 'top' | 'any' | 'count' | 'attribute';

/**
 * Runs `thenSteps` when the measure of `objectIds` compares true (`op`) with the number (`value`, or the sum of
 * `valueFrom`), otherwise `elseSteps`; both as they are when the If step is reached.
 */
export interface IfStep extends StepBase, ValueFrom {
  type: 'if';
  /** Missing means `value`. */
  measure?: ConditionMeasure;
  /** `attribute` measure: the attribute read from the top cards. */
  attribute?: string;
  where?: CardFilter;
  op: CompareOp;
  value: number;
  thenSteps: ButtonStep[];
  elseSteps: ButtonStep[];
}

/** Most times a Repeat step runs its steps. */
export const MAX_REPEAT = 100;

/** Runs `steps` `times` times (or the sum of `valueFrom` when the step is reached), at most `MAX_REPEAT`. */
export interface RepeatStep extends StepBase, ValueFrom {
  type: 'repeat';
  times: number;
  steps: ButtonStep[];
}

/** Shows `text` after the button ran (`{value}` = the sum of `valueFrom` when the step is reached). */
export interface MessageStep extends StepBase, ValueFrom {
  type: 'message';
  text: string;
  /** A toast that fades away, or a dialog closed with OK. */
  show: 'toast' | 'dialog';
}

/**
 * Runs the steps of other automation buttons (`objectIds`, in order) as part of this run, as if clicked; a button
 * that is already running (the clicked one, or one a Click step is running) is skipped, so buttons can't loop.
 */
export interface ClickStep extends StepBase {
  type: 'click';
}

/** Removes every pen stroke, stamp and text note made on the listed sheets (boards / images). */
export interface ClearStep extends StepBase {
  type: 'clear';
}

export type ButtonStep =
  | MoveStep
  | PickStep
  | RecallStep
  | RotateStep
  | FlipStep
  | ShuffleStep
  | SortStep
  | RollStep
  | CounterStep
  | CheckStep
  | TimerStep
  | ClearStep
  | IfStep
  | RepeatStep
  | MessageStep
  | ClickStep;
export type StepType = ButtonStep['type'];

/** An automation button: clicking it in Play mode runs its steps in order, as one undo step. */
export interface ButtonObject extends BaseObject {
  kind: 'button';
  label: string;
  color: string;
  textColor: string;
  /** Label font size; missing means "fit the button". The label always shrinks to fit. */
  fontSize?: number;
  steps: ButtonStep[];
}

export type TabletopObject =
  | BoardObject
  | ImageObject
  | CardObject
  | DeckObject
  | TokenObject
  | CounterObject
  | DieObject
  | LabelObject
  | ButtonObject
  | BagObject
  | CheckboxObject
  | TimerObject;

export type ObjectKind = TabletopObject['kind'];

export type ObjectOfKind<K extends ObjectKind> = Extract<TabletopObject, { kind: K }>;

export interface CameraState {
  /** Screen translation in CSS pixels. */
  x: number;
  y: number;
  scale: number;
}

export interface InkStroke {
  id: string;
  /**
   * x1,y1,x2,y2,... in WORLD units; with `objectId`, in that object's own units (origin = top-left of its unrotated
   * box), so the mark moves, turns and resizes with it.
   */
  points: number[];
  color: string;
  width: number;
  opacity: number;
  /** Sheet (board / image) the mark was made on. Missing = drawn on the table itself. */
  objectId?: ObjectId;
  /** Drawn with straight segments instead of a smoothed curve (stamps). */
  straight?: boolean;
}

export interface TextAnnotation {
  id: string;
  /** Top-left of the text: world units, or the sheet's own units with `objectId` (see `InkStroke.points`). */
  position: Vec2;
  text: string;
  fontSize: number;
  color: string;
  /** Sheet (board / image) the text was typed on. Missing = typed on the table itself. */
  objectId?: ObjectId;
}

export interface Annotations {
  strokes: InkStroke[];
  text: TextAnnotation[];
}

/** The undoable, serialisable state of a game table. */
export interface TableState {
  objects: TabletopObject[];
  annotations: Annotations;
}

export type AssetMimeType = 'image/png' | 'image/jpeg' | 'image/webp';
export const ASSET_MIME_TYPES: AssetMimeType[] = ['image/png', 'image/jpeg', 'image/webp'];

export interface StoredAsset {
  id: string;
  name: string;
  mimeType: AssetMimeType;
  sizeBytes: number;
  blob: Blob;
  createdAt: string;
  /** Hex SHA-256 of the stored bytes (plus the original upload's when it was downscaled), used to de-duplicate images. */
  hashes?: string[];
}

/** A game is a single saved document; Edit and Play mode both work on it. */
export interface Game {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  objects: TabletopObject[];
  camera: CameraState;
  annotations: Annotations;
  /** Table (background) colour; default grey when missing. */
  tableColor?: string;
  thumbnail?: string;
  /** When the game was last opened in Play mode; missing means never. */
  lastPlayedAt?: string;
}

export type Mode = 'edit' | 'play';
