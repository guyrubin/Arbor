/** The practice baseline needs a morning with no open plan. The general demo
 * intentionally has a plan, so its valid record lead must remain untouched.
 * Only the existing synthetic child's plan storage and business Date change;
 * all controls, chooser logic, persistence, timers and animation clocks are real. */
import { installConfirmedDate, restoreConfirmedDate } from './confirmed-date-clock.mjs';

export const PRACTICE_FIXTURE = 'synthetic-morning-without-open-plan';

export function practiceClockScript(bundle) {
  const seededAt = Date.parse(bundle.seededAt);
  if (!Number.isFinite(seededAt)) throw new Error('SYNTHETIC_PRACTICE_DATE_REQUIRED');
  const day = new Date(seededAt);
  // 08:00 or 09:00 in the capture's Asia/Jerusalem timezone, on the seed day.
  const epoch = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 6);
  return `if (new URLSearchParams(location.search).get('capturePractice') === '1') { (${installConfirmedDate.toString()})(${epoch}); }`;
}

/** Run only after the real demo hydrator. [] suppresses the sandbox default
 * plan seed through its ordinary collection seam, without forcing a lead. */
export function preparePracticePlan({ childId }) {
  if (!/^[\w-]{1,100}$/.test(childId) || localStorage.getItem('arbor.activeChildId') !== childId) throw new Error('SYNTHETIC_PRACTICE_CHILD_REQUIRED');
  const key = `arbor.actionPlans.${childId}`;
  const previous = localStorage.getItem(key);
  localStorage.setItem(key, '[]');
  return { key, previous };
}

export function restorePracticePlan({ key, previous }) {
  if (!/^arbor\.actionPlans\.[\w-]{1,100}$/.test(key)) throw new Error('SYNTHETIC_PRACTICE_KEY_REQUIRED');
  if (previous === null) localStorage.removeItem(key);
  else localStorage.setItem(key, previous);
}

