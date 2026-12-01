/**
 * B-SHELL-40 — the client half of "the spoken describe question", in a real
 * Chromium: the shipped "Tell Arbor about {name}" door (TellArborMore →
 * DescribeChild → DescribeThread, DescribeSession, lib/naturalVoice,
 * lib/speech) talking to a real Arbor API, at the release phone and desktop
 * cells (scripts/capture/release-config.mjs), EN and HE. Per cell:
 *  1. the parent answers the opening by MIC and taps Continue → the first
 *     follow-up is read aloud exactly once (one POST /api/tts carrying that
 *     question, its language and its screened-sentence token; one playback);
 *     the mic never starts by itself after the question;
 *  2. the parent taps the mic while that question is playing → playback
 *     pauses and dictation starts (it is then stopped with nothing said);
 *  3. the parent TYPES the next answer → the next question is silent (no
 *     /api/tts call, no playback);
 *  4. the parent answers that one by MIC and taps Answer → that question is
 *     read aloud exactly once;
 *  and the device voice (speechSynthesis) never speaks a describe question.
 *
 * What is synthetic: the speech recognizer. Headless Chromium has no speech
 * service, so a stub SpeechRecognition delivers the dictated words; the mic
 * tap, lib/speech's lifecycle and the answer's "came by voice" flag are real.
 * Autoplay runs under --autoplay-policy=user-gesture-required (the strict,
 * mobile rule); Playwright taps are trusted gestures. This is Chromium, not
 * iOS Safari.
 *
 * Two modes:
 *  - CI (`--serve`, or `--base` at a local server): MODEL_PROVIDER=mock, real
 *    /api/describe-child (mock fixtures, real token minting and output screen).
 *    A mock server has no neural voice, so /api/tts (probe and synthesis) is
 *    answered in the browser with a synthetic 6-second WAV; every request is
 *    still recorded and asserted.
 *  - Production (`runDescribeVoiceCheck({ base, token, liveTts: true })`, from
 *    scripts/describe-voice-production.mts with a disposable synthetic
 *    account): nothing is intercepted except the fixture page itself; the
 *    probe, the describe calls and the Google voice's MP3 are production.
 *
 * Run (CI): npm run build && node scripts/describe-voice-browser.mjs --serve
 * Evidence: DESCRIBE_VOICE_EVIDENCE_DIR (default sweeps/describe-voice, git-ignored).
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { RELEASE_VIEWPORTS } from './capture/release-config.mjs';

const FIXTURE_PATH = '/__arbor-describe-voice-check';
const WAIT_MS = 30_000;

/** Synthetic opening and answers; no real family. */
export const DESCRIBE_SCRIPT = {
  en: {
    opening: 'Noa loves building tall towers with blocks and gets upset when it is time to leave the playground.',
    typed: 'It usually happens in the late afternoon, when she is tired and we are in a hurry to get home.',
    spoken: 'A countdown and holding her favourite toy on the way out help her, and we would like ideas for those moments.',
  },
  he: {
    opening: 'נועה אוהבת לבנות מגדלים גבוהים מקוביות, וקשה לה כשצריך לעזוב את גן השעשועים.',
    typed: 'זה קורה בעיקר אחר הצהריים, כשהיא עייפה ואנחנו ממהרים הביתה.',
    spoken: 'ספירה לאחור והצעצוע האהוב שלה ביד עוזרים לה, ונשמח לרעיונות לרגעים האלה.',
  },
};

/** A quiet 6-second 440 Hz WAV: long enough to tap the mic while it plays. */
export function syntheticWav(seconds = 6, rate = 16000) {
  const samples = seconds * rate;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + samples * 2, 4); buffer.write('WAVE', 8);
  buffer.write('fmt ', 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24); buffer.writeUInt32LE(rate * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36); buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) buffer.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 1200), 44 + i * 2);
  return buffer;
}

