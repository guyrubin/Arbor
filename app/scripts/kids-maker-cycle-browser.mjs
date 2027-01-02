/** Real-input acceptance for the twelve makers and three remaining curated
 * activities. The five replacement adventures have their own two-session gate.
 * Two completions and an active exit per EN/HE phone/desktop cell.
 * Keyboard alternatives are deliberately exercised on canvas toys, alongside
 * touch/mouse on their visible docks. No engine/React state or completion seam. */
import assert from 'node:assert/strict';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { RELEASE_VIEWPORTS, DEVICE_VIEWPORTS } from './capture/release-config.mjs';
import { installGameCycleAudioProbe, verifyStudioResultScene } from './kids-game-cycle-browser.mjs';
import { bounceDragOffset, readPaintedBounceBall } from './kids-maker-bounce-vision.mjs';

export const GAMES = [
  { id: 'mend-bowl', world: 'studio', creation: 'bowl' },
  { id: 'stitch-garden', world: 'studio', creation: 'textile' },
  { id: 'bottle-lab', world: 'studio', creation: 'bottle' },
  { id: 'paper-boat', world: 'stories' },
  { id: 'clay-theatre', world: 'stories' },
  { id: 'crank-works', world: 'playbank' },
  { id: 'windup-race', world: 'playbank' },
  { id: 'season-dial', world: 'playbank' },
  { id: 'ice-age-friend', world: 'playbank' },
  { id: 'tiny-builders', world: 'playbank' },
  { id: 'fox-trail', world: 'playbank' },
  { id: 'maker-desk', world: 'studio' },
  { id: 'feelings-forest', world: 'feelings' },
  { id: 'calm-builder', world: 'feelings', creation: 'corner' },
  { id: 'sneak', world: 'playbank', selector: '[data-sneak-stage]' },
];

/** B-KID-174: the seven named maker stages need real 390px phone evidence,
 * not inference from the 375px release cell. Uses the canonical device boxes,
 * synthetic profiles and the same genuine complete-play/replay/exit driver.
 * No child likeness, physical iPhone, editorial or live-family proof. */
export function makerStage390Scope() {
  const gameIds = ['ice-age-friend', 'fox-trail', 'windup-race', 'tiny-builders', 'stitch-garden', 'paper-boat', 'season-dial'];
  const viewports = DEVICE_VIEWPORTS.filter(viewport => viewport.id.startsWith('safari-'));
  assert.equal(viewports.length, 2, 'B-KID-174 requires both canonical Safari EN/HE cells');
  assert.deepEqual(viewports.map(viewport => viewport.lang), ['en', 'he'], 'Both approved languages are operated');
  assert.equal(makerCycleGames(gameIds).length, 7, 'All seven source-listed stages have a real-input driver');
  return { gameIds, viewports };
}

/** Only an explicit diagnostic call may narrow the complete release matrix. */
export function makerCycleGames(gameIds) {
  assert.equal(GAMES.length, 15, 'The full maker/activity gate contains fifteen games');
  assert.equal(RELEASE_VIEWPORTS.length, 4, 'The release gate covers EN/HE phone and desktop');
  if (gameIds === undefined) return [...GAMES];
  assert.ok(Array.isArray(gameIds) && gameIds.length > 0, 'An explicit game filter must be a non-empty array');
  assert.equal(new Set(gameIds).size, gameIds.length, 'An explicit game filter must not repeat a game');
  for (const id of gameIds) assert.ok(typeof id === 'string' && GAMES.some(game => game.id === id), `Unknown maker-cycle game: ${String(id)}`);
  return GAMES.filter(game => gameIds.includes(game.id));
}

/** Pause only after lazy content mounts. Freeze wall time for the handshake:
 * a busy browser can otherwise advance beyond a timestamp read one call ago. */
export async function pauseMakerClock(page) {
  const time = new Date(await page.evaluate(() => Date.now()));
  await page.clock.setFixedTime(time);
  await page.clock.pauseAt(time);
  await page.clock.setSystemTime(time);
}

/** Native RAF is required for Ice Age's adaptive detail and for the canvas
 * games whose bitmap can be cleared by Chromium's full-page capture resize. */
export function nativeMakerScene(gameId) {
  return {
    'ice-age-friend': { opening: '[data-adventure="ice-age-friend"][data-iaf-phase="play"][data-iaf-step="frost"]' },
    'crank-works': { opening: '.ck-world[data-crank-phase="playing"]', canvas: '.ck-canvas' },
    'bottle-lab': { opening: '[data-adventure="bottle-lab"][data-act="shape"]', canvas: '[data-bl-canvas]' },
  }[gameId] ?? null;
}

/** Wind-up Racer and Tiny Structures draw live 2D canvases while the other
 * controlled-clock maker flows fast-forward. A paused RAF and Chromium's
 * full-page resize can produce an empty PNG even when input/completion pass.
 * Require actual painted pixels with RAF running for visible screenshots. */
export function controlledCanvasCapture(gameId) {
  return { 'windup-race': '.wr-canvas', 'tiny-builders': '[data-tiny-canvas]' }[gameId] ?? null;
}

/** KS3-I B7: the authored PlayOpening waits for the child's tap, like every
 *  Studio opening (no auto-advance timer), so the cycle presses its one real
 *  "Tap to begin" control, then observes the authored first phase. Returns
 *  whether the opening was pressed. */
export async function waitForNativeMakerOpening(page, gameId, press = locator => locator.click()) {
  const scene = nativeMakerScene(gameId); assert.ok(scene, 'This maker uses an authored native opening');
  const skip = page.locator('[data-play-skip]');
  await page.locator(`${scene.opening}, [data-play-skip]`).first().waitFor({ state: 'visible', timeout: 6000 });
  const pressed = await skip.count() > 0;
  if (pressed) await press(skip.first());
  await page.locator(scene.opening).waitFor({ state: 'visible', timeout: 6000 });
  assert.equal(await skip.count(), 0, 'The authored maker opening has ended');
  if (gameId === 'ice-age-friend') assert.equal(await page.locator('.iaf-album li').count(), 0, 'The fresh Ice Age trip has no prior observations');
  return pressed;
}

/** Inspect only a detached pixel copy, never the game's existing context.
 * The full-page diagnostic measured 4096 painted samples before capture and
 * zero after same-size backing writes with paused RAF; native RAF kept paint. */
export function readMakerCanvasPaint(selector) {
  const canvas = document.querySelector(selector);
  if (!canvas) return { mounted: false };
  const box = canvas.getBoundingClientRect(), ancestors = []; let opacity = 1, visible = true;
  for (let node = canvas; node; node = node.parentElement) {
    const style = getComputedStyle(node); opacity *= Number(style.opacity);
    if (style.display === 'none' || style.visibility !== 'visible') visible = false;
    ancestors.push({ tag: node.tagName, class: node.className, opacity: style.opacity, display: style.display, visibility: style.visibility });
  }
  const copy = document.createElement('canvas'); copy.width = 64; copy.height = 64;
  const context = copy.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Read-only canvas paint inspection is unavailable');
  if (canvas.width > 0 && canvas.height > 0) context.drawImage(canvas, 0, 0, 64, 64);
  const pixels = context.getImageData(0, 0, 64, 64).data, colours = new Map(); let nontransparent = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3]) nontransparent++;
    const colour = `${pixels[i]},${pixels[i + 1]},${pixels[i + 2]},${pixels[i + 3]}`;
    colours.set(colour, (colours.get(colour) ?? 0) + 1);
  }
  return { mounted: true, width: canvas.width, height: canvas.height,
    box: { x: box.x, y: box.y, width: box.width, height: box.height }, opacity, visible, ancestors,
    samplePixels: 4096, nontransparent, uniqueColours: colours.size, commonColours: [...colours].sort((a, b) => b[1] - a[1]).slice(0, 5) };
}

export function hasMakerCanvasPaint(probe) {
  return probe.mounted && probe.width > 0 && probe.height > 0 && probe.box.width > 0 && probe.box.height > 0
    && probe.visible && probe.opacity >= 0.99 && probe.nontransparent > 3000 && probe.uniqueColours > 128;
}

export async function waitForMakerCanvasPaint(page, selector, evidence) {
  for (let waitedMs = 0; waitedMs <= 4000; waitedMs += 50) {
    const probe = await page.evaluate(readMakerCanvasPaint, selector);
    evidence.push({ waitedMs, ...probe });
    if (hasMakerCanvasPaint(probe)) return waitedMs;
    if (waitedMs < 4000) await page.waitForTimeout(50);
  }
  assert.fail(`${selector} did not paint a visible scene within 4000ms of real waiting`);
}

