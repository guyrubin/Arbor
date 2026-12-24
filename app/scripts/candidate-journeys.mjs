/**
 * B-GA-39. Drive the web bundle shipped in the candidate image, under its
 * own CSP. The Docker build has no Hosting keys, so profiles stay local.
 * Only the shell, static assets and the revision probe go to the candidate.
 * The production job separately proves Describe and voice on the tagged API.
 * Run from app with a built mock server or a candidate tagged by the workflow.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { RELEASE_VIEWPORTS } from './capture/release-config.mjs';
import { DESCRIBE_SCRIPT, instruments, syntheticWav } from './describe-voice-browser.mjs';
import { validateTarget, verifyCandidate } from './post-deploy-smoke.mjs';

const childId = 'synthetic-release';
const audio = syntheticWav().toString('base64');
const entitlement = { plan: 'plus', limits: { coachMessagesPerDay: null, maxChildren: 6, professionalReports: true, advancedPlans: true, coParentSeats: 1 }, enforced: false, usage: { coachMessagesToday: 0 }, status: 'active', isAdmin: false, cohort: 'family', trialDays: 14, accessEnded: false, currencies: ['EUR'] };
const readOnly = {
  '/api/tts': { configured: true },
  '/api/entitlement': entitlement,
  '/api/live/availability': { available: false },
  '/api/plans/visibility': { reviewed: {}, composable: {}, admin: false },
  ['/api/memory/' + childId]: { items: [] },
};

async function cell(browser, origin, { id, lang, w, h }) {
  const he = lang === 'he';
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: id.startsWith('mobile-'),
    locale: he ? 'he-IL' : 'en-US', serviceWorkers: 'block', reducedMotion: 'reduce' });
  const errors = [];
  const title = he ? 'יום ספורט' : 'Sports day';
  const say = DESCRIBE_SCRIPT[lang];
  const question = he ? 'מה עוזר בדרך הביתה?' : 'What helps on the way home?';
  const token = Date.now() + 60000 + '.' + 'a'.repeat(64);
  let extracts = 0, drafts = 0;
  const spoken = [];
  try {
    await context.addInitScript(instruments, { lang });
    await context.addInitScript((id) => {
      localStorage.setItem('arbor.children', JSON.stringify([{ id, name: 'Noa', age: 5, gender: 'girl',
        languages: ['English'], strengths: [], challenges: [], schoolContext: '' }]));
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
        window.__mediaAttempted = true;
        throw new Error('No media devices in the release fixture');
      };
    }, childId);
    await context.routeWebSocket('**/*', ws => { errors.push('socket'); return ws.close(); });
    await context.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname;
      const method = req.method();
      if (url.origin === origin && !req.redirectedFrom()) {
        if (method === 'GET') {
          if (Object.hasOwn(readOnly, path)) return route.fulfill({ json: readOnly[path] });
          // Never request the public legacy proof identity, even in a local rehearsal.
          if (path.startsWith('/_proof/') || path === '/sandbox/demo-family.json') return route.fulfill({ status: 204 });
          if (path === '/' || path.startsWith('/audio/kid/') || (!path.startsWith('/api/') && ['image', 'media', 'font', 'stylesheet', 'script', 'manifest'].includes(req.resourceType()))) {
            return route.continue();
          }
        }
        if (method === 'POST' && path === '/api/family-plan/extract') {
          const body = req.postDataJSON();
          if (body.language !== lang || !body.text.includes(title)) errors.push('extract input');
          extracts++;
          return route.fulfill({ json: { items: [{ kind: 'event', title, date: body.today, time: '09:00', sourceLine: title }], lineCount: 1 } });
        }
        if (method === 'POST' && path === '/api/describe-child') {
          const body = req.postDataJSON();
          if (body.language !== lang || body.childProfile?.id !== childId) errors.push('describe scope');
          drafts++;
          return route.fulfill({ json: { items: [], nextQuestion: drafts === 1 ? question : he ? 'מה ננסה מחר?' : 'What could we try tomorrow?', nextQuestionLang: lang, nextQuestionToken: token } });
        }
        if (method === 'POST' && path === '/api/tts') {
          const body = req.postDataJSON();
          spoken.push({ text: body.text, token: body.screenedToken, lang: body.language });
          return route.fulfill({ json: { audio, mimeType: 'audio/wav' } });
        }
      }
      errors.push('unexpected ' + method + ' ' + req.resourceType() + ' ' + path.split('/').slice(0, 3).join('/'));
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    page.on('pageerror', () => errors.push('uncaught page error'));
    page.on('response', r => { if (r.status() >= 300 && r.status() !== 304) errors.push('HTTP ' + r.status()); });
    const test = name => page.getByTestId(name).filter({ visible: true });
    await page.goto(origin + '/#/family-plan', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: he ? 'הוספת הודעה מהגן' : 'Add a school message' }).first().click();
    await page.locator('#fp-message').fill(title + ' 09:00');
    await page.getByRole('button', { name: he ? 'מציאת התאריכים' : 'Find the dates' }).click();
    await test('family-review-row').filter({ hasText: title }).waitFor();
    assert.equal(extracts, 1);
    await page.getByRole('button', { name: he ? 'לא עכשיו' : 'Not now', exact: true }).click();
    await test('family-review-row').waitFor({ state: 'hidden' });
    await page.goto(origin + '/#/profile');
    // B-GA-11. Compare release alone with a repeated keydown after focus moves.
    // Neither may open the microphone or consume the first-use notice.
    for (const repeat of [false, true]) {
      await test('about-voice').focus();
      await page.keyboard.down('Enter');
      try {
        await page.waitForFunction(() => document.activeElement?.dataset.testid === 'describe-mic');
        if (repeat) await page.keyboard.down('Enter');
      } finally {
        await page.keyboard.up('Enter');
      }
      assert.equal(await page.evaluate(() => window.__recognizers.length), 0);
      assert.equal(await page.evaluate(() => localStorage.getItem('arbor.voiceDoor.dataUseSeen')), null);
      assert.equal(await test('describe-mic-data-use').isVisible(), true);
      assert.equal(await test('describe-mic').evaluate(el => el === document.activeElement), true);
      await page.keyboard.press('Escape');
      await test('tell-arbor-more').waitFor({ state: 'hidden' });
    }
    await test('about-voice').click();
    assert.equal(await page.locator('html').getAttribute('dir'), he ? 'rtl' : 'ltr');
    await test('describe-mic').click();
    await test('describe-mic-recording').waitFor();
    await page.evaluate(text => window.__say(text), say.opening);
    await test('describe-mic-recording').getByRole('button').click();
    await page.waitForFunction(text => document.querySelector('[data-testid="describe-text"]')?.value.includes(text), say.opening);
    await test('describe-play-back').click();
    await test('describe-answer-mic-q1').waitFor({ timeout: 25000 });
    await page.waitForFunction(() => window.__lastAudio?.currentTime >= 0.2 && !window.__lastAudio.paused);
    assert.ok((await page.locator('.describe-turn[data-status="open"] .describe-ask').innerText()).includes(question));
    await test('describe-answer-mic-q1').click();
    await test('describe-answer-mic-q1-recording').waitFor();
    await page.waitForFunction(() => window.__lastAudio.paused && !window.__lastAudio.ended);
    await test('describe-answer-mic-q1-recording').getByRole('button').click();
    await test('describe-answer-mic-q1').waitFor();
    await test('describe-answer-text').fill(say.typed);
    await test('describe-answer-send').click();
    await test('describe-answer-mic-q2').waitFor({ timeout: 25000 });
    await page.waitForTimeout(1000); // let any unintended automatic speech begin
    await page.keyboard.press('Escape');
    await test('tell-arbor-more').waitFor({ state: 'hidden' });
    assert.equal(drafts, 2);
    assert.deepEqual(spoken, [{ text: question, token, lang }]);
    assert.equal(await page.evaluate(() => window.__media.events.filter(e => e.type === 'playing' && e.src).length), 1);
    assert.deepEqual(await page.evaluate(() => window.__device), []);
    await test('kids-studio-button').click();
    await test('kids-studio-start').click();
    await test('hero-step-continue').click();
    await page.locator('[data-kid-handover-go]').click();
    const portal = page.locator('[data-studio3-portal]').first();
    await portal.waitFor();
    const room = await portal.getAttribute('data-studio3-portal');
    await portal.click();
    await page.locator('[data-studio3-room="' + room + '"]').waitFor();
    const exit = page.locator('[data-kid-exit-caption]:visible').locator('xpath=preceding-sibling::button');
    await exit.click({ delay: 3200 });
    const challenge = page.locator('[role="dialog"][aria-labelledby="parent-challenge-title"]');
    await challenge.waitFor();
    const math = /^(\d+)\s*\+\s*(\d+)\s*=/.exec(await challenge.locator('form [dir="ltr"] > span').innerText());
    assert.ok(math, 'expected the synthetic parent challenge');
    await challenge.locator('input').fill(String(Number(math[1]) + Number(math[2])));
    await challenge.locator('button[type="submit"]').click();
    await page.locator('[data-kid-mode-layer]').first().waitFor({ state: 'detached' });
    await test('kids-studio-button').waitFor();
    assert.equal(await page.evaluate(() => window.__recognizers.length), 2);
    assert.equal(await page.evaluate(() => !!window.__mediaAttempted), false);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ id, extracts, drafts, describeReadAloud: 1, room, handback: true }));
  } catch (err) {
    throw new Error(id + ' failed ' + errors.join(', ') + ' ' + err.message);
  } finally { await context.close(); }
}

export async function checkJourneys(host, sha) {
  const origin = validateTarget(host, sha);
  await verifyCandidate(origin, sha);
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--disable-dev-shm-usage', '--disable-gpu', '--autoplay-policy=user-gesture-required'] });
  try {
    for (const viewport of RELEASE_VIEWPORTS) await cell(browser, origin, viewport);
    await verifyCandidate(origin, sha);
    console.log(JSON.stringify({ sha, cells: RELEASE_VIEWPORTS.length, scope: 'Candidate client, synthetic API and recognition' }));
  } finally { await browser.close(); }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  await checkJourneys(process.argv[2], process.argv[3]);
}