const fixture = `
import React, { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from './src/context/LanguageContext';
import TellArborMore from './src/components/describe/TellArborMore';
import { setAuthTokenProvider } from './src/lib/api';
import { initNaturalVoice } from './src/lib/naturalVoice';
import { voiceState } from './src/lib/voice';
const f = window.__fixture;
if (f.token) setAuthTokenProvider(async () => f.token);
window.__arbor = { childProfile: f.child, milestones: [], setMilestoneObservation: () => {}, restoreMilestone: () => {}, retryMemoryReview: () => {}, setActiveTab: () => {} };
initNaturalVoice().then(() => { window.__voiceEngine = voiceState().engine; });
function App() {
  const [open, setOpen] = useState(false);
  return <>
    {!open && <button type="button" data-testid="open-describe" onClick={() => setOpen(true)}>Tell Arbor by voice</button>}
    {open && <TellArborMore mode="voice" onClose={() => setOpen(false)} />}
  </>;
}
createRoot(document.getElementById('root')).render(<StrictMode><LanguageProvider><App /></LanguageProvider></StrictMode>);
`;

const stubs = {
  ArborContext: 'export const useArbor = () => window.__arbor; export const useArborOptional = () => window.__arbor;',
  ProfileContext: 'export const useProfile = () => ({ updateChild: async () => true });',
};

async function bundle() {
  const result = await build({
    stdin: { contents: fixture, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, outdir: 'describe-voice-fixture',
    platform: 'browser', format: 'iife', jsx: 'automatic', loader: { '.woff2': 'empty', '.png': 'empty', '.svg': 'empty' },
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}' }, logLevel: 'error',
    plugins: [{ name: 'describe-voice-host', setup(b) {
      b.onResolve({ filter: /\/context\/(ArborContext|ProfileContext)$/ }, (a) => ({ path: a.path.split('/').pop(), namespace: 'host' }));
      b.onLoad({ filter: /.*/, namespace: 'host' }, (a) => ({ contents: stubs[a.path], loader: 'js' }));
    } }],
  });
  // The components' own stylesheets (describe.css, the sheet) ride with the script.
  const js = result.outputFiles.find((file) => file.path.endsWith('.js'));
  const css = result.outputFiles.filter((file) => file.path.endsWith('.css')).map((file) => file.text).join('\n');
  return { js: js.text, css };
}

async function productionCss() {
  const files = (await fs.readdir('dist/assets')).filter((file) => /^index-.*\.css$/.test(file));
  assert.equal(files.length, 1, 'Run npm run build first: one production index-*.css');
  const css = (await fs.readFile(path.join('dist/assets', files[0]), 'utf8')).replace(/@import"[^"]*";/g, '');
  const iconFont = (await fs.readFile('public/fonts/material-symbols-rounded-subset.woff2')).toString('base64');
  const shell = [...(await fs.readFile('index.html', 'utf8')).matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
    .replaceAll('/fonts/material-symbols-rounded-subset.woff2', `data:font/woff2;base64,${iconFont}`);
  return css + shell;
}

/** In-page instruments: every media playback, the device voice and the recognizer. */
const instruments = ({ lang }) => {
  try { localStorage.setItem('arbor.uiLang', lang); localStorage.setItem('arbor.aiLang', lang); } catch { /* fresh context */ }
  const media = { elements: 0, events: [] };
  window.__media = media;
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    if (!this.__voiceId) {
      this.__voiceId = ++media.elements;
      for (const type of ['playing', 'pause', 'ended', 'error']) this.addEventListener(type, () => {
        media.events.push({ id: this.__voiceId, type, src: !!this.src, at: Math.round(performance.now()) });
        if (type === 'playing' && this.src) window.__lastAudio = this;
      });
    }
    return play.apply(this, args);
  };
  window.__device = [];
  try {
    const synth = window.speechSynthesis;
    if (synth) synth.speak = (utterance) => { window.__device.push(utterance?.text ?? ''); };
  } catch { /* no device voice */ }
  const recognizers = [];
  window.__recognizers = recognizers;
  class SyntheticRecognition {
    constructor() { recognizers.push(this); this.started = false; }
    start() { this.started = true; setTimeout(() => { this.onstart?.(); this.onaudiostart?.(); }, 0); }
    stop() { setTimeout(() => this.onend?.(), 0); }
    abort() { setTimeout(() => this.onend?.(), 0); }
  }
  window.SpeechRecognition = SyntheticRecognition;
  window.webkitSpeechRecognition = SyntheticRecognition;
  window.__say = (text) => {
    const rec = recognizers.at(-1);
    const result = Object.assign([{ transcript: text }], { isFinal: true });
    rec.onresult?.({ results: [result] });
  };
};