/** Lazy kept-object previews need running time. A native maker must remain
 * native through this boundary too, including its following replay. */
export async function withMakerPreviewTime(page, nativeClock, inspect) {
  if (nativeClock) return inspect();
  await page.clock.resume();
  try { return await inspect(); }
  finally { await pauseMakerClock(page); }
}

/** The one polish action arms autoRub; even reduced motion publishes its
 * finish on a later native RAF. Observe that response without toggling again. */
export async function waitForBottleFinish(readState, advance, previous, observations) {
  assert.ok(['gloss', 'frost'].includes(previous), 'Polishing starts from an actual bottle finish');
  const expected = previous === 'gloss' ? 'frost' : 'gloss', started = Date.now();
  let waitedMs = 0;
  while (waitedMs <= 2000) {
    const state = await readState() ?? {}, elapsedMs = Date.now() - started;
    observations.push({ waitedMs, elapsedMs, act: state.act ?? null, finish: state.finish ?? null });
    if (elapsedMs <= 2000 && state.act === 'colour' && state.finish === expected) return { waitedMs, elapsedMs, finish: state.finish };
    if (elapsedMs >= 2000 || waitedMs === 2000) break;
    const duration = Math.min(100, 2000 - elapsedMs, 2000 - waitedMs);
    await advance(duration); waitedMs += duration;
  }
  assert.fail('Polishing did not change the actual finish in the colour chapter within 2000ms');
}

/** One coherent DOM observation, including the real action for the next
 * chapter. No renderer state or synthetic completion is consulted. */
export function readCrankJointState() {
  const root = document.querySelector('[data-adventure="crank-works"]'), world = root?.querySelector('.ck-world');
  const button = root?.querySelector('button[data-crank-place]');
  let visible = false, opacity = 1;
  if (button) {
    const box = button.getBoundingClientRect(); visible = box.width > 0 && box.height > 0;
    for (let node = button; node; node = node.parentElement) {
      const style = getComputedStyle(node); opacity *= Number(style.opacity);
      if (style.display === 'none' || style.visibility !== 'visible') visible = false;
    }
  }
  return { phase: world?.getAttribute('data-crank-phase') ?? null,
    chapter: world?.getAttribute('data-crank-chapter') ?? null, step: world?.getAttribute('data-crank-step') ?? null,
    nextAction: button ? { label: (button.textContent ?? '').trim(), visible: visible && opacity >= 0.99,
      enabled: !button.disabled && button.getAttribute('aria-disabled') !== 'true' } : null };
}

/** AnchorCheck runs once: 1.5s setup plus a full turn at 2.3rad/s, then its
 * authored `tested` event removes Test. Repeated clicks race that removal.
 * Observe the next chapter within the existing 12s action bound instead. */
export async function testCrankJointOnce(pressTest, readState, advance, observations) {
  await pressTest();
  const started = Date.now(); let waitedMs = 0;
  while (waitedMs <= 12000) {
    const state = await readState() ?? {}, elapsedMs = Date.now() - started;
    const sample = { waitedMs, elapsedMs, phase: state.phase ?? null, chapter: state.chapter ?? null,
      step: state.step ?? null, nextAction: state.nextAction ?? null };
    observations.push(sample);
    if (elapsedMs <= 12000 && sample.phase === 'playing' && sample.chapter === 'flowerCh' && sample.step === 'pickUp'
      && sample.nextAction?.visible === true && sample.nextAction.enabled === true && sample.nextAction.label?.trim()) return sample;
    if (elapsedMs >= 12000 || waitedMs === 12000) break;
    const duration = Math.min(250, 12000 - elapsedMs, 12000 - waitedMs);
    await advance(duration); waitedMs += duration;
  }
  assert.fail('The single joint test did not reach the authored flower pickup and its visible enabled action within 12000ms');
}

/** Native time can finish a short chapter between loop reads. The caller
 * supplies only this first cycle's actual DOM observations, before replay. */
export function iceAgeCycleSteps(loopSteps, trace) {
  const steps = new Set(loopSteps);
  for (const state of trace) if (state.adventure === 'ice-age-friend' && state.iafPhase === 'play' && state.iafStep) steps.add(state.iafStep);
  for (const step of ['frost', 'hello', 'trace', 'brush', 'feed', 'part', 'scout', 'walk', 'low']) assert.ok(steps.has(step), `Played mammoth ${step}`);
  return [...steps];
}

// The previous chapter can leave the bed soaked or the sky completely clear.
// Seven gathers cover even a fully blown-out sky. For autumn, clear it first,
// then gather three times to get soft light. Never reset the simulated weather.
const SEASONS = {
  springShower: { season: 0, taps: 7 },
  summerSun: { season: 1, taps: 7, sunshine: true },
  mildDay: { season: 2, clear: true, taps: 3 },
  winterRest: { season: 3, taps: 0 },
  warmDrink: { season: 1, taps: 7 },
  dryBask: { season: 1, clear: true, taps: 0 },
};

// Keep a real pointer down across successive game signals. A fixed-length
// tap cannot test a child letting go on Freeze or at the end of a jump.
async function startHold(h, locator, code) {
  if (!h.phone) {
    await locator.focus();
    await h.page.keyboard.down(code);
    return () => h.page.keyboard.up(code);
  }
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'Hold control is visible');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const cdp = await h.page.context().newCDPSession(h.page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  } catch (error) {
    await cdp.detach();
    throw error;
  }
  h.inputs.held++;
  return async () => {
    try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    finally { await cdp.detach(); }
  };
}

/** The authored real-input finish of one maker or curated activity (exported for the
 *  Kids Studio 3.0 room path, kids-studio3-browser part 8). */
