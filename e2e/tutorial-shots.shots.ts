/**
 * Generates the tutorial page's screenshots into public/tutorial/ and their sizes into
 * src/features/tutorial/shots.ts. Run with `npm run tutorial:shots` after UI changes the tutorial shows.
 * Scenes are built by src/features/tutorial/shotScenes.ts inside the page.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickObject, objectScreenPos, worldToPage } from './helpers.ts';

type Rect = { x: number; y: number; width: number; height: number };

const OUT_DIR = path.resolve('public/tutorial');
const SIZES_FILE = path.resolve('src/features/tutorial/shots.ts');
const SCENES_URL = '/src/features/tutorial/shotScenes.ts';
const sizes: Record<string, [number, number]> = {};

/** Calls an export of shotScenes.ts in the page. */
function scene<T>(page: Page, fn: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    async ({ url, fn, args }) => {
      const m = await import(/* @vite-ignore */ url);
      return m[fn](...args);
    },
    { url: SCENES_URL, fn, args },
  );
}

function store(page: Page, src: string, arg?: unknown): Promise<unknown> {
  return page.evaluate(
    ({ src, arg }) => {
      const s = (window as unknown as { __tablenoxStore: { getState(): unknown } }).__tablenoxStore.getState();
      return new Function('s', 'arg', `return (${src})(s, arg)`)(s, arg);
    },
    { src, arg },
  );
}

async function box(l: Locator): Promise<Rect> {
  const b = await l.boundingBox();
  if (!b) throw new Error(`No box for ${l}`);
  return b;
}

function union(...rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  };
}

function pad(r: Rect, p: number): Rect {
  return { x: r.x - p, y: r.y - p, width: r.width + 2 * p, height: r.height + 2 * p };
}

/** Yellow highlight rings, optionally numbered, drawn over the page until `unmark`. */
async function mark(page: Page, items: { rect: Rect; n?: number }[]) {
  await page.evaluate((items) => {
    for (const { rect, n } of items) {
      const d = document.createElement('div');
      d.className = 'tut-shot-mark';
      Object.assign(d.style, {
        position: 'fixed',
        left: `${rect.x - 4}px`,
        top: `${rect.y - 4}px`,
        width: `${rect.width + 8}px`,
        height: `${rect.height + 8}px`,
        border: '3px solid #ffcc33',
        borderRadius: '10px',
        boxShadow: '0 0 0 2px rgba(0,0,0,0.45), 0 0 16px rgba(255,204,51,0.55)',
        zIndex: '99999',
        pointerEvents: 'none',
        boxSizing: 'border-box',
      });
      if (n !== undefined) {
        const b = document.createElement('span');
        b.textContent = String(n);
        Object.assign(b.style, {
          position: 'absolute',
          left: '50%',
          top: '100%',
          transform: 'translate(-50%, 6px)',
          width: '24px',
          height: '24px',
          borderRadius: '50%',
          background: '#ffcc33',
          color: '#1b1608',
          font: 'bold 14px/24px system-ui, sans-serif',
          textAlign: 'center',
          boxShadow: '0 1px 4px rgba(0,0,0,0.5)',
        });
        d.appendChild(b);
      }
      document.body.appendChild(d);
    }
  }, items);
}

async function unmark(page: Page) {
  await page.evaluate(() => document.querySelectorAll('.tut-shot-mark').forEach((e) => e.remove()));
}

async function shot(page: Page, name: string, clip?: Rect, maxWidth = 1600) {
  const vp = page.viewportSize()!;
  let c: Rect | undefined;
  if (clip) {
    const x = Math.max(0, Math.round(clip.x));
    const y = Math.max(0, Math.round(clip.y));
    c = {
      x,
      y,
      width: Math.min(vp.width, Math.round(clip.x + clip.width)) - x,
      height: Math.min(vp.height, Math.round(clip.y + clip.height)) - y,
    };
  }
  const png = await page.screenshot({ clip: c, animations: 'disabled', caret: 'hide' });
  const webp = await scene<{ base64: string; width: number; height: number }>(page, 'toWebp', png.toString('base64'), maxWidth, 0.8);
  fs.writeFileSync(path.join(OUT_DIR, `${name}.webp`), Buffer.from(webp.base64, 'base64'));
  sizes[name] = [webp.width, webp.height];
}

