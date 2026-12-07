/**
 * Builds the demo games photographed for the tutorial page (`npm run tutorial:shots`, see
 * `e2e/tutorial-shots.shots.ts`). It runs inside the dev server page only and is never imported by the app, so it
 * isn't part of the build. All artwork is drawn here at runtime (ADR-0010).
 */
import { fitBounds, type Insets } from '../../domain/camera';
import { applyCommand } from '../../domain/commands';
import { createGame } from '../../domain/game';
import { createHand } from '../../domain/hand';
import { createCardDef, createDieFace, createObject } from '../../domain/objects';
import type { ButtonStep, CardDef, Game, TableState, TabletopObject } from '../../domain/types';
import { newId } from '../../domain/ids';
import { repo } from '../../persistence/repository';
import { useTableStore } from '../../state/tableStore';
import { createSampleGame } from '../library/sampleGame';

const CARD_W = 300;
const CARD_H = 420;

const CARD_TYPES = [
  { name: 'Wheat', color: '#e8c547', icon: '🌾', cost: 1 },
  { name: 'Forest', color: '#4caf6a', icon: '🌲', cost: 2 },
  { name: 'Lake', color: '#3f8fd8', icon: '🐟', cost: 2 },
  { name: 'Sheep', color: '#9ccc65', icon: '🐑', cost: 3 },
  { name: 'Mine', color: '#9e9e9e', icon: '⛏️', cost: 4 },
  { name: 'Mill', color: '#e0913a', icon: '🏠', cost: 5 },
] as const;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCard(ctx: CanvasRenderingContext2D, x: number, y: number, t: (typeof CARD_TYPES)[number]) {
  ctx.save();
  ctx.translate(x, y);
  roundRect(ctx, 0, 0, CARD_W, CARD_H, 22);
  ctx.fillStyle = t.color;
  ctx.fill();
  roundRect(ctx, 16, 16, CARD_W - 32, CARD_H - 32, 14);
  ctx.fillStyle = '#fffaf0';
  ctx.fill();
  ctx.fillStyle = t.color;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(16, 70, CARD_W - 32, 220);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '150px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(t.icon, CARD_W / 2, 182);
  ctx.fillStyle = '#2b2b2b';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(t.name, CARD_W / 2, 336);
  ctx.beginPath();
  ctx.arc(52, 52, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#2b2b2b';
  ctx.fill();
  ctx.fillStyle = '#ffd54a';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(String(t.cost), 52, 54);
  ctx.restore();
}

function toFile(c: HTMLCanvasElement, name: string): Promise<File> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(new File([b], name, { type: 'image/png' })) : reject(new Error('toBlob failed'))), 'image/png'),
  );
}

function cardFile(t: (typeof CARD_TYPES)[number]): Promise<File> {
  const [c, ctx] = canvas(CARD_W, CARD_H);
  drawCard(ctx, 0, 0, t);
  return toFile(c, `${t.name.toLowerCase()}.png`);
}

function backFile(): Promise<File> {
  const [c, ctx] = canvas(CARD_W, CARD_H);
  roundRect(ctx, 0, 0, CARD_W, CARD_H, 22);
  ctx.fillStyle = '#21543f';
  ctx.fill();
  ctx.strokeStyle = '#e8c547';
  ctx.lineWidth = 6;
  roundRect(ctx, 18, 18, CARD_W - 36, CARD_H - 36, 14);
  ctx.stroke();
  ctx.globalAlpha = 0.18;
  for (let i = -CARD_H; i < CARD_W; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + CARD_H, CARD_H);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(CARD_W / 2, CARD_H / 2, 70, 0, Math.PI * 2);
  ctx.fillStyle = '#21543f';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8c547';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('HV', CARD_W / 2, CARD_H / 2 + 4);
  return toFile(c, 'back.png');
}

const FIELD_COLORS = ['#e8c547', '#4caf6a', '#9ccc65', '#3f8fd8', '#b0a48a', '#d9b44a'];