export async function play(h, game) {
  const { page, press, key, advance, until, exists, attrs, snapshot, hold } = h;
  const root = h.root;
  const done = () => exists('[data-studio-phase="result"]');
  const opening = page.locator('[data-play-skip]');
  h.metrics.openingPressed = false;
  if (nativeMakerScene(game.id)) {
    h.metrics.openingPressed = await waitForNativeMakerOpening(page, game.id, press);
    h.metrics.openingMode = h.metrics.openingPressed ? 'real-button' : 'already-open';
  } else {
    h.metrics.openingPressed = await opening.count() > 0;
    if (h.metrics.openingPressed) await press(opening);
    h.metrics.openingMode = h.metrics.openingPressed ? 'real-button' : 'already-open';
  }
  await advance(300);
  const currentLabels = await page.locator('.play-quest__step[data-state="now"] .play-quest__label').evaluateAll(nodes => nodes.map(node => { const box = node.getBoundingClientRect(); return { text: node.textContent?.trim(), width: box.width, height: box.height, display: getComputedStyle(node).display }; }));
  for (const label of currentLabels) assert.ok(label.text && label.width > 0 && label.height > 0 && label.display !== 'none', 'The current maker chapter stays readable on this viewport');
  h.metrics.currentChapterLabels = currentLabels;

  if (game.id === 'mend-bowl') {
    await until(() => exists('[data-mend-ready]'), 6000, 'Choose glaze');
    await press(page.locator('[data-glaze]').last());
    await press(page.locator('[data-mend-ready]'));
    await until(async () => (await attrs()).phase === 'fit', 8000, 'Bowl pieces land');
    const pieces = await page.locator('[data-piece]').evaluateAll(nodes => nodes.map(n => n.dataset.piece));
    assert.ok(pieces.length >= 3, 'The broken bowl has real pieces');
    for (const id of pieces) {
      await key(page.locator(`[data-piece="${id}"]`), 'Enter');
      await key(page.locator(`[data-place="${id}"]`), 'Enter');
      for (let turn = 0; turn < 12; turn++) {
        if (await page.locator(`[data-piece="${id}"]`).getAttribute('data-placed') === 'true') break;
        await press(page.locator('[data-turn][data-cue]')); await advance(450);
      }
      assert.equal(await page.locator(`[data-piece="${id}"]`).getAttribute('data-placed'), 'true', `Piece ${id} fits its bowl`);
    }
    await until(async () => (await attrs()).phase === 'gold', 8000, 'Gold repair');
    await snapshot('mended');
    const seams = await page.locator('[data-seam]').count();
    for (let i = 0; i < seams; i++) { await key(page.locator('[data-seam]').nth(i), 'Enter'); await advance(1200); }
    await until(done, 30000, 'Mended bowl finish');
    return { pieces: pieces.length, sealedSeams: seams };
  }

  if (game.id === 'stitch-garden') {
    let planted = 0, pulls = 0;
    for (let i = 0; i < 100 && !await done(); i++) {
      if (await exists('[data-sg-sew]')) {
        const needle = page.locator('[data-sg-sew]');
        if (h.phone) await press(needle); else await key(needle, 'Enter');
        pulls++; await advance(1100);
      }
      else if (await exists('[data-sg-finish]')) { await snapshot('created'); await press(page.locator('[data-sg-finish]')); await until(done, 30000, 'Held-up embroidery'); }
      else if (await exists('[data-sg-spot]')) { await press(page.locator('[data-sg-spot]').first()); planted++; await advance(400); }
      else await advance(500);
    }
    assert.ok(planted >= 4 && pulls >= 4, 'The first flower and the three-flower row were actually sewn');
    assert.ok(await done(), 'Embroidery reaches Studio result');
    return { planted, pulls };
  }

  if (game.id === 'bottle-lab') {
    const chapters = [], decisions = {};
    for (let i = 0; i < 70 && !await done(); i++) {
      const state = await attrs(), act = state.act;
      if (['shape', 'colour', 'dress'].includes(act) && !chapters.includes(act)) {
        chapters.push(act);
        if (act === 'shape') {
          await key(page.locator('[data-bl-glass]'), 'Enter');
          assert.notEqual((await attrs()).shape, state.shape, 'The glass gesture changes the actual bottle shape');
        }
        if (act === 'colour') {
          const disc = page.locator(`[data-bl-disc]:not([data-bl-disc="${state.tint}"])`).last();
          const tint = await disc.getAttribute('data-bl-disc');
          await key(disc, 'Enter');
          assert.equal((await attrs()).tint, tint, 'The chosen tint reaches the actual bottle');
          await key(page.locator('[data-bl-aya]'), 'Enter');
          const polishing = { previous: state.finish, samples: [] };
          h.metrics.polishing = polishing;
          Object.assign(polishing, await waitForBottleFinish(attrs, advance, state.finish, polishing.samples));
          assert.notEqual((await attrs()).finish, state.finish, 'Polishing changes the actual finish');
        }
        if (act === 'dress') {
          await key(page.locator('[data-bl-art]').first(), 'Enter');
          await press(page.locator('[data-bl-turn="right"]'));
          await key(page.locator('[data-bl-art]').last(), 'Enter');
          assert.ok(Number((await attrs()).stickers) >= 2, 'Both chosen stickers reach the actual bottle');
        }
        await advance(1600);
        // The product intentionally also offers Next after a patient nine
        // seconds. This gate must prove successful making, before that escape.
        assert.ok(await exists(`[data-bl-next="${act}"]`), 'Actual making unlocks the chapter action before the patient-wait fallback');
      } else if (await exists('[data-bl-next]')) {
        Object.assign(decisions, await attrs()); await snapshot(act); await press(page.locator('[data-bl-next]'));
      } else if (await exists('[data-bl-keep]')) { await press(page.locator('[data-bl-keep]')); }
      else await advance(750);
    }
    assert.deepEqual(chapters, ['shape', 'colour', 'dress']);
    assert.ok(await done(), 'Designed bottle reaches Studio result');
    return { chapters, shape: decisions.shape, tint: decisions.tint, stickers: decisions.stickers };
  }

  if (game.id === 'paper-boat') {
    const wheel = page.locator('[data-pb-wheel]');
    const steer = async lane => {
      await key(wheel, 'Home');
      const sign = (lane - 1) * (h.lang === 'he' ? -1 : 1);
      for (let i = 0; i < Math.abs(sign) * 2; i++) await key(wheel, sign > 0 ? 'ArrowRight' : 'ArrowLeft');
    };
    await until(() => exists('[data-pb-boat-button]'), 10000, 'Open river book');
    await key(page.locator('[data-pb-boat-button]'), 'Enter');
    await until(() => exists('[data-pb-turn="next"]'), 50000, 'Boat crosses the rock stream');
    await press(page.locator('[data-pb-turn="next"]'));
    await until(async () => (await attrs()).settled === 'true' && (await attrs()).spread === '1', 8000, 'Lantern spread settles');
    const course = (await root.getAttribute('data-pb-course')).split(',').map(Number);
    assert.equal(course.length, 3, 'Three visible lantern gates');
    for (let i = 0; i < course.length; i++) {
      await steer(course[i]);
      await until(async () => Number((await attrs()).pbLanterns) >= i + 1, 22000, `Lantern gate ${i + 1}`);
    }
    await until(() => exists('[data-pb-turn="next"]'), 15000, 'Lantern river complete');
    await snapshot('lanterns'); await press(page.locator('[data-pb-turn="next"]'));
    await until(async () => (await attrs()).settled === 'true' && (await attrs()).spread === '2', 8000, 'Storm spread settles');
    await steer(1);
    await hold(page.locator('[data-pb-wheel-disc]'), 9000);
    assert.equal((await attrs()).pbCalm, 'true', 'Holding the wheel steadies the storm');
    await until(() => exists('[data-pb-turn="next"]'), 15000, 'Calm storm complete');
    await press(page.locator('[data-pb-turn="next"]'));
    await until(async () => (await attrs()).settled === 'true' && (await attrs()).spread === '3', 8000, 'Harbour spread settles');
    await steer(0);
    await until(() => exists('[data-pb-turn="end"]'), 30000, 'Boat docks and returns Home');
    await snapshot('harbour'); await press(page.locator('[data-pb-turn="end"]'));
    await until(done, 12000, 'River book closes');
    return { spreads: 4, lanternGates: course.length, stormSteadied: true, docked: true };
  }

  if (game.id === 'clay-theatre') {
    await until(() => exists('[data-can]'), 6000, 'Film cans');
    await press(page.locator('[data-can]').first()); await advance(700);
    await press(page.locator('[data-lump]').first()); await advance(700);
    await press(page.locator('[data-lump][data-used="false"]').first()); await advance(700);
    for (let i = 0; i < 12 && !await exists('[data-next="animate"]'); i++) {
      const pulls = page.locator('[data-pull][data-cue="true"]');
      if (await pulls.count()) await key(pulls.first(), 'Enter'); else await key(page.locator('[data-pull]').nth(i % await page.locator('[data-pull]').count()), 'Enter');
      await advance(800);
    }
    await until(() => exists('[data-next="animate"]'), 10000, 'Clay character wakes');
    await snapshot('shaped'); await press(page.locator('[data-next="animate"]'));
    let shots = 0;
    for (; shots < 16 && !await exists('[data-next="direct"]'); shots++) {
      await key(page.locator('[data-hero]'), shots % 2 ? 'Shift+ArrowRight' : 'Shift+ArrowLeft');
      await press(page.locator('[data-lens]')); await advance(500);
    }
    assert.ok(shots >= 4, 'The film contains multiple child-positioned frames');
    await press(page.locator('[data-next="direct"]')); await advance(500);
    await press(page.locator('button[data-gel]').last()); await press(page.locator('button[data-tune]').last()); await press(page.locator('[data-friend]'));
    await snapshot('directed'); await press(page.locator('[data-next="premiere"]'));
    await advance(3000); await snapshot('premiere');
    await until(done, 60000, 'Unskipped clay premiere');
    return { shots, lightChosen: true, tuneChosen: true, friendPlaced: true, premiereSkipped: false };
  }

  if (game.id === 'crank-works') {
    const steps = new Set(); let turns = 0, looks = 0, joints = 0;
    const crankStep = () => page.evaluate(() => document.querySelector('.ck-world')?.getAttribute('data-crank-step') ?? null);
    // The game runs on its own clock: with reduced motion the last turn can finish the finale and mount the result
    // between reading the step and tapping. A tap only counts as failed if the game is still on that step.
    const pressOn = async (selector, step) => {
      try { await press(page.locator(selector)); return true; }
      catch (error) { if (await done() || await crankStep() !== step) return false; throw error; }
    };
    for (let i = 0; i < 200 && !await done(); i++) {
      const step = await crankStep(); steps.add(step);
      if (step === 'turnIt') { if (await pressOn('[data-crank-turn]', step)) turns++; await advance(600); }
      else if (step === 'lookIn') { if (await pressOn('[data-crank-look]', step)) looks++; await advance(3400); }
      else if (step === 'pickUp') { await pressOn('[data-crank-place]', step); await advance(1600); }
      else if (step === 'testJoint') {
        assert.equal(joints, 0, 'The joint test starts once in the authored first chapter');
        const observations = []; h.metrics.jointTest = { observations };
        Object.assign(h.metrics.jointTest, await testCrankJointOnce(() => press(page.locator('[data-crank-test]')),
          () => page.evaluate(readCrankJointState), advance, observations));
        joints++;
      }
      else await advance(1000);
      if (i === 14) await snapshot('mechanism');
    }
    assert.ok(await done(), 'Crank mechanism reaches its big show and result');
    for (const step of ['turnIt', 'lookIn', 'pickUp', 'testJoint']) assert.ok(steps.has(step), `Played ${step}`);
    return { steps: [...steps], turns, looks, joints };
  }

  if (game.id === 'feelings-forest') {
    const actions = [];
    for (let round = 0; round < 3; round++) {
      const choices = page.locator('[data-feeling]');
      // The authored face and its named choices are visible. A different
      // interpretation offers gentle feedback; try each named face until heard.
      for (let i = 0; i < await choices.count(); i++) {
        await press(choices.nth(i));
        if (await exists('.forest-choices--support')) break;
      }
      await press(page.locator('.forest-choices--support button').nth(round));
      actions.push(await page.locator('.forest-stage').getAttribute('data-action'));
      await snapshot(`support-${round + 1}`);
      await press(page.locator('.adventure-go'));
    }
    await until(done, 5000, 'Three forest stories complete');
    assert.deepEqual(actions, ['together', 'space', 'help']);
    return { stories: 3, actions };
  }

  if (game.id === 'calm-builder') {
    // KS3 E2: the Game Cut corner. One tap on a tray picture hops it into the
    // next free spot; the scene and light buttons each step on by one.
    const corner = async () => ({
      scene: await page.locator('[data-cc-scene]').getAttribute('data-cc-scene'),
      light: await page.locator('[data-cc-light]').getAttribute('data-cc-light'),
    });
    const initial = await corner();
    assert.equal(await page.locator('[data-cc-spot][data-filled="true"]').count(), 0);
    await press(page.locator('[data-cc-scene]'));
    await press(page.locator('[data-cc-light]'));
    for (let i = 0; i < 3; i++) await press(page.locator('[data-cc-pick]').nth(i));
    const placed = await page.locator('[data-cc-spot][data-filled="true"]').count();
    assert.equal(placed, 3);
    const current = await corner();
    assert.ok(initial.scene && initial.light && current.scene && current.light);
    assert.notEqual(current.scene, initial.scene);
    assert.notEqual(current.light, initial.light);
    assert.equal(await page.locator('.cc-light').getAttribute('data-light'), current.light);
    assert.equal(await page.locator('[data-cc-spot] [data-corner-picture]').count(), 3, 'Each placed thing is drawn as its picture');
    await snapshot('created'); await press(page.locator('[data-cc-done]'));
    await until(done, 5000, 'Actual calm corner result');
    return { placed, initial, ...current };
  }

  if (game.id === 'sneak') {
    let release, goWindows = 0, stops = 0;
    await root.focus();
    for (let i = 0; i < 4000 && !await exists('[data-sneak-ending]'); i++) {
      const { signal, phase } = await page.evaluate(() => ({ signal: document.querySelector('[data-sneak-signal]')?.getAttribute('data-sneak-signal'), phase: document.querySelector('[data-sneak-stage]')?.getAttribute('data-sneak-phase') }));
      const want = signal === 'go' && phase !== 'intro';
      if (want && !release) {
        release = await startHold(h, h.phone ? page.locator('[data-sneak-pad]') : root, 'Space');
        goWindows++;
      } else if (!want && release) {
        await release(); release = undefined; stops++;
      }
      await advance(80);
      if (i === 100) await snapshot('sneaking');
    }
    await release?.();
    assert.ok(await exists('[data-sneak-ending]'), 'Sneak reaches its own real ending');
    assert.ok(goWindows >= 1 && stops >= 1, 'The child sneaks and freezes in response to the pictured signal');
    return { goWindows, stops, ending: 'Sneak ending' };
  }

  return playOtherMaker(h, game);
}