const played = (page) => page.evaluate(() => window.__media.events.filter((e) => e.type === 'playing' && e.src).length);

/**
 * Runs every cell; returns { result, cells }. Throws on the first failed
 * assertion (with the cell named). `token` signs /api calls; `liveTts` leaves
 * /api/tts to the server (production) instead of the synthetic WAV.
 */
export async function runDescribeVoiceCheck({ base, token = null, liveTts = false, child, out = process.env.DESCRIBE_VOICE_EVIDENCE_DIR || 'sweeps/describe-voice', viewports = RELEASE_VIEWPORTS }) {
  await fs.mkdir(out, { recursive: true });
  const origin = new URL(base).origin;
  const fixtureBundle = await bundle();
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${await productionCss()}\n${fixtureBundle.css}</style></head><body class="arbor-app"><div id="root"></div><script>${fixtureBundle.js}</script></body></html>`;
  const wav = syntheticWav().toString('base64');
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const browser = await chromium.launch({
    headless: true, ...(executablePath ? { executablePath } : {}),
    args: ['--disable-dev-shm-usage', '--disable-gpu', '--autoplay-policy=user-gesture-required', ...(executablePath ? ['--single-process'] : [])],
  });
  const cells = [];
  try {
    for (const viewport of viewports) {
      const lang = viewport.lang;
      const say = DESCRIBE_SCRIPT[lang];
      const cell = { viewport: viewport.id, w: viewport.w, h: viewport.h, lang, voice: liveTts ? 'production' : 'synthetic-wav' };
      const context = await browser.newContext({ viewport: { width: viewport.w, height: viewport.h }, locale: lang === 'he' ? 'he-IL' : 'en-US', hasTouch: viewport.w < 1024 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const tts = [];
      const describeCalls = [];
      await page.route(`${origin}${FIXTURE_PATH}`, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
      if (!liveTts) {
        await page.route(`${origin}/api/tts`, async (route) => {
          if (route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true }) });
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ audio: wav, mimeType: 'audio/wav' }) });
        });
      }
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.origin !== origin) return;
        if (url.pathname === '/api/tts' && request.method() === 'POST') tts.push({ body: request.postDataJSON() });
        if (url.pathname === '/api/describe-child') describeCalls.push(request.postDataJSON());
      });
      page.on('response', async (response) => {
        const url = new URL(response.url());
        if (url.origin !== origin || url.pathname !== '/api/tts' || response.request().method() !== 'POST') return;
        const row = tts.find((r) => r.body && r.status === undefined && r.body.text === response.request().postDataJSON()?.text);
        if (!row) return;
        row.status = response.status();
        try { const json = await response.json(); row.mimeType = json.mimeType; row.bytes = json.audio ? Buffer.from(json.audio, 'base64').length : 0; } catch { row.bytes = 0; }
      });
      await page.addInitScript(instruments, { lang });
      await page.addInitScript(([fixtureState]) => { window.__fixture = fixtureState; }, [{ lang, token, child }]);
      const step = async (name, fn) => {
        try { return await fn(); } catch (error) {
          await page.screenshot({ path: path.join(out, `${viewport.id}-failed.png`), fullPage: true }).catch(() => {});
          throw new Error(`${viewport.id} · ${name}: ${error instanceof Error ? error.message : error}`);
        }
      };
      try {
        await page.goto(`${origin}${FIXTURE_PATH}`, { waitUntil: 'domcontentloaded' });
        await step('the neural voice is the engine (GET /api/tts configured)', () => page.waitForFunction(() => window.__voiceEngine !== undefined, null, { timeout: WAIT_MS }));
        cell.engine = await page.evaluate(() => window.__voiceEngine);
        await step('engine', async () => assert.equal(cell.engine, 'natural', 'the voice probe did not select the neural voice'));
        await page.getByTestId('open-describe').click();
        await page.getByTestId('tell-arbor-more').waitFor();
        await page.evaluate(async () => { await document.fonts.load('500 14px "Material Symbols Rounded"').catch(() => {}); document.documentElement.classList.add('msr-ready'); });
        assert.equal(await page.locator('html').getAttribute('dir'), lang === 'he' ? 'rtl' : 'ltr');

        // 1. Mic answer to the opening → Continue → the first question, read aloud once.
        await step('opening by mic', async () => {
          await page.getByTestId('describe-mic').click();
          await page.getByTestId('describe-mic-recording').waitFor();
          await page.evaluate((text) => window.__say(text), say.opening);
          await page.getByTestId('describe-mic-recording').getByRole('button').click();
          await page.waitForFunction((text) => document.querySelector('[data-testid="describe-text"]')?.value.includes(text.slice(0, 20)), say.opening, { timeout: WAIT_MS });
          assert.equal(tts.length, 0, 'nothing is spoken before the answer is sent');
          await page.getByTestId('describe-play-back').click();
          await page.getByTestId('describe-answer-mic-q1').waitFor({ timeout: WAIT_MS });
          await page.waitForFunction(() => window.__media.events.some((e) => e.type === 'playing' && e.src), null, { timeout: WAIT_MS });
        });
        const q1 = (await page.locator('.describe-turn[data-status="open"] .describe-ask').innerText()).replace(/^.*?:\s*/, '').trim();
        await step('first question spoken once with its token', async () => {
          assert.equal(tts.length, 1, 'one /api/tts call for the first question');
          assert.equal(tts[0].body.text, q1, 'the call speaks the question on screen');
          assert.equal(tts[0].body.language, lang);
          assert.match(String(tts[0].body.screenedToken), /^\d{13}\.[a-f0-9]{64}$/, 'the screened-sentence token rides with the question');
          assert.equal(await played(page), 1, 'one playback');
          assert.equal(await page.evaluate(() => window.__recognizers.length), 1, 'the mic never starts by itself after the question');
        });

        // 2. Tap the mic while the question plays → playback stops, dictation starts.
        await step('mic tap stops playback', async () => {
          // Tap once the question is audibly under way (not on its first frame).
          await page.waitForFunction(() => window.__lastAudio && window.__lastAudio.currentTime >= 0.3, null, { timeout: WAIT_MS });
          const before = await page.evaluate(() => ({ paused: window.__lastAudio.paused, ended: window.__lastAudio.ended, at: window.__lastAudio.currentTime }));
          assert.ok(!before.paused && !before.ended, `the question was still playing at the tap (${JSON.stringify(before)})`);
          await page.getByTestId('describe-answer-mic-q1').click();
          await page.getByTestId('describe-answer-mic-q1-recording').waitFor();
          await page.waitForFunction(() => window.__media.events.some((e) => e.type === 'pause' && e.src), null, { timeout: 5000 }).catch(() => {});
          const after = await page.evaluate(() => ({ paused: window.__lastAudio.paused, events: window.__media.events }));
          assert.ok(after.paused && after.events.some((e) => e.type === 'pause' && e.src), `playback paused on the tap ${JSON.stringify(after)}`);
          assert.equal(await page.evaluate(() => window.__recognizers.length), 2, 'dictation started on the tap');
          cell.stoppedAtSeconds = Number(before.at.toFixed(2));
          await page.getByTestId('describe-answer-mic-q1-recording').getByRole('button').click();
          await page.getByTestId('describe-answer-mic-q1').waitFor();
          await page.waitForTimeout(1000);
          assert.equal(await played(page), 1, 'a stopped question does not resume');
        });

        // 3. A typed answer → the next question is silent.
        await step('typed answer stays silent', async () => {
          await page.getByTestId('describe-answer-text').fill(say.typed);
          await page.getByTestId('describe-answer-send').click();
          await page.getByTestId('describe-answer-mic-q2').waitFor({ timeout: WAIT_MS });
          await page.waitForTimeout(2500);
          assert.equal(tts.length, 1, 'no /api/tts call after a typed answer');
          assert.equal(await played(page), 1, 'no playback after a typed answer');
        });

        // 4. A mic answer inside the thread → that question, read aloud once.
        await step('thread mic answer is spoken once', async () => {
          await page.getByTestId('describe-answer-mic-q2').click();
          await page.getByTestId('describe-answer-mic-q2-recording').waitFor();
          await page.evaluate((text) => window.__say(text), say.spoken);
          await page.getByTestId('describe-answer-mic-q2-recording').getByRole('button').click();
          await page.waitForFunction((text) => document.querySelector('[data-testid="describe-answer-text"]')?.value.includes(text.slice(0, 20)), say.spoken, { timeout: WAIT_MS });
          await page.getByTestId('describe-answer-send').click();
          await page.getByTestId('describe-answer-mic-q3').waitFor({ timeout: WAIT_MS });
          await page.waitForFunction(() => window.__media.events.filter((e) => e.type === 'playing' && e.src).length >= 2, null, { timeout: WAIT_MS });
          const q3 = (await page.locator('.describe-turn[data-status="open"] .describe-ask').innerText()).replace(/^.*?:\s*/, '').trim();
          await page.waitForTimeout(3000);
          assert.equal(tts.length, 2, 'one /api/tts call for this question');
          assert.equal(tts[1].body.text, q3, 'the call speaks the question on screen');
          assert.match(String(tts[1].body.screenedToken), /^\d{13}\.[a-f0-9]{64}$/);
          assert.equal(await played(page), 2, 'one playback for this question');
          assert.equal(await page.evaluate(() => window.__recognizers.length), 3, 'the mic never starts by itself');
          await page.screenshot({ path: path.join(out, `${viewport.id}.png`), fullPage: true });
          await page.getByTestId('describe-done').click();
        });
        await step('no device voice, no page errors', async () => {
          assert.deepEqual(await page.evaluate(() => window.__device), [], 'the device voice never speaks a describe question');
          assert.deepEqual(errors, []);
        });
        cell.describeCalls = describeCalls.length;
        cell.tts = tts.map((r) => ({ lang: r.body.language, chars: r.body.text.length, token: !!r.body.screenedToken, ...(liveTts ? { status: r.status, mimeType: r.mimeType, bytes: r.bytes } : {}) }));
        if (liveTts) for (const row of cell.tts) assert.ok(row.status === 200 && row.mimeType === 'audio/mpeg' && row.bytes >= 4096, `${viewport.id}: production audio ${JSON.stringify(row)}`);
        cell.result = 'passed';
        cells.push(cell);
        console.log(JSON.stringify(cell));
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  const report = { result: 'passed', scope: liveTts ? 'Production API and voice; synthetic recognizer and account' : 'Mock API; synthetic recognizer and WAV', base: origin, cells };
  await fs.writeFile(path.join(out, 'result.json'), JSON.stringify(report, null, 2));
  return report;
}

async function waitForServer(base, ms = 60_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try { if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2000) })).ok) return; } catch { /* warming */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`No server answered at ${base}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = (name) => { const at = process.argv.indexOf(name); return at > 0 ? process.argv[at + 1] : undefined; };
  const serve = process.argv.includes('--serve');
  const port = arg('--port') || '4871';
  const base = arg('--base') || `http://localhost:${port}`;
  // A local server must allow its own origin (APP_URL / CORS_ORIGINS = the base).
  if (/arborparentingapp\.com|\.web\.app|run\.app/.test(base)) throw new Error('Production runs through scripts/describe-voice-production.mts (signed, disposable account).');
  let server = null;
  const watchdog = setTimeout(() => { console.error('describe-voice-browser: timed out'); server?.kill('SIGTERM'); process.exit(1); }, 6 * 60_000);
  try {
    if (serve) {
      const busy = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2000) }).then(() => true, () => false);
      if (busy) throw new Error(`Port ${port} already answers; stop that server (by its PID) or pass --base without --serve.`);
      server = spawn(process.execPath, ['dist/server.cjs'], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, PORT: port, MODEL_PROVIDER: 'mock', MEMORY_ADAPTER: 'local', ENABLE_LOCAL_MEMORY_ADAPTER: 'true', REQUIRE_AUTH: 'false', ARBOR_ENV: 'local', NODE_ENV: 'production', TTS_PROVIDER: '', APP_URL: base, CORS_ORIGINS: base } });
    }
    await waitForServer(base);
    const report = await runDescribeVoiceCheck({ base, child: { id: 'synthetic-describe-child', name: 'Noa', strengths: [], challenges: [], interests: [] } });
    console.log(JSON.stringify({ result: report.result, scope: report.scope, cells: report.cells.length }));
  } finally {
    clearTimeout(watchdog);
    server?.kill('SIGTERM');
  }
}