function boardFile(): Promise<File> {
  const W = 1600;
  const H = 1000;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#efe4c8';
  ctx.fillRect(0, 0, W, H);
  // Score track around the edge.
  const cell = 64;
  let n = 0;
  const trackCell = (x: number, y: number) => {
    ctx.fillStyle = n % 5 === 0 ? '#d8c08a' : '#f8f1de';
    ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
    ctx.fillStyle = '#6b5a3a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), x + cell / 2, y + cell / 2);
    n++;
  };
  for (let x = 0; x < W - cell; x += cell) trackCell(x, 0);
  for (let y = 0; y < H - cell; y += cell) trackCell(W - cell, y);
  for (let x = W - cell; x > 0; x -= cell) trackCell(x, H - cell);
  for (let y = H - cell; y > 0; y -= cell) trackCell(0, y);
  // Fields.
  const cols = 8;
  const rows = 4;
  const fw = 150;
  const fh = 150;
  const gx = (W - cols * fw - (cols - 1) * 14) / 2;
  const gy = 220;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = gx + col * (fw + 14);
      const y = gy + r * (fh + 14);
      ctx.fillStyle = FIELD_COLORS[(r * 3 + col * 5 + ((r * col) % 3)) % FIELD_COLORS.length];
      roundRect(ctx, x, y, fw, fh, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#4a3b22';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Harvest Valley', W / 2, 140);
  return toFile(c, 'harvest-valley-board.png');
}

/** A print-and-play page: 3 × 2 cards with gaps, as one image. */
function sheetCanvas(): HTMLCanvasElement {
  const gap = 30;
  const [c, ctx] = canvas(gap + 3 * (CARD_W + gap), gap + 2 * (CARD_H + gap));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  CARD_TYPES.forEach((t, i) => drawCard(ctx, gap + (i % 3) * (CARD_W + gap), gap + Math.floor(i / 3) * (CARD_H + gap), t));
  return c;
}

export function sheetPngBase64(): string {
  return sheetCanvas().toDataURL('image/png').split(',')[1];
}

async function cardDefs(): Promise<CardDef[]> {
  const defs: CardDef[] = [];
  for (const t of CARD_TYPES) {
    const faceAssetId = await repo.addAsset(await cardFile(t));
    for (let i = 0; i < 3; i++) defs.push(createCardDef({ name: t.name, faceText: '', faceAssetId }));
  }
  return defs;
}

const at = <T extends TabletopObject>(o: T, patch: Partial<T>): T => ({ ...o, ...patch });

/** The "Harvest Valley" demo: a board, a deck, a market row, a discard pile, pieces, dice, a counter, a bag, a hand. */
export async function buildHarvest(): Promise<{ gameId: string; ids: Record<string, string> }> {
  const game = createGame('Harvest Valley');
  const boardId = await repo.addAsset(await boardFile());
  const backId = await repo.addAsset(await backFile());
  const defs = await cardDefs();
  const shuffled = [...defs].sort((a, b) => (a.id < b.id ? -1 : 1));
  const cw = 150;
  const ch = 210;
  let z = 1;
  const make = <K extends TabletopObject['kind']>(kind: K, x: number, y: number) =>
    createObject(kind, { center: { x, y }, zIndex: z++ }) as Extract<TabletopObject, { kind: K }>;

  const board = at(make('board', 0, 0), { name: 'Board', assetId: boardId, width: 1600, height: 1000, position: { x: -800, y: -500 } });
  const market = shuffled.slice(0, 4).map((c) => ({ ...c, faceUp: true }));
  const discardCards = shuffled.slice(4, 6).map((c) => ({ ...c, faceUp: true }));
  const handCards = shuffled.slice(6, 9).map((c) => ({ ...c, faceUp: true }));
  const used = new Set([...market, ...discardCards, ...handCards].map((c) => c.id));
  const deck = at(make('deck', 0, 0), {
    name: 'Draw deck',
    label: 'Draw deck',
    initialCards: defs,
    cards: shuffled.filter((c) => !used.has(c.id)),
    backAssetId: backId,
    cardWidth: cw,
    cardHeight: ch,
    width: cw + 12,
    height: ch + 12,
    position: { x: 880, y: -480 },
  });
  const discard = at(make('deck', 0, 0), {
    name: 'Discard',
    label: 'Discard',
    cards: discardCards,
    putSide: 'faceUp',
    cardWidth: cw,
    cardHeight: ch,
    width: cw + 12,
    height: ch + 12,
    position: { x: 1080, y: -480 },
  });
  const marketRow = at(make('deck', 0, 0), {
    name: 'Market',
    label: 'Market',
    labelPosition: 'below',
    layout: 'spread',
    cards: market,
    cardWidth: cw,
    cardHeight: ch,
    width: 4 * (cw + 16) + 12,
    height: ch + 12,
    position: { x: -340, y: 540 },
    strokeStyle: 'solid',
  });
  const coins = at(make('token', 0, 0), {
    name: 'Coins',
    shape: 'circle',
    color: '#e8c547',
    count: 20,
    width: 56,
    height: 56,
    position: { x: 890, y: -170 },
  });
  const wood = at(make('token', 0, 0), {
    name: 'Wood',
    shape: 'cube',
    color: '#8d5a2b',
    count: 12,
    width: 56,
    height: 56,
    position: { x: 990, y: -170 },
  });
  const stone = at(make('token', 0, 0), {
    name: 'Stone',
    shape: 'hexagon',
    color: '#9e9e9e',
    count: 9,
    width: 56,
    height: 56,
    position: { x: 1090, y: -170 },
  });
  const red = at(make('token', 0, 0), {
    name: 'Red farmer',
    shape: 'meeple',
    color: '#e05252',
    width: 60,
    height: 60,
    position: { x: -470, y: -190 },
  });
  const blue = at(make('token', 0, 0), {
    name: 'Blue farmer',
    shape: 'meeple',
    color: '#3f8fd8',
    width: 60,
    height: 60,
    position: { x: 150, y: 130 },
  });
  const pawn = at(make('token', 0, 0), {
    name: 'Score marker',
    shape: 'pawn',
    color: '#7b5bd6',
    width: 48,
    height: 48,
    position: { x: 330, y: -496 },
  });
  const die1 = at(make('die', 0, 0), { name: 'Die 1', value: 5, position: { x: 890, y: -50 } });
  const die2 = at(make('die', 0, 0), { name: 'Die 2', value: 3, position: { x: 980, y: -50 } });
  const score = at(make('counter', 0, 0), { name: 'Round', label: 'Round', value: 3, min: 1, position: { x: 890, y: 60 } });
  const bag = at(make('bag', 0, 0), { name: 'Seeds', color: '#7a5230', position: { x: 1090, y: -70 } });
  const button = at(make('button', 0, 0), {
    name: 'New round',
    label: 'New round',
    color: '#2e9c74',
    width: 180,
    position: { x: 890, y: 190 },
  });
  const hand = {
    ...createHand({ x: 0, y: 0 }, z++),
    cards: handCards,
    cardWidth: cw,
    cardHeight: ch,
    panel: { cardHeight: 120, width: 640 },
  };

  const steps: ButtonStep[] = [
    { id: newId(), type: 'recall', objectIds: [marketRow.id], orientation: 'faceDown' },
    { id: newId(), type: 'shuffle', objectIds: [deck.id] },
    { id: newId(), type: 'move', objectIds: [deck.id], targetIds: [marketRow.id], deckMode: 'top', count: 4, orientation: 'faceUp' },
    { id: newId(), type: 'roll', objectIds: [die1.id, die2.id] },
    { id: newId(), type: 'counter', objectIds: [score.id], mode: 'add', amount: 1 },
  ];
  const withSteps = { ...button, steps };

  let table: TableState = {
    objects: [board, deck, discard, marketRow, coins, wood, stone, red, blue, pawn, die1, die2, score, bag, withSteps, hand],
    annotations: { strokes: [], text: [] },
  };
  for (const color of ['#4caf6a', '#4caf6a', '#e8c547', '#e05252', '#3f8fd8']) {
    const seed = at(make('token', 1300, 0), { name: 'Seed', shape: 'circle', color, width: 40, height: 40 });
    table = applyCommand({ ...table, objects: [...table.objects, seed] }, { type: 'BagPut', bagId: bag.id, objectId: seed.id });
  }
  await save(game, table);
  return {
    gameId: game.id,
    ids: { deck: deck.id, market: marketRow.id, discard: discard.id, button: button.id, red: red.id, coins: coins.id },
  };
}

/** One row each of tokens, dice and trackers; objects are named `tok:` / `die:` / `trk:` for framing. */
export async function buildGallery(): Promise<{ gameId: string }> {
  const game = createGame('Pieces gallery');
  let z = 1;
  const objects: TabletopObject[] = [];
  const add = <T extends TabletopObject>(o: T) => {
    objects.push(o);
    return o;
  };
  const shapes = ['circle', 'square', 'triangle', 'star', 'hexagon', 'diamond', 'heart', 'pawn', 'meeple', 'cube', 'cylinder'] as const;
  const colors = ['#e05252', '#e0913a', '#e8c547', '#4caf6a', '#3f8fd8', '#7b5bd6', '#d65bb3'];
  shapes.forEach((shape, i) =>
    add(
      at(createObject('token', { center: { x: i * 100, y: 0 }, zIndex: z++ }), {
        name: `tok:${shape}`,
        shape,
        color: colors[i % colors.length],
        width: 64,
        height: 64,
      }),
    ),
  );
  add(
    at(createObject('token', { center: { x: 1150, y: 0 }, zIndex: z++ }), {
      name: 'tok:coins',
      shape: 'circle',
      color: '#e8c547',
      count: 25,
      width: 64,
      height: 64,
    }),
  );

  const sides = [4, 6, 8, 10, 12, 20] as const;
  sides.forEach((s, i) =>
    add(
      at(createObject('die', { center: { x: i * 110, y: 0 }, zIndex: z++ }), {
        name: `die:d${s}`,
        sides: s,
        value: [3, 6, 7, 10, 11, 20][i],
        width: 76,
        height: 76,
        color: i % 2 ? '#ffffff' : '#fdf3d8',
      }),
    ),
  );
  add(
    at(createObject('die', { center: { x: 680, y: 0 }, zIndex: z++ }), {
      name: 'die:custom',
      width: 76,
      height: 76,
      color: '#2b2b2b',
      pipColor: '#ffd54a',
      faces: ['HIT', 'MISS', '2×', 'HIT', 'MISS', '★'].map((label) => createDieFace({ label })),
      value: 1,
    }),
  );

  add(at(createObject('counter', { center: { x: 0, y: 0 }, zIndex: z++ }), { name: 'trk:score', label: 'Score', value: 12 }));
  add(at(createObject('checkbox', { center: { x: 150, y: 0 }, zIndex: z++ }), { name: 'trk:check', checked: true, width: 48, height: 48 }));
  add(
    at(createObject('checkbox', { center: { x: 215, y: 0 }, zIndex: z++ }), {
      name: 'trk:cross',
      checked: true,
      mark: 'cross',
      color: '#e05252',
      boxShape: 'circle',
      width: 48,
      height: 48,
    }),
  );
  add(at(createObject('timer', { center: { x: 380, y: 0 }, zIndex: z++ }), { name: 'trk:timer', label: 'Turn', duration: 90 }));
  add(
    at(createObject('label', { center: { x: 600, y: 0 }, zIndex: z++ }), {
      name: 'trk:label',
      text: 'Round 3',
      color: '#ffffff',
      background: '#2b2b2b',
      align: 'center',
      width: 170,
      height: 48,
    }),
  );
  const bag = add(at(createObject('bag', { center: { x: 790, y: 0 }, zIndex: z++ }), { name: 'Tiles' }));
  add(at(createObject('button', { center: { x: 980, y: 0 }, zIndex: z++ }), { name: 'trk:button', label: 'Deal 5', color: '#2e9c74' }));

  // Rows: tokens at y = 0, dice at y = 220, trackers at y = 440.
  const offset = (o: TabletopObject) => {
    const dy = o.name.startsWith('die:') ? 220 : o.name.startsWith('trk:') || o.kind === 'bag' ? 440 : 0;
    return dy ? { ...o, position: { x: o.position.x, y: o.position.y + dy } } : o;
  };
  let table: TableState = { objects: objects.map(offset), annotations: { strokes: [], text: [] } };
  for (const color of ['#e05252', '#3f8fd8', '#4caf6a', '#e8c547']) {
    const tile = at(createObject('token', { center: { x: 2000, y: 0 }, zIndex: z++ }), { name: 'Tile', shape: 'square', color });
    table = applyCommand({ ...table, objects: [...table.objects, tile] }, { type: 'BagPut', bagId: bag.id, objectId: tile.id });
  }
  await save(game, table);
  return { gameId: game.id };
}

export async function buildSample(): Promise<{ gameId: string }> {
  return { gameId: (await createSampleGame()).id };
}

async function save(game: Game, table: TableState) {
  await repo.saveGame({ ...game, objects: table.objects, annotations: table.annotations });
}

export interface FrameTarget {
  /** Objects whose name starts with it. */
  prefix?: string;
  /** Objects with one of these names (or, with `prefix`, either). */
  names?: string[];
  /** A world rectangle instead of objects. */
  rect?: { x: number; y: number; width: number; height: number };
}

/**
 * Points the camera at the target (every object on the table without one), keeping clear of `insets` (screen px:
 * HUD, hand panel), and returns the target's box in page pixels.
 */
export function frame(target: FrameTarget = {}, opts: { padding?: number; maxScale?: number; insets?: Partial<Insets> } = {}) {
  const s = useTableStore.getState();
  let bounds = target.rect;
  if (!bounds) {
    const picked = (name: string) =>
      (!target.prefix && !target.names) || (!!target.prefix && name.startsWith(target.prefix)) || !!target.names?.includes(name);
    const objects = s.history.present.objects.filter((o) => !(o.kind === 'deck' && o.hand) && !o.bagId && picked(o.name));
    const x0 = Math.min(...objects.map((o) => o.position.x));
    const y0 = Math.min(...objects.map((o) => o.position.y));
    const x1 = Math.max(...objects.map((o) => o.position.x + o.width));
    const y1 = Math.max(...objects.map((o) => o.position.y + o.height));
    bounds = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }
  const insets: Insets = { top: 0, right: 0, bottom: 0, left: 0, ...opts.insets };
  const camera = fitBounds(bounds, s.viewport, opts.padding ?? 48, insets);
  if (opts.maxScale && camera.scale > opts.maxScale) {
    const k = opts.maxScale / camera.scale;
    const cx = insets.left + (s.viewport.width - insets.left - insets.right) / 2;
    const cy = insets.top + (s.viewport.height - insets.top - insets.bottom) / 2;
    camera.x = cx - (cx - camera.x) * k;
    camera.y = cy - (cy - camera.y) * k;
    camera.scale = opts.maxScale;
  }
  s.setCamera(camera);
  const host = document.querySelector('.canvas-container')!.getBoundingClientRect();
  return {
    x: host.left + bounds.x * camera.scale + camera.x,
    y: host.top + bounds.y * camera.scale + camera.y,
    width: bounds.width * camera.scale,
    height: bounds.height * camera.scale,
  };
}

/** Re-encodes a PNG screenshot as WebP, at most `maxWidth` pixels wide. */
export async function toWebp(
  pngBase64: string,
  maxWidth: number,
  quality: number,
): Promise<{ base64: string; width: number; height: number }> {
  const img = new Image();
  img.src = `data:image/png;base64,${pngBase64}`;
  await img.decode();
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  let source: CanvasImageSource = img;
  // Halve in steps for a clean downscale.
  while (w / 2 >= maxWidth) {
    const [c, ctx] = canvas(Math.round(w / 2), Math.round(h / 2));
    ctx.drawImage(source, 0, 0, c.width, c.height);
    source = c;
    w = c.width;
    h = c.height;
  }
  const scale = Math.min(1, maxWidth / w);
  const [out, ctx] = canvas(Math.round(w * scale), Math.round(h * scale));
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, out.width, out.height);
  return { base64: out.toDataURL('image/webp', quality).split(',')[1], width: out.width, height: out.height };
}