async function openGame(page: Page, mode: 'edit' | 'play', id: string) {
  await page.goto(`/#/${mode}/${id}`);
  await expect(page.getByTestId('table-canvas')).toBeVisible();
  await page.waitForTimeout(600);
}

/** Screen space the HUD and the hand panel cover, as frame() insets. */
async function hudInsets(page: Page) {
  const vp = page.viewportSize()!;
  const top = await box(page.locator('.hud-top'));
  const tools = await box(page.locator('.hud-tools'));
  const handPanel = page.getByTestId('hand-panel');
  const hand = (await handPanel.count()) ? await handPanel.boundingBox() : null;
  return { top: top.y + top.height, left: tools.x + tools.width, bottom: hand ? vp.height - hand.y : 0 };
}

async function settle(page: Page) {
  // Images decode and Konva redraws.
  await page.waitForTimeout(500);
}

test('tutorial screenshots', async ({ page }) => {
  test.setTimeout(300_000);
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('tablenox.ui', JSON.stringify({ palettePinned: false }));
    localStorage.setItem('tablenox.storageNoticeDismissed', '1');
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase('tablenox');
        req.onsuccess = req.onerror = req.onblocked = () => resolve();
      }),
  );
  await page.reload();

  const sample = await scene<{ gameId: string }>(page, 'buildSample');
  const gallery = await scene<{ gameId: string }>(page, 'buildGallery');
  const harvest = await scene<{ gameId: string; ids: Record<string, string> }>(page, 'buildHarvest');

  // Hero: the finished demo in Play mode.
  await openGame(page, 'play', harvest.gameId);
  await scene(page, 'frame', {}, { padding: 20, insets: await hudInsets(page) });
  await settle(page);
  await shot(page, 'hero');

  // Cards in play: the deck's menu next to the supply.
  const insets = await hudInsets(page);
  const supply = await scene<Rect>(
    page,
    'frame',
    { names: ['Draw deck', 'Discard', 'Coins', 'Wood', 'Stone', 'Die 1', 'Die 2', 'Seeds', 'Round'] },
    {
      padding: 60,
      maxScale: 1.1,
      insets: { ...insets, left: insets.left + 40, right: 260 },
    },
  );
  await settle(page);
  const deckAt = await objectScreenPos(page, 'Draw deck');
  await page.mouse.click(deckAt.x, deckAt.y, { button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await shot(page, 'deck-menu', pad(union(supply, await box(menu)), 24));
  await page.keyboard.press('Escape');

  // Market row just above the hand.
  const handBox = await box(page.getByTestId('hand-panel'));
  const vp = page.viewportSize()!;
  const market = await scene<Rect>(
    page,
    'frame',
    { names: ['Market'] },
    {
      padding: 24,
      maxScale: 1,
      insets: { ...insets, top: handBox.y - 300, bottom: vp.height - handBox.y },
    },
  );
  await settle(page);
  await shot(page, 'market-hand', pad(union(market, handBox), 20));

  // Edit mode: the screen's parts, numbered (hand folded away).
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await store(page, '(s) => s.setUi({ handOpen: false })');
  await scene(page, 'frame', {}, { padding: 20, insets: await hudInsets(page) });
  await settle(page);
  const top = await box(page.locator('.hud-top'));
  const tools = await box(page.locator('.hud-tools'));
  await mark(page, [
    { rect: await box(page.getByRole('button', { name: 'Back to library' })), n: 1 },
    { rect: await box(page.getByRole('group', { name: 'Mode' })), n: 2 },
    { rect: union(await box(page.getByRole('button', { name: /^Undo/ })), await box(page.getByRole('button', { name: /^Redo/ }))), n: 3 },
    { rect: await box(page.getByRole('button', { name: 'Add object' })), n: 4 },
    { rect: await box(page.getByRole('button', { name: 'Properties panel' })), n: 5 },
    { rect: await box(page.getByRole('button', { name: 'More', exact: true })), n: 6 },
    { rect: tools, n: 7 },
  ]);
  await shot(page, 'screen', { x: 0, y: 0, width: Math.max(top.x + top.width, 760) + 24, height: tools.y + tools.height + 40 });
  await unmark(page);

  // The object palette.
  await page.getByRole('button', { name: 'Add object' }).click();
  const palette = page.getByTestId('object-palette');
  await expect(palette).toBeVisible();
  await mark(page, [{ rect: await box(page.getByRole('button', { name: 'Add object' })) }]);
  await shot(page, 'palette', pad(union(top, await box(palette)), 16));
  await unmark(page);
  await page.keyboard.press('Escape');

  // A selected die: handles, action bar and properties panel.
  await store(page, '(s) => s.setUi({ inspectorOpen: true })');
  await scene(
    page,
    'frame',
    { names: ['Draw deck', 'Discard', 'Coins', 'Wood', 'Stone', 'Die 1', 'Die 2', 'Round', 'Seeds', 'New round'] },
    { padding: 40, maxScale: 1.3, insets: { ...(await hudInsets(page)), right: 360 } },
  );
  await settle(page);
  await clickObject(page, 'Die 1');
  await expect(page.locator('.selection-bar')).toBeVisible();
  await settle(page);
  await mark(page, [
    { rect: await box(page.locator('.selection-bar')) },
    { rect: await box(page.locator('aside[aria-label="Properties"]')) },
  ]);
  await shot(page, 'edit-select');
  await unmark(page);

  // A holder's card list.
  await store(page, '(s, id) => s.select(id)', harvest.ids.deck);
  const props = page.locator('aside[aria-label="Properties"]');
  const fronts = props.getByRole('group', { name: 'Fronts' });
  await expect(fronts).toBeVisible();
  const showList = props.getByRole('button', { name: 'Show card list' });
  if (await showList.count()) await showList.click();
  await fronts.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await settle(page);
  const propsBox = await box(props);
  const frontsBox = await box(fronts);
  await mark(page, [
    {
      rect: union(
        await box(fronts.getByText('Add cards from images')),
        await box(fronts.getByRole('button', { name: /Cut cards from a sheet/ })),
      ),
    },
  ]);
  await shot(page, 'card-list', { x: propsBox.x, y: frontsBox.y - 50, width: propsBox.width, height: 560 });
  await unmark(page);

  // Cut cards from a sheet.
  await fronts.getByRole('button', { name: /Cut cards from a sheet/ }).click();
  const sheet = Buffer.from(await scene<string>(page, 'sheetPngBase64'), 'base64');
  await page.getByTestId('sheet-front-input').setInputFiles({ name: 'print-and-play.png', mimeType: 'image/png', buffer: sheet });
  const dialog = page.getByRole('dialog', { name: 'Cut cards from a sheet' });
  for (const [label, value] of [
    ['Columns', '3'],
    ['Rows', '2'],
    ['Number of cards', '6'],
  ]) {
    const field = dialog.getByLabel(label, { exact: true }).first();
    await field.fill(value);
    await field.blur();
  }
  await expect(dialog.getByRole('button', { name: 'Add 6 cards' })).toBeVisible();
  await settle(page);
  await shot(page, 'cut-sheet', pad(await box(dialog), 8));
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // An automation button's steps.
  await store(page, '(s) => s.select(null)');
  await store(page, '(s, id) => s.openAutomations(id)', harvest.ids.button);
  const drawer = page.locator('aside.automation-drawer');
  await expect(drawer).toBeVisible();
  await settle(page);
  const drawerBox = await box(drawer);
  const run = await box(drawer.getByRole('button', { name: /Run \(test\)/ }));
  await shot(page, 'automation', { x: drawerBox.x, y: drawerBox.y, width: drawerBox.width, height: run.y + run.height + 6 - drawerBox.y });
  await store(page, '(s) => s.openAutomations(null)');

  // Export from the More menu.
  await page.getByRole('button', { name: 'More', exact: true }).click();
  const moreMenu = page.locator('.menu-list');
  await expect(moreMenu).toBeVisible();
  await mark(page, [{ rect: await box(page.getByRole('menuitem', { name: /Export game/ })) }]);
  await shot(page, 'export', pad(union(await box(page.getByRole('button', { name: 'More', exact: true })), await box(moreMenu)), 16));
  await unmark(page);
  await page.keyboard.press('Escape');
  // The library thumbnail is taken from the view when leaving the game.
  await store(page, '(s) => s.setUi({ inspectorOpen: false, handOpen: true })');
  await scene(page, 'frame', {}, { padding: 20, insets: await hudInsets(page) });
  await settle(page);

  // Pieces, dice and trackers, without the HUD.
  await openGame(page, 'play', gallery.gameId);
  await store(page, '(s) => s.setUi({ uiHidden: true })');
  for (const [target, name] of [
    [{ prefix: 'tok:' }, 'tokens'],
    [{ prefix: 'die:' }, 'dice'],
    [{ prefix: 'trk:', names: ['Tiles'] }, 'trackers'],
  ] as const) {
    const r = await scene<Rect>(page, 'frame', target, { padding: 60, maxScale: 1.5 });
    await settle(page);
    await shot(page, name, pad(r, 30), 1400);
  }
  await scene(page, 'frame', {}, { padding: 40 });
  await settle(page);
  await store(page, '(s) => s.setUi({ uiHidden: false })');

  // Roll & write: stamps and a pen line on the sample sheet.
  await openGame(page, 'play', sample.gameId);
  const sheetRect = { x: -450, y: -600, width: 900, height: 690 };
  const sheetInsets = await hudInsets(page);
  const sheetBox = await scene<Rect>(
    page,
    'frame',
    { rect: sheetRect },
    { padding: 16, insets: { ...sheetInsets, left: sheetInsets.left + 230 } },
  );
  await settle(page);
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'Stamp: Cross' }).click();
  const boxCentre = (row: number, i: number) => worldToPage(page, -450 + 58 + i * 72 + 32, -600 + 190 + row * 130 + 32);
  for (const [row, i] of [
    [0, 0],
    [0, 1],
    [0, 3],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 1],
    [2, 2],
    [2, 4],
  ]) {
    const p = await boxCentre(row, i);
    await page.mouse.click(p.x, p.y);
  }
  await page.keyboard.press('p');
  const a = await boxCentre(3, 0);
  const b = await boxCentre(3, 3);
  await page.mouse.move(a.x - 20, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y, { steps: 12 });
  await page.mouse.up();
  await page.keyboard.press('m');
  await settle(page);
  const options = await box(page.locator('.tool-options'));
  await shot(page, 'roll-write', pad(union(sheetBox, await box(page.locator('.hud-tools')), options), 12));
  await page.keyboard.press('v');

  // The library, with the games' thumbnails (taken when leaving them).
  await page.goto('/#/');
  await expect(page.getByTestId('game-card')).toHaveCount(3);
  await settle(page);
  await mark(page, [{ rect: await box(page.getByRole('button', { name: 'New game' })) }]);
  const cards = page.getByTestId('game-card');
  await shot(
    page,
    'library',
    pad(union(await box(page.locator('.library-header')), await box(cards.first()), await box(cards.nth(2))), 20),
  );
  await unmark(page);

  const lines = Object.entries(sizes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, [w, h]]) => `  '${name}': [${w}, ${h}],`);
  fs.writeFileSync(
    SIZES_FILE,
    `// Generated by \`npm run tutorial:shots\` (e2e/tutorial-shots.shots.ts): the size of each image in public/tutorial/.\nexport const SHOT_SIZES: Record<string, [number, number]> = {\n${lines.join('\n')}\n};\n`,
  );
});
