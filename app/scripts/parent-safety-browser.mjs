#!/usr/bin/env node
/**
 * Local-only B-ASKJB-48/49 and B-GA-05 rehearsal. Use a seeded demo family and
 * MODEL_PROVIDER=mock with ARBOR_ENV=local. Use a dedicated local sandbox
 * seeded via npm run seed:demo -- --apply, with MEMORY_ADAPTER=local and
 * ENABLE_LOCAL_MEMORY_ADAPTER=true. Serve the built app, then run from app/
 * with Playwright Chromium installed (or set CHROMIUM_EXECUTABLE_PATH).
 * BASE_URL=http://127.0.0.1:3000 node --import tsx scripts/parent-safety-browser.mjs
 * No actual mic, third-party requests, calls to helplines, or live models.
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { detectMarket } from '../src/lib/attribution.ts';
import { isIncidentType } from '../src/content/behaviorTaxonomy.ts';
import { careSafetyLines } from '../src/safety/safetyLines.ts';
import { translate } from '../src/lib/i18n.ts';

const base = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
async function local(path) {
  const response = await fetch(base + path, { redirect: 'error' });
  assert(response.ok);
  return response.json();
}
assert.equal((await local('/api/health')).env, 'local');
const family = await local('/sandbox/demo-family.json');
assert(family.parent?.demo && family.child?.demo);
const out = resolve(process.env.OUT || 'sweeps/parent-safety');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--disable-dev-shm-usage'],
});
const results = [];

function install({ lang, requestLang }) {
  localStorage.setItem('arbor.uiLang', lang);
  localStorage.setItem('arbor.aiLang', requestLang);
  const audio = window.testAudio = { starts: 0, live: 0, stopped: 0, spoken: [], listening: false };
  let current;
  class Recognition {
    start() {
      current = this;
      audio.starts++;
      audio.listening = true;
      queueMicrotask(() => { this.onstart?.(); this.onaudiostart?.(); });
    }
    stop() {
      if (current !== this) return;
      current = null;
      audio.listening = false;
      this.onend?.();
    }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = undefined;
  window.webkitSpeechRecognition = Recognition;
  window.sayFixture = text => {
    const rec = current;
    rec.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: true })] });
    rec.stop();
  };
  navigator.mediaDevices.getUserMedia = async () => {
    audio.live++;
    const track = { stop: () => { audio.stopped++; } };
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  };
  if (window.speechSynthesis) window.speechSynthesis.speak = utterance => {
    audio.spoken.push(utterance.text);
    queueMicrotask(() => utterance.onend?.());
  };
}

async function run(context, result) {
  const { lang, requestLang, width, scenario, id } = result;
  const he = lang === 'he';
  const child = family.locales[lang].child;
  const sibling = family.locales[lang].siblings[0].child;
  assert(child.demo && sibling.demo);
  const errors = [];
  // Hold the proposal until the short response is fully consumed and the
  // browser has rendered it. No sleeps or network timing assumptions.
  const voiceEnded = Promise.withResolvers();
  const requests = [];
  result.requests = requests;
  const crisis = { error: 'Professional support recommended', escalationCategory: 'self_harm' };
  const concern = scenario.endsWith('concern');
  const words = concern
    ? he ? 'הם רבו על הקוביות וצעקו אחד על השני בחדר' : 'They shouted and fought over the blocks in the room'
    : he ? 'היא ואחותה קראו ספר שלם ביחד על הספה בערב' : 'She and her sister read a whole book together on the sofa';
  const label = concern ? (he ? 'ריב בין אחים' : 'Fight with sister')
    : (he ? 'אחים קוראים ביחד' : 'Sister reading together');
  await context.addInitScript(install, { lang, requestLang });
  await context.routeWebSocket(() => true, socket => { if (new URL(socket.url()).host !== new URL(base).host) errors.push('external socket'); });
  await context.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base) return route.abort();
    const path = url.pathname;
    if (path === '/api/live/availability') return route.fulfill({ json: { available: scenario === 'live-409' } });
    if (req.method() === 'POST' && path.startsWith('/api/')) {
      if (['/api/voice','/api/live/token','/api/conversation/proposals','/api/extract-log','/api/tts'].includes(path)) requests.push(path);
      if (['/api/voice', '/api/conversation/proposals', '/api/live/token', '/api/extract-log'].includes(path)
        && req.postDataJSON().language !== requestLang) errors.push('wrong request language');
      if (path === '/api/extract-log') {
        if (scenario === 'capture-409') return route.fulfill({ status: 409, json: crisis });
        const payload = req.postDataJSON();
        if (!payload.milestoneCandidateIds && payload.message !== words) errors.push('wrong draft');
        return route.fulfill({ json: { behaviorType: label, intensity: 4, durationMinutes: 6,
          trigger: concern ? words : 'Generated trigger', response: 'Generated response', notes: 'Generated notes' } });
      }
      if (path === '/api/conversation/proposals') {
        if (scenario === 'proposal-409') {
          await voiceEnded.promise;
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
          if (await page.evaluate(() => window.testAudio.starts !== 1)) errors.push('premature restart');
          return route.fulfill({ status: 409, json: crisis });
        }
        if (scenario === 'proposal-offline') return route.abort('internetdisconnected');
        return route.fulfill({ json: { proposals: [] } });
      }
      if (path === '/api/live/token') return route.fulfill({ status: 409, json: crisis });
      if (path === '/api/voice') {
        if (scenario === 'voice-truncated') return route.fulfill({ contentType: 'text/event-stream', body: ': ended\n\n' });
        if (scenario === 'voice-409' || scenario === 'voice-mixed') return route.fulfill({ status: 409, json: crisis });
        const data = scenario === 'voice-done' ? { escalation: 'self_harm' } : {};
        return route.fulfill({ contentType: 'text/event-stream', body: 'event: done\ndata: ' + JSON.stringify(data) + '\n\n' });
      }
      if (path === '/api/tts') return route.fulfill({ status: 503, json: {} });
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('requestfinished', request => {
    if (request.url() === base + '/api/voice') voiceEnded.resolve();
  });
  page.on('pageerror', () => errors.push('page error'));
  const by = id => page.getByTestId(id);
  const control = async button => {
    if (width < 500) return button.tap();
    await button.focus();
    await page.keyboard.press('Enter');
  };
  const say = async text => {
    await page.waitForFunction(() => window.testAudio.listening);
    await page.evaluate(message => window.sayFixture(message), text);
  };
  const frame = async name => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      await Promise.allSettled(document.getAnimations().filter(a => a.playState === 'running' &&
        a.effect.getComputedTiming().endTime < 2000).map(a => a.finished));
    });
    await page.screenshot({ path: resolve(out, id + '-' + name + '.png') });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  };
  const logs = async (id = child.id) => page.evaluate(id =>
    JSON.parse(localStorage.getItem('arbor.behaviorLogs.' + id) || '[]'), id);
  const verifyHelp = async testId => {
    const help = by(testId);
    await help.waitFor();
    assert.equal(await help.getAttribute('data-request-lang'), requestLang);
    // A Hebrew first visit attributes the demo family to Israel. In mixed
    // mode the market selects the directory and the request labels the links.
    const market = await page.evaluate(() => JSON.parse(localStorage.getItem('arbor.attribution') || '{}').market);
    assert.equal(market, detectMarket('/', lang));
    result.market = market;
    const expected = careSafetyLines(market === 'il' ? market : requestLang);
    const lines = [expected.emergency, expected.talk].filter(Boolean);
    const links = help.locator('a[href^="tel:"]');
    assert.equal(await links.count(), lines.length);
    assert(lines.length > 0);
    for (const [index, line] of lines.entries()) {
      const link = links.nth(index);
      assert.equal(await link.getAttribute('lang'), requestLang);
      assert.equal(await link.getAttribute('dir'), requestLang === 'he' ? 'rtl' : 'ltr');
      assert.equal(await link.getAttribute('href'), 'tel:' + line.tel);
      assert((await link.innerText()).includes(translate(requestLang, 'elev.safety.helpline.' + line.id)));
      assert((await link.boundingBox()).height >= 44);
    }
  };
  await page.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 80000 });
  await by('line-input').waitFor({ timeout: 45000 });
  assert.equal(await page.locator('html').getAttribute('dir'), he ? 'rtl' : 'ltr');
  const before = await logs();
  const other = await logs(sibling.id);
  if (/^(typed|dictated|capture)-/.test(scenario)) {
    const dictate = !scenario.startsWith('typed');
    await by('line-input').click();
    await page.locator('[data-line-quick="' + (dictate ? 'voice' : 'write') + '"]').click();
    const plain = by('quicklog-moment-form');
    const source = by('keep-provenance-chip');
    await plain.waitFor();
    if (dictate) {
      await say(words);
      await page.waitForFunction(() => !document.querySelector('[data-testid=quicklog-moment-form] button[type=submit]:disabled'));
    } else if (concern) {
      await plain.getByRole('checkbox').click();
      await page.locator('#quick-log-type').selectOption('Sibling Conflict');
      await page.locator('#quick-log-trigger').fill(words);
      await page.locator('#quick-log-trigger').press('Enter');
    } else {
      await page.locator('#quick-log-moment').fill(words);
    }
    if (scenario === 'capture-409') {
      await verifyHelp('quicklog-urgent-support');
      assert.equal(await plain.count(), 0);
      await frame('stopped');
      await control(by('quicklog-escalation').getByRole('button').last());
      await verifyHelp('line-urgent-support');
      assert.deepEqual(await logs(), before);
    } else {
      if (concern) {
        await source.waitFor();
        const intensity = by('review-intensity-word');
        await intensity.waitFor();
        if (!dictate) {
          const initial = await intensity.innerText();
          await control(intensity.locator('..').getByRole('button').first());
          assert.notEqual(await intensity.innerText(), initial);
        }
      } else {
        assert.equal(await page.locator('#quick-log-moment').inputValue(), words);
        assert.equal(await by('review-intensity-word').count(), 0);
        assert.equal(await source.count(), 0);
      }
      assert.deepEqual(await logs(), before);
      await frame('review');
      const form = concern ? page.locator('form').filter({ has: source }) : plain;
      await control(form.locator('button[type=submit]'));
      await by('quicklog-reply').waitFor();
      await frame('saved');
      const saved = await logs();
      const rows = saved.filter(row => !before.some(old => old.id === row.id));
      assert.equal(rows.length, 1);
      const [row] = rows;
      assert.equal(row.trigger, words);
      assert.equal(row.behaviorType, concern ? 'Sibling Conflict' : 'Moment');
      if (concern) {
        assert.equal(row.contentSource, 'ai_draft');
        assert.equal(row.intensity, dictate ? 4 : 3);
      } else {
        assert(!('intensity' in row || 'contentSource' in row));
        assert(!JSON.stringify(row).includes('Generated'));
      }
      if (!concern) {
        assert.equal(await by('quicklog-reply-words').innerText(), words);
        await control(by('quicklog-reply-moments'));
        await page.waitForURL(/timeline|moments/);
      } else await control(by('quicklog-reply-done'));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await by('line-input').waitFor();
      assert.deepEqual(await logs(), saved);
      if (!concern) await page.getByText(words, { exact: false }).first().waitFor();
      await frame('reloaded');
      const incidentCount = logs => logs.filter(item => isIncidentType(item.behaviorType)).length;
      result.incidentDelta = incidentCount(await logs()) - incidentCount(before);
      assert.equal(result.incidentDelta, concern ? 1 : 0);
      assert.deepEqual(saved.filter(item => item.id !== row.id), before);
      result.kind = row.behaviorType;
      result.edited = concern && !dictate;
    }
  } else {
    await by('line-voice').click();
    const panel = page.locator('.companion-conversation:not([hidden])');
    await panel.waitFor();
    const mic = panel.locator('.companion-live-button');
    await by('voice-provider-notice').waitFor();
    await mic.click();
    if (scenario !== 'live-409') await say(words);
    const ordinary = scenario === 'voice-ok';
    const recover = scenario === 'voice-truncated' || scenario === 'proposal-offline';
    const help = by('voice-crisis-support');
    try {
      if (ordinary) await page.waitForFunction(() => window.testAudio.starts === 2 && window.testAudio.listening);
      else if (recover) await by('microphone-recovery').waitFor();
      else await help.waitFor({ timeout: 4500 });
    }
    finally { result.mic = await page.evaluate(() => {
      const { starts, listening, live, stopped } = window.testAudio;
      return { starts, listening, live, stopped };
    }); }
    if (ordinary || recover) assert.equal(await help.count(), 0);
    else await verifyHelp('voice-crisis-support');
    if (!ordinary) assert.equal(await mic.getAttribute('aria-pressed'), 'false');
    const sound = await page.evaluate(() => window.testAudio);
    assert.equal(sound.starts, scenario === 'live-409' ? 0 : ordinary ? 2 : 1);
    assert.equal(sound.listening, ordinary);
    for (const path of ['/api/voice', '/api/conversation/proposals', '/api/live/token']) {
      const live = path === '/api/live/token';
      assert.equal(requests.filter(item => item === path).length, Number(live === (scenario === 'live-409')));
    }
    assert.equal(sound.live, scenario === 'live-409' ? 1 : 0);
    assert.equal(sound.stopped, sound.live);
    assert.deepEqual(sound.spoken, []);
    assert(!requests.includes('/api/tts'));
    await frame(ordinary ? 'resumed' : recover ? 'recovery' : 'stopped');
    if (recover) {
      await control(by('microphone-recovery').getByRole('button').first());
      await page.waitForFunction(() => window.testAudio.starts === 2 && window.testAudio.listening);
    }
    if (ordinary || recover) {
      await control(page.getByRole('button', { name: translate(lang, 'coach.voice.backToChat'), exact: true }));
      await by('voice-ai-identity').waitFor({ state: 'hidden' });
    }
    await control(panel.locator('.companion-conversation-heading > button').last());
    await panel.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => !window.testAudio.listening);
    if (ordinary || recover) assert.equal(await by('line-crisis').count(), 0);
    else {
      await verifyHelp('line-urgent-support');
      await frame('handoff');
      const input = by('line-input');
      assert.equal(await input.getAttribute('aria-expanded'), 'false');
      if (scenario === 'voice-409') {
        if (width < 500) await input.tap();
        else await input.press('ArrowDown');
        assert.equal(await input.getAttribute('aria-expanded'), 'true');
        await input.press('Escape');
        assert.equal(await input.getAttribute('aria-expanded'), 'false');
        await verifyHelp('line-urgent-support');
      }
      await control(by('line-crisis-close'));
      await by('line-crisis').waitFor({ state: 'hidden' });
    }
    assert.deepEqual(await logs(), before);
  }
  assert.deepEqual(await logs(sibling.id), other);
  assert.deepEqual(errors, []);
  result.passed = true;
}

const cases = ['typed-neutral', 'dictated-neutral', 'typed-concern', 'dictated-concern',
  'capture-409', 'voice-409', 'proposal-409', 'voice-done', 'live-409',
  'voice-mixed', 'voice-ok', 'voice-truncated', 'proposal-offline'];
try {
  for (const lang of ['en', 'he']) for (const width of [375, 390, 1440]) for (const scenario of cases) {
    const id = [lang, width, scenario].join('-');
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(id)) continue;
    const requestLang = scenario === 'voice-mixed' ? (lang === 'he' ? 'en' : 'he') : lang;
    const result = { id, lang, requestLang, width, scenario, passed: false };
    results.push(result);
    const context = await browser.newContext({
      viewport: { width, height: width === 375 ? 812 : width === 390 ? 844 : 900 }, hasTouch: width < 500,
      locale: lang === 'he' ? 'he-IL' : 'en-GB', reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    try {
      await run(context, result);
      console.log(id, 'PASS');
    } catch (error) {
      process.exitCode = 1;
      console.error(id, error.stack.slice(0, 430));
      const page = context.pages()[0];
      if (page) {
        await page.screenshot({ path: resolve(out, id + '-failure.png') }).catch(() => {});
      }
    } finally {
      await context.close();
      await writeFile(resolve(out, 'results.json'), JSON.stringify(results, null, 2) + '\n');
    }
  }
  assert(results.length);
} finally {
  await browser.close();
}