// Measure the rendered text, including the hidden remainder of a line-clamped
// paragraph. Scrolling the page is fine. Clipping content inside the card is not.
export function practiceLayout(card) {
  const find = id => card.querySelector(`[data-testid="practice-${id}"]`);
  const instruction = find('do')?.closest('h2') ?? find('do') ?? find('title');
  const example = find('say');
  const start = find('try');
  const answers = find('answers');
  const full = el => {
    if (!el?.innerText.trim() || !el.clientHeight || !el.clientWidth) return false;
    const text = document.createRange();
    text.selectNodeContents(el);
    const r = text.getBoundingClientRect();
    for (let box = el; card.contains(box); box = box.parentElement) {
      const bounds = box.getBoundingClientRect();
      const style = getComputedStyle(box);
      if (style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
      if (style.overflowY !== 'visible' && (r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1)) return false;
      if (style.overflowX !== 'visible' && (r.left < bounds.left - 1 || r.right > bounds.right + 1)) return false;
    }
    return el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
  };
  const before = (a, b) => !!a && !!b && a.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1
    && !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  return {
    instruction: full(instruction),
    example: full(example) && card.querySelectorAll('[data-testid="practice-say"]').length === 1,
    order: before(instruction, example) && before(example, start) && before(start, answers),
    primary: !!start?.hasAttribute('data-primary-move') && card.querySelectorAll('[data-primary-move]').length === 1,
  };
}

// Inspect only the active synthetic child's record for this local day. Do not
// put ids, names or practice text in capture diagnostics.
export function practiceOutcome() {
  const child = localStorage.getItem('arbor.activeChildId');
  const day = new Date();
  const key = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const rows = JSON.parse(localStorage.getItem(`arbor.actionLoops.${child}`) ?? '[]')
    .filter(row => row.id === `practice.${child}.${key}`);
  if (!rows.length) return null;
  if (rows.length !== 1 || rows[0].source !== 'practice' || rows[0].status !== 'completed') return 'invalid';
  return rows[0].outcome ?? 'did';
}

export async function collectPracticeStates({ page, fixture, load, screen, check, visible, byId }) {
  const practice = byId('practice-card');
  let practiceId, previousPlan;
  const run = (state, action) => screen('overview', state, async cell => {
    cell.fixture = PRACTICE_FIXTURE;
    await action(cell);
    const clock = await page.evaluate(() => window.__arborConfirmedDateClock?.snapshot() ?? null);
    check(cell, 'PRACTICE_DATE_ONLY_NATIVE_TIMING', clock?.nativeTimingPreserved === true, clock);
  });
  const dependent = reached => { if (!reached) throw new Error('DEPENDENT_STATE_UNREACHED'); };
  const layout = async cell => {
    const observed = await practice.evaluate(practiceLayout);
    check(cell, 'PRACTICE_FULL_INSTRUCTION_AND_EXAMPLE', Object.values(observed).every(Boolean), observed);
  };
  try {
    const ready = await run('practice-compact', async cell => {
      previousPlan = await page.evaluate(preparePracticePlan, { childId: fixture.childId });
      await load('overview', { practiceFixture: true });
      await visible(cell, 'PRACTICE_VISIBLE', practice);
      practiceId = await practice.getAttribute('data-practice-id');
      check(cell, 'PRACTICE_ACTION_FIRST', await practice.getAttribute('data-presentation') === 'action-first');
      check(cell, 'PRACTICE_DETAILS_CLOSED', !await byId('practice-details').evaluate(el => el.open));
      await visible(cell, 'PRACTICE_OUTCOMES_VISIBLE', byId('practice-answers'));
      await visible(cell, 'PRACTICE_TRY_VISIBLE', byId('practice-try'));
      await layout(cell);
      check(cell, 'PRACTICE_UNANSWERED', await page.evaluate(practiceOutcome) === null);
    });
    await run('practice-details', async cell => {
      dependent(ready);
      await byId('practice-try').click();
      await visible(cell, 'PRACTICE_GUIDE_VISIBLE', byId('practice-guide'));
      check(cell, 'PRACTICE_PREVIEW_ONLY', await page.evaluate(practiceOutcome) === null && !await byId('composer-listening').isVisible());
      await page.keyboard.press('Escape');
      await byId('practice-guide').waitFor({ state: 'hidden' });
      check(cell, 'PRACTICE_DISMISS_NO_SAVE', await page.evaluate(practiceOutcome) === null && !await byId('practice-receipt').isVisible());
      await byId('practice-details').locator('summary').click();
      check(cell, 'PRACTICE_DETAILS_OPEN', await byId('practice-details').evaluate(el => el.open));
      await layout(cell);
      await byId('practice-details').scrollIntoViewIfNeeded();
      check(cell, 'PRACTICE_ID_UNCHANGED', await practice.getAttribute('data-practice-id') === practiceId);
    });
    const outcome = await run('practice-outcome', async cell => {
      dependent(ready); await byId('practice-answers').locator('[data-answer="did"]').click();
      await visible(cell, 'PRACTICE_RECEIPT_VISIBLE', byId('practice-receipt'));
      await visible(cell, 'PRACTICE_UNDO_VISIBLE', byId('practice-undo'));
      check(cell, 'PRACTICE_ONE_CONFIRMED_OUTCOME', await page.evaluate(practiceOutcome) === 'did');
      check(cell, 'PRACTICE_ANSWERS_REPLACED', await byId('practice-answers').count() === 0);
    });
    await run('practice-undo', async cell => {
      dependent(outcome); await byId('practice-undo').click();
      await visible(cell, 'PRACTICE_OUTCOMES_RESTORED', byId('practice-answers'));
      check(cell, 'PRACTICE_RECEIPT_REMOVED', await byId('practice-receipt').count() === 0);
      check(cell, 'PRACTICE_UNDO_CLEARS_OUTCOME', await page.evaluate(practiceOutcome) === null);
      check(cell, 'PRACTICE_SAME_CARD', await practice.getAttribute('data-practice-id') === practiceId);
    });
  } finally {
    await page.evaluate(restoreConfirmedDate);
    if (previousPlan) await page.evaluate(restorePracticePlan, previousPlan);
  }
}