async function playOtherMaker(h, game) {
  const { page, press, key, advance, until, exists, attrs, snapshot } = h;
  const done = () => exists('[data-studio-phase="result"]');

  if (game.id === 'windup-race') {
    const chapters = new Set(); let launches = 0, windTurns = 0, leaned = false;
    for (let i = 0; i < 1800 && !await done(); i++) {
      const state = await attrs(); if (state.chapter) chapters.add(state.chapter);
      if (await exists('[data-wr-wind]')) {
        if (Number(state.clicks) < 10) { await press(page.locator('[data-wr-wind]')); windTurns++; }
        else if (await exists('[data-wr-go]')) { await press(page.locator('[data-wr-go]')); launches++; }
      } else if (state.gust === 'head' && await exists('[data-wr-lean]')) {
        const release = await startHold(h, page.locator('[data-wr-lean]'), 'Space');
        try { await advance(250); } finally { await release(); }
        leaned = true;
      } else await advance(250);
      if (launches === 2 && i % 30 === 0) await snapshot('race');
    }
    assert.ok(await done(), 'Windup race finishes all courses');
    assert.equal(chapters.size, 4); assert.ok(launches >= 4 && windTurns >= 40);
    return { chapters: [...chapters], launches, windTurns, leaned };
  }

  if (game.id === 'season-dial') {
    const dial = page.locator('[data-sd-dial]');
    const season = async index => {
      await key(dial, index === 3 ? 'End' : 'Home');
      await advance(700);
      if (index !== 3) for (let i = 0; i < index; i++) {
        await key(dial, 'PageUp'); await advance(700);
      }
    };
    const castSeen = new Set(), castChecks = [];
    const inspectCast = async gesture => {
      const pictures = await page.locator('[data-sd-friend] img').evaluateAll(nodes => nodes.map(node => {
        const transform = getComputedStyle(node).transform, m = transform === 'none' ? new DOMMatrix() : new DOMMatrix(transform);
        return { id: node.closest('[data-sd-friend]').getAttribute('data-sd-friend'), determinant: m.a * m.d - m.b * m.c, src: node.currentSrc };
      }));
      for (const picture of pictures) { assert.ok(picture.determinant > 0, `${picture.id} keeps its native kit anatomy after ${gesture}`); castSeen.add(picture.id); }
      castChecks.push({ gesture, pictures });
    };
    const touchBothSides = async () => {
      const scene = page.locator('[data-sd-scene]'), box = await scene.boundingBox(); assert.ok(box);
      await inspectCast('arrival');
      for (const x of [0.04, 0.96]) { await press(scene, { position: { x: box.width * x, y: box.height * 0.45 } }); await inspectCast(x < 0.5 ? 'left scene touch' : 'right scene touch'); }
    };
    await until(async () => (await attrs()).phase === 'meet', 6000, 'Meet the seasons');
    for (let i = 0; i < 4; i++) {
      await season(i); await advance(3000); await touchBothSides();
      if (i === 0) {
        // Two normal dial nudges take spring into the pictured rain, where
        // GobGob visits. Verify his attachment sides under the same touches.
        await key(dial, 'ArrowRight'); await key(dial, 'ArrowRight'); await advance(250);
        await touchBothSides(); await key(dial, 'Home');
      }
    }
    for (const id of ['chockSummer', 'pepAutumn', 'gobgobRain']) assert.ok(castSeen.has(id), `Native orientation was exercised for ${id}`);
    h.metrics.castOrientation = castChecks;
    await until(async () => (await attrs()).phase === 'grow', 10000, 'Four seasons met');
    await snapshot('seasons');
    const asks = [];
    for (let round = 0; round < 3 && (await attrs()).phase === 'grow'; round++) {
      // Between requests (and after the last, before the conductor) the lab briefly names none: wait in game time.
      await until(async () => (await attrs()).phase !== 'grow' || await page.locator('[data-sd-lab]').getAttribute('data-ask') !== null, 4000, 'The next seedling request');
      if ((await attrs()).phase !== 'grow') break;
      const ask = await page.locator('[data-sd-lab]').getAttribute('data-ask'), recipe = SEASONS[ask];
      assert.ok(recipe, `The named visible seedling request ${ask} has a real-input recipe`);
      if (!asks.includes(ask)) asks.push(ask);
      const changed = async () => (await attrs()).phase !== 'grow'
        || await page.locator('[data-sd-lab]').getAttribute('data-ask') !== ask;
      const makeSky = async (control, count) => {
        for (let i = 0; i < count && !await changed(); i++) await key(page.locator('.sd-key').nth(control), 'Enter');
      };
      await season(recipe.season);
      if (recipe.clear) await makeSky(3, 5);
      await makeSky(0, recipe.taps);
      if (recipe.sunshine && !await changed()) {
        await advance(3000);
        await makeSky(3, 3);
      }
      // Keep the correct dial position while the soil changes. Repeated trips
      // through spring used to wet it again before the seedling could respond.
      await until(changed, 12000, 'Seedling answered ' + ask);
    }
    await until(async () => (await attrs()).phase === 'conduct', 12000, 'Seedling grew through three requests');
    assert.equal(asks.length, 3);
    // Each PageUp moves to the next pictured season; the last wrap completes
    // an actual full turn. No angle or progress state is assigned by the test.
    for (let i = 0; i < 6 && (await attrs()).phase === 'conduct'; i++) { await key(dial, 'PageUp'); await advance(1200); }
    await until(() => exists('[data-sd-film]'), 8000, 'Conducted year');
    await press(page.locator('[data-sd-film]')); await advance(1500); await snapshot('film');
    await until(done, 35000, 'Season film finishes');
    return { seasonsMet: 4, asks, conductedFullYear: true };
  }

  if (game.id === 'ice-age-friend') {
    const steps = new Set(); let prints = 0, gestures = 0;
    for (let i = 0; i < 200 && !await done(); i++) {
      const state = await attrs(); if (state.iafStep) steps.add(state.iafStep);
      if (await exists('[data-iaf-keep]')) { await press(page.locator('[data-iaf-keep]')); prints++; }
      else if (await exists('[data-iaf-through]')) await press(page.locator('[data-iaf-through]'));
      else if (await exists('[data-iaf-snap]')) await press(page.locator('[data-iaf-snap]'));
      else if (await exists('[data-iaf-night]')) {
        await snapshot('night'); await press(page.locator('[data-iaf-night]'));
        await until(done, 8000, 'The kept night scene reaches its Studio result');
        break;
      }
      else { await key(page.locator('.iaf-world'), 'Enter'); gestures++; }
      await advance(1000);
      if (i === 20) await snapshot('field');
    }
    assert.ok(await done(), 'Mammoth field trip reaches its kept night scene');
    // Include phases already observed just after real input in advance().
    // play() has not returned, so no replay samples exist in this cell yet.
    const playedSteps = iceAgeCycleSteps(steps, h.trace);
    assert.ok(prints >= 3, 'Field observations were actually kept');
    return { steps: playedSteps, prints, gestures };
  }

  if (game.id === 'tiny-builders') {
    const phases = new Set(); let pieces = 0, observations = 0, squeezes = 0;
    for (let i = 0; i < 350 && !await done(); i++) {
      const phase = (await attrs()).phase; phases.add(phase);
      if (phase === 'build') {
        const piece = page.locator('[data-tiny-piece]').first();
        await key(piece, 'Enter'); await key(piece, 'Enter'); pieces++; await advance(900);
      } else if (phase === 'spin') { await key(page.locator('[data-tiny-model]'), 'ArrowRight'); await advance(400); }
      else if (await exists('[data-tiny-find]')) await press(page.locator('[data-tiny-find]'));
      else if (await exists('[data-tiny-record]')) { await press(page.locator('[data-tiny-record]')); observations++; }
      else if (await exists('[data-tiny-dive]')) { await press(page.locator('[data-tiny-dive]')); await advance(1200); }
      else if (await exists('[data-tiny-land]')) { await snapshot('observed'); await press(page.locator('[data-tiny-land]')); }
      else if (await exists('[data-tiny-squeeze]')) { await press(page.locator('[data-tiny-squeeze]')); squeezes++; await advance(800); }
      else if (await exists('[data-tiny-lower]')) { await press(page.locator('[data-tiny-lower]')); await advance(1400); }
      else await advance(700);
    }
    assert.ok(await done(), 'Built model, observations, landing and squeeze reach the ending');
    assert.ok(pieces >= 3 && observations >= 3 && squeezes >= 1);
    return { phases: [...phases], pieces, observations, squeezes };
  }

  if (game.id === 'fox-trail') {
    const stretches = new Set(); let rolls = 0, jumps = 0, release;
    for (let i = 0; i < 2300 && !await done(); i++) {
      const state = await page.evaluate(() => ({ ...document.querySelector('.ft-world')?.dataset }));
      if (state.stretch) stretches.add(state.stretch);
      const go = await exists('[data-ft-go]');
      const jump = !go && (state.cue === 'jumpNow' || state.cue === 'holdNow');
      if (!jump && release) { await release(); release = undefined; }
      if (go) await press(page.locator('[data-ft-go]'));
      else if (state.cue === 'rollNow') {
        const roll = page.locator('[data-ft-key="roll"]');
        if (h.phone) await press(roll); else await key(roll, 'ArrowDown');
        rolls++;
      } else if (jump && !release) {
        release = await startHold(h, page.locator('[data-ft-key="jump"]'), 'ArrowUp');
        jumps++;
      }
      await advance(150);
      if (i === 90) await snapshot('trail');
    }
    await release?.();
    assert.ok(await done(), 'Fox traverses the authored trail and its finale');
    assert.ok(stretches.size >= 3 && rolls >= 1 && jumps >= 1);
    return { stretches: [...stretches], rolls, jumps };
  }

  if (game.id === 'maker-desk') {
    for (const tool of ['proofLens', 'leafLab', 'clearPatch']) { await press(page.locator(`[data-tool="${tool}"]`)); await advance(300); }
    assert.equal(await page.locator('[data-spot="pc"]').getAttribute('data-awake'), 'true', 'Three distinct tools woke the desk');
    const reflections = await page.locator('.md-chock__pose').evaluateAll(nodes => nodes.map(node => { const m = new DOMMatrix(getComputedStyle(node).transform); return m.a * m.d - m.b * m.c; }));
    assert.ok(reflections.length > 0 && reflections.every(value => value > 0), 'Chock retains approved anatomy and equipment attachment sides');
    h.metrics.screenTarget = await page.locator('[data-spot="pc"]').evaluate(button => {
      const { left, top, width, height } = button.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      return { left, top, width, height, centreReceivesPointer: button === hit || button.contains(hit), clip: getComputedStyle(button).clipPath };
    });
    assert.ok(h.metrics.screenTarget.width >= 44 && h.metrics.screenTarget.height >= 44 && h.metrics.screenTarget.centreReceivesPointer, 'The visible computer screen has an unobstructed real pointer target');
    await snapshot('awake'); await press(page.locator('[data-spot="pc"]')); await advance(1000);
    await press(page.locator('.md-icon[data-program="bounce"]')); await advance(100);
    // Follow the ball as it is actually painted, using a real held pointer.
    // A periodic blind keyboard sweep can circle forever past one lantern.
    // The same 306.6s budget still requires all fifteen and the real result.
    const canvas = page.locator('.md-bounce__canvas');
    await canvas.waitFor({ state: 'visible' });
    const first = await canvas.evaluate(readPaintedBounceBall);
    assert.equal(first.balls.length, 1, 'Exactly one complete ball is visible before paddle play');
    assert.ok(first.box.width >= 100 && first.box.height >= 100, 'The actual Bounce field is laid out');
    const point = { x: first.box.left + first.box.width / 2, y: first.box.top + first.box.height * 0.65 };
    assert.equal(await page.evaluate(({ x, y }) => {
      const field = document.querySelector('.md-bounce'), hit = document.elementFromPoint(x, y);
      return !!field && !!hit && field.contains(hit);
    }, point), true, 'The real drag starts on the unobstructed playfield');
    const touch = h.phone ? await page.context().newCDPSession(page) : null;
    let samples = 0, elapsed = 0, held = false;
    try {
      if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, radiusX: 4, radiusY: 4, id: 1 }] });
      else { await page.mouse.move(point.x, point.y); await page.mouse.down(); }
      held = true; h.inputs.held++;
      while (elapsed < 306600 && !await exists('[data-control="again"]')) {
        let seen = await canvas.evaluate(readPaintedBounceBall), hiddenFor = 0;
        // A wall can briefly clip the ball's outer pixel. The light show also
        // removes it. Re-observe either a complete ball or the actual result;
        // missing pixels alone never count as completion or bypass the cap.
        while (seen.balls.length === 0 && !await exists('[data-control="again"]') && hiddenFor < 6000 && elapsed < 306600) {
          await advance(100); elapsed += 100; hiddenFor += 100;
          seen = await canvas.evaluate(readPaintedBounceBall);
        }
        if (await exists('[data-control="again"]')) break;
        if (elapsed >= 306600) break;
        assert.equal(seen.balls.length, 1, 'The painted ball is unambiguous throughout real play');
        const x = seen.box.left + (seen.balls[0].x + bounceDragOffset(elapsed)) / seen.width * seen.box.width;
        const next = { x: Math.max(seen.box.left + 1, Math.min(seen.box.left + seen.box.width - 1, x)), y: seen.box.top + seen.box.height * 0.65 };
        if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...next, radiusX: 4, radiusY: 4, id: 1 }] });
        else await page.mouse.move(next.x, next.y);
        samples++; await advance(100); elapsed += 100;
        if (samples === 100) await snapshot('lanterns');
      }
    } finally {
      if (held) {
        if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await page.mouse.up();
      }
      await touch?.detach();
    }
    assert.ok(await exists('[data-control="again"]'), 'All fifteen lanterns lit through real paddle play');
    h.metrics.paddle = { observation: 'painted canvas pixels only', input: h.phone ? 'real emulated touch drag' : 'real mouse drag', samples, elapsed };
    await snapshot('all-lanterns'); await press(page.locator('[data-back-to]'));
    await until(() => exists('.md-icon[data-program="ask"]'), 6000, 'Return to the desktop');
    await press(page.locator('.md-icon[data-program="ask"]'));
    await press(page.locator('[data-command="help"]')); await advance(600);
    await press(page.locator('[data-command="ls"]')); await advance(600);
    assert.ok(await exists('[data-maker-desk-power]'), 'All three desk chapters done');
    await snapshot('terminal'); await press(page.locator('[data-maker-desk-power]'));
    await until(done, 22000, 'Desk powers up');
    return { tools: 3, lanterns: 15, paddleSamples: samples, commands: ['help', 'ls'] };
  }
  throw new Error(`Missing real-input driver for ${game.id}`);
}

export async function verifyMakerGameCycles({ browser, base, output, gameIds, viewports = RELEASE_VIEWPORTS, evidenceSubdirectory = 'maker-cycles' }) {
  const games = makerCycleGames(gameIds);
  assert.ok(Array.isArray(viewports) && viewports.length > 0, 'Maker acceptance requires actual canonical device cells');
  assert.equal(new Set(viewports.map(viewport => viewport.id)).size, viewports.length, 'Device cells cannot be repeated');
  for (const viewport of viewports) assert.ok(DEVICE_VIEWPORTS.includes(viewport), 'Unregistered maker acceptance viewport');
  assert.match(evidenceSubdirectory, /^maker-[a-z0-9-]+$/, 'Evidence folder must be a single safe component');
  const expectedCells = games.length * viewports.length;
  if (gameIds === undefined && viewports === RELEASE_VIEWPORTS) assert.equal(expectedCells, 60, 'The default release gate must operate all sixty cells');
  const folder = path.join(output, evidenceSubdirectory); await mkdir(folder, { recursive: true });
  const rows = [], failures = [], origin = new URL(base).origin;
  const cells = viewports.flatMap(viewport => games.map(game => ({ viewport, game })));
  let summaryWrites = Promise.resolve();
  const persist = async (index, record) => {
    await writeFile(path.join(folder, `${record.game}-${record.viewport}.json`), JSON.stringify(record, null, 2));
    rows[index] = record;
    const completed = rows.filter(Boolean);
    const summary = JSON.stringify({ scope: gameIds === undefined && viewports === RELEASE_VIEWPORTS ? 'full-release-matrix' : evidenceSubdirectory === 'maker-stage-390' ? 'B-KID-174-safari-390-synthetic' : 'explicit-filter', gameIds: games.map(game => game.id), complete: completed.length === expectedCells, expected: expectedCells, passed: completed.filter(row => row.passed).length, failed: completed.filter(row => !row.passed).length, rows: completed }, null, 2);
    // Every cell has its own artifacts. Only this small manifest is shared;
    // serialize and atomically replace it so partial evidence stays readable.
    summaryWrites = summaryWrites.then(async () => {
      await writeFile(path.join(folder, 'summary.json.tmp'), summary);
      await rename(path.join(folder, 'summary.json.tmp'), path.join(folder, 'summary.json'));
    });
    await summaryWrites;
    console.log(`${record.passed ? 'PASS' : 'FAIL'} maker-cycle ${record.game}-${record.viewport} ${record.wallElapsedMs}ms (${completed.length}/${expectedCells})`);
  };
  const runCell = async ({ viewport, game }, index) => {
    const started = Date.now();
    const phone = viewport.id.startsWith('mobile-') || viewport.id.startsWith('safari-');
    const nativeScene = nativeMakerScene(game.id), nativeClock = !!nativeScene;
    const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, reducedMotion: 'reduce', hasTouch: phone, isMobile: phone }); await context.addInitScript(() => { try { localStorage.setItem('arbor.flags.studio3', '0'); } catch {} }); /* Studio 3.0 is on by default (Guy, 2 Dec); these checks pin the legacy home they were written for */
    const errors = [], brokenResources = [], unexpectedRequests = [], fixtureRequests = [];
    const stem = `${game.id}-${viewport.id}`;
    const record = { case: 'curated-maker-cycle', game: game.id, viewport: viewport.id, lang: viewport.lang,
      input: `${phone ? 'emulated touch' : 'mouse'} plus authored keyboard alternatives`, sound: 'off', motion: 'reduce',
      clock: nativeClock ? 'native browser clock and real waits throughout; renderer RAF untouched; real input only' : 'normal lazy loading, controlled game clock; real input only', screenshots: [], trace: [], fixtureRequests, inputs: { pointer: 0, keyboard: 0, held: 0 }, completionCount: 0 };
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === origin && url.pathname === '/_proof/hero/sheet.json') { fixtureRequests.push('absent hero sheet: null'); return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }); }
        // Synthetic review deliberately has no private proof scene. loadProofArt
        // treats JSON null as absent and keeps the synthetic fallback scene; the server
        // continues to refuse every other private proof path.
        if (url.origin === origin && url.pathname === '/_proof/scene/art.json') { fixtureRequests.push('absent scene art: null'); return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }); }
        if (url.origin === origin && !url.pathname.startsWith('/api/')) return route.continue();
        unexpectedRequests.push(url.href); return route.abort();
      });
      await context.addInitScript(() => { localStorage.setItem('arbor.kid.readAloud.muted.studio-v2-synthetic-review', '1'); Math.random = () => 0; });
      await context.addInitScript(installGameCycleAudioProbe);
      const page = await context.newPage(); page.setDefaultTimeout(12000);
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
      page.on('response', response => { if (response.status() >= 400 && !new URL(response.url()).pathname.endsWith('/favicon.ico')) brokenResources.push({ url: response.url(), status: response.status() }); });
      const selector = game.selector ?? `[data-adventure="${game.id}"]`, root = page.locator(selector);
      await page.addInitScript(() => {
        const events = window.makerInputEvents = { touch: 0, mouse: 0, key: 0 };
        addEventListener('pointerdown', event => { if (event.pointerType === 'touch') events.touch++; else events.mouse++; }, true);
        addEventListener('keydown', () => { events.key++; }, true);
      });
      const shots = new Set();
      const snapshot = async label => {
        if (shots.has(label)) return; shots.add(label);
        const controlledCanvas = !nativeClock ? controlledCanvasCapture(game.id) : null;
        const canvasSelector = nativeScene?.canvas ?? controlledCanvas;
        const inspectPaint = canvasSelector && !['intro', 'result', 'result-2', 'home', 'failed'].includes(label);
        const resumeForCapture = !!(controlledCanvas && inspectPaint);
        let paint;
        if (resumeForCapture) await page.clock.resume();
        try {
          if (inspectPaint) {
            paint = { snapshot: label, selector: canvasSelector, before: [] };
            (record.canvasPaint ??= []).push(paint);
            nativeWaitMs += await waitForMakerCanvasPaint(page, canvasSelector, paint.before);
          }
          const name = `${stem}-${label}.png`;
          // A viewport capture does not resize/clear this canvas's backing store.
          // The ordinary full-page evidence remains unchanged for other games.
          await page.screenshot({ path: path.join(folder, name), fullPage: !resumeForCapture, animations: 'disabled' });
          record.screenshots.push(`${evidenceSubdirectory}/${name}`);
          if (paint) {
            paint.after = await page.evaluate(readMakerCanvasPaint, canvasSelector);
            assert.ok(hasMakerCanvasPaint(paint.after), 'The captured maker scene remains painted, not an empty canvas');
          }
        } finally {
          if (resumeForCapture) await pauseMakerClock(page);
        }
      };
      let trace = record.trace;
      let controlledMs = 0, nativeWaitMs = 0, lastState = '';
      const attrs = () => page.evaluate(sel => ({ ...document.querySelector(sel)?.dataset }), selector);
      const advance = async ms => {
        if (nativeClock) { await page.waitForTimeout(ms); nativeWaitMs += ms; }
        else { await page.clock.runFor(ms); controlledMs += ms; }
        const state = await attrs(), text = JSON.stringify(state);
        if (text !== lastState && trace.length < 160) { lastState = text; trace.push({ at: controlledMs + nativeWaitMs, ...state }); }
      };
      const exists = async sel => { const loc = page.locator(sel); return await loc.count() > 0 && await loc.first().isVisible(); };
      const press = async (loc, options = {}) => { if (phone) await loc.tap(options); else await loc.click(options); record.inputs.pointer++; await advance(32); };
      const key = async (loc, name) => { await loc.focus(); await loc.press(name); record.inputs.keyboard++; await advance(32); };
      const until = async (condition, budget, label) => {
        for (let elapsed = 0; elapsed <= budget; elapsed += 250) { if (await condition()) return; await advance(250); }
        assert.fail(`${label} did not complete within ${budget}ms of ${nativeClock ? 'real waiting' : 'controlled game time'}`);
      };
      const sneakLayout = () => page.evaluate(() => {
        const box = selector => {
          const element = document.querySelector(selector);
          if (!element) return null;
          const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
          return { left, right, top, bottom, width, height };
        };
        const plate = document.querySelector('[data-sneak-plate]');
        return { field: box('[data-sneak-stage]'), plate: box('[data-sneak-plate]'), pad: box('[data-sneak-pad]'),
          imageLoaded: !!plate?.complete && plate.naturalWidth > 0,
          transform: document.querySelector('[data-sneak-stage] [data-play-art]')?.getAttribute('style') };
      });
      const renderedSneakField = async label => {
        let layout;
        await until(async () => {
          layout = await sneakLayout();
          const { field, plate, pad, imageLoaded } = layout;
          return field && plate && pad && imageLoaded && field.width >= viewport.w / 2 && field.height >= viewport.h / 2
            && plate.left <= field.left + 1 && plate.right >= field.right - 1 && plate.top <= field.top + 1 && plate.bottom >= field.bottom - 1
            && pad.width >= 44 && pad.height >= 44 && pad.left >= field.left - 1 && pad.right <= field.right + 1
            && pad.top >= field.top - 1 && pad.bottom <= field.bottom + 1;
        }, 2000, label);
        return layout;
      };
      const hold = async (loc, ms) => {
        await loc.scrollIntoViewIfNeeded(); const box = await loc.boundingBox(); assert.ok(box && box.width > 0 && box.height > 0, 'Held object is rendered');
        const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }; record.inputs.held++;
        if (phone) {
          const cdp = await context.newCDPSession(page);
          try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, radiusX: 4, radiusY: 4 }] }); await advance(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
          finally { await cdp.detach(); }
        } else { await page.mouse.move(point.x, point.y); await page.mouse.down(); try { await advance(ms); } finally { await page.mouse.up(); } }
      };
      try {
        if (!nativeClock) await page.clock.install({ time: new Date('2026-11-19T12:00:00Z') });
        const url = new URL(base); url.searchParams.set('lang', viewport.lang); url.searchParams.set('studioNext', '1');
        await page.goto(url.href); await page.locator('[data-studio-home]').waitFor({ state: 'visible' }); await page.evaluate(() => document.fonts.ready);
        await press(page.locator(`button.studio-v2__door[data-world="${game.world}"]`));
        const activityTile = page.locator(`[data-studio-activity="${game.id}"]`);
        if (game.id === 'fox-trail' || game.id === 'windup-race') {
          const nativePose = game.id === 'fox-trail' ? 'kit-pep-mission-sniffing.webp' : 'pep-idle.webp';
          const pose = activityTile.locator(`image[href$="${nativePose}"]`);
          await pose.waitFor({ state: 'attached' });
          const orientation = await pose.evaluate(async element => {
            const image = new Image(); image.src = element.getAttribute('href'); await image.decode();
            const matrix = element.getCTM();
            return { src: image.src, determinant: matrix.a * matrix.d - matrix.b * matrix.c };
          });
          assert.ok(orientation.determinant > 0, 'The static cover retains its approved native pose without an ancestor reflection');
          record.coverPose = orientation;
        }
        await press(activityTile);
        const session = page.locator('[data-studio-phase]');
        await session.waitFor({ state: 'visible' });
        record.entryPhase = await session.getAttribute('data-studio-phase');
        // Makers use their own PlayOpening immediately. The other curated
        // activities have the shared Studio introduction and Start control.
        if (record.entryPhase === 'intro') { await snapshot('intro'); await press(page.locator('[data-studio-start]')); }
        else assert.equal(record.entryPhase, 'play', 'The actual maker session opens directly into its authored opening');
        await root.waitFor({ state: 'visible' });
        // Keep React's Suspense minimum running until the real mechanic mounts.
        if (!nativeClock) await pauseMakerClock(page);
        assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
        const box = await root.boundingBox(); assert.ok(box && box.width > 0 && box.height > 0, 'Actual game is laid out');
        if (game.id === 'sneak') record.initialLayout = await renderedSneakField('Initial Sneak scene covers the field with its control in reach');
        await snapshot('ready');
        record.metrics = {};
        const h = { page, root, phone, inputs: record.inputs, lang: viewport.lang, press, key, advance, until, exists, attrs, snapshot, hold, metrics: record.metrics, trace: record.trace };
        record.play = await play(h, game);
        const resultSelector = game.id === 'sneak' ? '[data-sneak-ending]' : '[data-studio-phase="result"]';
        await page.locator(resultSelector).waitFor({ state: 'visible' });
        record.completionCount = 1;
        if (game.creation) {
          const created = page.locator(`[data-creation="${game.creation}"]`); await created.waitFor({ state: 'visible' });
          assert.equal(await page.locator('[data-studio-created]').getAttribute('data-studio-created'), game.creation, 'Finish displays the actual created object');
          if (['bowl', 'textile', 'bottle'].includes(game.creation)) {
            // These saved-object previews have their own lazy chunks. Keep
            // normal time through Suspense, just as at the mechanic's entry;
            // an outer creation box alone can still be the blank fallback.
            record.creationPreview = await withMakerPreviewTime(page, nativeClock, async () => {
              const picture = created.locator(':scope > [role="img"]');
              await picture.waitFor({ state: 'visible' });
              return picture.evaluate(async element => {
                const sources = [...element.querySelectorAll('image, img')].map(node => node.getAttribute('href') || node.getAttribute('src')).filter(Boolean);
                await Promise.all(sources.map(async src => { const image = new Image(); image.src = src; await image.decode(); }));
                const { width, height } = element.getBoundingClientRect();
                return { ...element.dataset, width, height, imageSources: sources.length, marks: element.querySelectorAll('path, rect, circle, ellipse, image').length };
              });
            });
            assert.ok(record.creationPreview.width >= 100 && record.creationPreview.height >= 100 && record.creationPreview.marks > 0, 'The actual made object is rendered, not its lazy placeholder');
            if (game.creation === 'bowl') assert.equal(record.creationPreview.seams.trim().split(/\s+/).length, record.play.sealedSeams, 'The result preserves every repaired seam');
            if (game.creation === 'textile') assert.ok(Number(record.creationPreview.motifs) >= 4, 'The result retains the sewn flowers');
            if (game.creation === 'bottle') for (const key of ['shape', 'tint']) assert.equal(record.creationPreview[key], record.play[key], `The result preserves the chosen bottle ${key}`);
          }
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'No horizontal overflow at completion');
        if (game.id !== 'sneak') record.resultScene = await verifyStudioResultScene(page, game.world);
        else {
          await until(() => exists('[data-kid-finish-again]'), 12000, 'Sneak replay action');
          record.endingLayout = await page.evaluate(() => {
            const box = element => { const { left, right, top, bottom, width, height } = element.getBoundingClientRect(); return { left, right, top, bottom, width, height }; };
            const ending = document.querySelector('[data-sneak-ending]');
            return { field: box(ending), controls: [...ending.querySelectorAll('[data-kid-finish-again], [data-kid-finish-home]')].map(button => {
              const bounds = box(button), hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
              return { ...bounds, label: button.textContent.trim(), centreReceivesPointer: button === hit || button.contains(hit) };
            }) };
          });
          const { field, controls } = record.endingLayout;
          assert.ok(controls.length > 0, 'The finished Sneak sitting has its replay control');
          for (const button of controls) assert.ok(button.width >= 44 && button.height >= 44 && button.left >= Math.max(0, field.left) - 1 && button.right <= Math.min(viewport.w, field.right) + 1 && button.top >= Math.max(0, field.top) - 1 && button.bottom <= Math.min(viewport.h, field.bottom) + 1 && button.centreReceivesPointer, 'Every Sneak ending control fits the first view completely and receives pointer input');
        }
        await snapshot('result');
        const restart = async () => {
          const again = game.id === 'sneak' ? '[data-kid-finish-again]' : '[data-studio-replay]';
          await until(() => exists(again), 12000, 'Visible replay action');
          await press(page.locator(again));
          await root.waitFor({ state: 'visible' });
          assert.equal(await page.locator(resultSelector).count(), 0, 'Replay clears the prior completion');
        };
        await restart();
        // Preserve the original trace. Each replay has its own budget and must
        // actually play through the mechanic before a new result can count.
        if (gameIds === undefined && viewports === RELEASE_VIEWPORTS) {
          lastState = '';
          trace = [];
          const second = record.second = { trace, metrics: {} };
          second.play = await play({ ...h, trace, metrics: second.metrics, snapshot: async () => {} }, game);
          await page.locator(resultSelector).waitFor({ state: 'visible' });
          if (game.id !== 'sneak') second.resultScene = await verifyStudioResultScene(page, game.world);
          if (game.creation) assert.equal(await page.locator('[data-studio-created]').getAttribute('data-studio-created'), game.creation);
          if (game.id === 'calm-builder') {
            assert.notEqual(second.play.initial.scene, record.play.initial.scene);
            assert.notEqual(second.play.initial.light, record.play.initial.light);
          }
          record.completionCount++;
          await snapshot('result-2');
          trace = record.exitTrace = [];
          await restart();
        }
        const replayOpening = page.locator('[data-play-skip]');
        let openingPressed = false;
        if (nativeClock) {
          openingPressed = await waitForNativeMakerOpening(page, game.id, press);
        } else {
          openingPressed = await replayOpening.count() > 0;
          if (openingPressed) { await press(replayOpening); await advance(300); assert.equal(await replayOpening.count(), 0, 'The fresh maker opening begins once through its real button'); }
        }
        if (game.id === 'sneak') {
          record.replayLayout = await renderedSneakField('Replayed Sneak scene covers the field with its control in reach');
          await until(() => exists('[data-sneak-stage][data-sneak-phase="counting"]'), 6000, 'Replayed Sneak begins its next count');
          const before = Number(await page.locator('[data-hero-at]').getAttribute('data-hero-at'));
          const release = await startHold(h, phone ? page.locator('[data-sneak-pad]') : root, 'Space');
          try { await advance(320); } finally { await release(); }
          await advance(32);
          const after = Number(await page.locator('[data-hero-at]').getAttribute('data-hero-at'));
          assert.ok(after > before, 'The replayed hero moves in response to a real hold and release');
          record.metrics.replayMovement = { before, after };
        }
        await snapshot('replay'); record.replay = { fresh: true, openingPressed, openingMode: openingPressed ? 'real-button' : 'already-open', state: await attrs() };
        // Exit while a new session is active; future callbacks must not finish it.
        await press(page.locator('.review-bar > button').first());
        await page.locator(`.studio-v2--world[data-world="${game.world}"]`).waitFor({ state: 'visible' });
        await press(page.locator('.review-bar > button').first()); await page.locator('[data-studio-home]').waitFor({ state: 'visible' });
        await advance(20000);
        assert.equal(await page.locator(selector).count(), 0, 'Exited game stays unmounted');
        assert.equal(await page.locator('[data-studio-phase="result"], [data-sneak-ending]').count(), 0, 'No late completion after active exit');
        record.audio = await page.evaluate(() => window.gameCycleAudio); record.audioDetails = await page.evaluate(() => window.gameCycleAudioDetails);
        const { audibleSources, media, speech, captures } = record.audio;
        assert.deepEqual({ audibleSources, media, speech, captures }, { audibleSources: 0, media: 0, speech: 0, captures: 0 }, 'Muted play emits no audible sources, media, speech or capture');
        assert.deepEqual(errors, [], 'No browser or React errors'); assert.deepEqual(brokenResources, [], 'All requested game resources served'); assert.deepEqual(unexpectedRequests, [], 'No API/external requests from synthetic play');
        await snapshot('home'); record.passed = true;
      } catch (error) {
        await snapshot('failed').catch(() => {});
        record.audio ??= await page.evaluate(() => window.gameCycleAudio).catch(() => null); record.audioDetails ??= await page.evaluate(() => window.gameCycleAudioDetails).catch(() => null);
        if (game.id === 'sneak') record.failureLayout = await sneakLayout().catch(() => null);
        record.failureState = await page.evaluate(sel => ({ root: document.querySelector(sel)?.outerHTML.slice(0, 12000) ?? null, studio: document.querySelector('[data-studio-phase]')?.getAttribute('data-studio-phase'), loading: !!document.querySelector('[data-testid="kid-stage-fallback"]') }), selector).catch(() => null);
        Object.assign(record, { passed: false, error: String(error), errors, brokenResources, unexpectedRequests }); failures[index] = new Error(`${stem}: ${error instanceof Error ? error.message : error}`, { cause: error });
      }
      record.observedInputs = await page.evaluate(() => window.makerInputEvents).catch(() => null);
      const observed = record.observedInputs;
      if (observed) record.input = [observed.touch && 'emulated touch', observed.mouse && 'mouse', observed.key && 'keyboard'].filter(Boolean).join(' + ');
      record.controlledMs = controlledMs; record.nativeWaitMs = nativeWaitMs;
    } catch (error) {
      Object.assign(record, { passed: false, error: String(error), errors, brokenResources, unexpectedRequests, failureStage: 'cell-setup' });
      failures[index] = new Error(`${stem}: setup failed`, { cause: error });
    } finally {
      try { await context.close(); }
      catch (error) {
        record.passed = false; record.teardownError = String(error);
        failures[index] = new AggregateError([...(failures[index] ? [failures[index]] : []), error], `${stem}: context teardown failed`);
      }
      record.wallElapsedMs = Date.now() - started;
      await persist(index, record);
    }
  };
  let nextCell = 0;
  const workers = await Promise.allSettled(Array.from({ length: Math.min(3, cells.length) }, async () => {
    while (nextCell < cells.length) {
      const index = nextCell++, cell = cells[index], started = Date.now();
      try { await runCell(cell, index); }
      catch (error) {
        // A context/setup failure must not prevent the other cells exporting
        // their evidence. It is still a hard failed cell, never a skipped pass.
        failures[index] = error;
        await persist(index, { case: 'curated-maker-cycle', game: cell.game.id, viewport: cell.viewport.id, lang: cell.viewport.lang, passed: false, error: String(error), failureStage: 'cell-setup-or-artifact', wallElapsedMs: Date.now() - started });
      }
    }
  }));
  await summaryWrites;
  const allFailures = [...failures.filter(Boolean), ...workers.filter(worker => worker.status === 'rejected').map(worker => worker.reason)];
  assert.equal(rows.filter(Boolean).length, expectedCells, 'Every requested game and viewport cell was operated');
  if (allFailures.length) throw new AggregateError(allFailures, `${failures.filter(Boolean).length}/${rows.length} curated maker cells failed; see ${evidenceSubdirectory}/summary.json`);
  return rows;
}
