import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { KEPT_SEARCH_STATES, KEPT_SEARCH_LIMITATIONS, KEPT_SEARCH_LEARN, KEPT_SEARCH_QUERIES, keptSearchFixture } from './capture/kept-search-contract.mjs';
import { installKeptCaptureProbe, finishKeptCaptureProbe } from './capture/kept-capture-states.mjs';
import { observeKeptPixelTarget } from './capture/kept-search-states.mjs';
import * as normalizedCapture from './capture/normalized-search-states.mjs';
import { releaseMatrix, releaseCell, captureDeadlineMs, RELEASE_MATRIX } from './capture/release-config.mjs';
import { expectedReleaseInteractionStates, missingReleaseInteractionEvidence } from './capture/release-interactions.mjs';
import { CONFIRMED_ACTION_STATES } from './capture/confirmed-actions-contract.mjs';
import { RECORD_STATES } from './capture/record-contract.mjs';
import { CDC_MILESTONES } from '../src/lib/milestoneData';
import { CHILD_SUBCOLLECTIONS } from '../src/lib/childData';
import { keptThings } from '../src/lib/kept/keptThings';
import { parentWritten } from '../src/lib/kept/parentWritten';
import { normalizeSearchText } from '../src/lib/searchNormalize';
import { searchLearnCards } from '../src/learn/learnLibrary';
import { LEARN_CARDS } from '../src/learn/learnCards';
import { searchCatalog, getSearchIndex } from '../src/lib/searchIndex';
import { placeForTab } from '../src/lib/companionPlaces';
import { HASH_ALIASES, RETIRED_ROUTES, ROUTE_IDS } from '../src/lib/routes';
import { translate } from '../src/lib/i18n';
const root = path.resolve(__dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const body = () => ({ child: { id: 'synthetic-child', name: 'Capture Child', demo: true, age: 4, birthDate: '2022-01-01' }, collections: { behaviorLogs: [], milestones: [{ ...CDC_MILESTONES[0] }], actionLoops: [], keepsakes: [], langObs: [] } });
const bundle = () => ({ parent: { demo: true }, ...body(), version: 'synthetic', seededAt: '2026-10-10', locales: { en: body(), he: body() } });
const identity = { sourceSha: 'a'.repeat(40), sourceTreeSha: 'b'.repeat(40) };

describe('bounded additive kept capture and search contract, no browser', () => {
  it('adds precisely 116 cells while preserving every previous release manifest', () => {
    expect(KEPT_SEARCH_STATES).toHaveLength(29);
    expect(new Set(KEPT_SEARCH_STATES.map((s: any) => s.state)).size).toBe(29);
    expect(RELEASE_MATRIX).toHaveLength(8);
    expect(RECORD_STATES).toHaveLength(49);
    expect(CONFIRMED_ACTION_STATES).toHaveLength(49);
    expect(releaseMatrix('confirmed-actions-release')).toHaveLength(16);
    const matrix = releaseMatrix('kept-search-only');
    expect(matrix.map((s: any) => s.viewport)).toEqual(['mobile-en', 'mobile-he', 'desktop-en', 'desktop-he']);
    expect(releaseMatrix('kept-search-release')).toEqual([...matrix, ...releaseMatrix('confirmed-actions-release')]);
    for (const spec of matrix) {
      const cell = releaseCell(spec);
      expect(captureDeadlineMs(cell)).toBe(600000);
      expect(expectedReleaseInteractionStates('kept-search', cell.viewport)).toHaveLength(29);
    }
  });
  it('cannot pass missing, failed, wrong-source, or screenshot-only evidence', () => {
    const viewport = releaseCell(releaseMatrix('kept-search-only')[0]).viewport;
    const expected = expectedReleaseInteractionStates('kept-search', viewport);
    const cells = expected.map((row: any) => ({ ...row, ...identity, lang: viewport.lang, viewport: `${viewport.w}x${viewport.h}`, reached: true, shot: `shots/${row.state}.png`, assertions: [{ id: 'ACTUAL_CONTROL_RESULT', passed: true }], failures: [] }));
    const args = { group: 'kept-search', viewport, ...identity };
    expect(missingReleaseInteractionEvidence(cells, args)).toEqual([]);
    for (const patch of [{ shot: null }, { reached: false }, { assertions: [] }, { failures: ['BAD_DESTINATION'] }, { sourceSha: 'c'.repeat(40) }, { assertions: [{ passed: false }] }]) expect(missingReleaseInteractionEvidence([{ ...cells[0], ...patch }, ...cells.slice(1)], args)).toHaveLength(1);
    expect(missingReleaseInteractionEvidence([], args)).toHaveLength(29);
    for (const state of ['journal-ai-edit-confirm', 'kept-stale-final-send', 'search-normalized-empty', 'search-visit-arrival', 'learn-normalized-arrival']) expect(missingReleaseInteractionEvidence(cells.filter((c: any) => c.state !== state), args)[0].state).toBe(state);
  });
  for (const lang of ['en', 'he'] as const) it(`${lang}: fixture is isolated, bilingual and retains genuine negative controls`, () => {
    const original = bundle(), before = JSON.stringify(original), fixture = keptSearchFixture(original, lang);
    expect(JSON.stringify(original)).toBe(before);
    expect(fixture.parsed.locales[lang].collections).toBe(fixture.collections);
    expect(Object.keys(fixture.collections).every(key => CHILD_SUBCOLLECTIONS.includes(key as any))).toBe(true);
    expect(fixture.parsed.locales[lang].siblings[0].collections.behaviorLogs).toEqual([]);
    const [parent, ai, unknown, search] = fixture.collections.behaviorLogs;
    expect(parentWritten(parent)).toBe(true);
    expect(ai).toMatchObject({ contentSource: 'ai_draft', kept: 'said' });
    expect(unknown).toMatchObject({ contentSource: 'unverified', kept: 'said' });
    expect(parentWritten(ai)).toBe(false); expect(parentWritten(unknown)).toBe(false);
    expect(keptThings(fixture.collections, fixture.parsed.locales[lang].child).map(item => item.text)).toEqual([fixture.words.parent]);
    expect(keptThings({ ...fixture.collections, behaviorLogs: [{ ...ai, trigger: fixture.words.editedAi }, { ...unknown, trigger: fixture.words.editedUnverified }] }, fixture.parsed.locales[lang].child)).toEqual([]);
    expect(fixture.sourceLabels.ai_draft).toBe(translate(lang as any, 'kept.capture.source.ai_draft'));
    expect(fixture.sourceLabels.unverified).toBe(translate(lang as any, 'kept.capture.source.unverified'));
    const text = normalizeSearchText(search.trigger);
    for (const key of ['hebrew', 'latin', 'punctuation', 'bidi']) expect(text.includes(normalizeSearchText(KEPT_SEARCH_QUERIES[key]))).toBe(true);
    for (const key of ['punctuationNegative', 'bidiNegative']) expect(text.includes(normalizeSearchText(KEPT_SEARCH_QUERIES[key]))).toBe(false);
    expect(normalizeSearchText(KEPT_SEARCH_QUERIES.empty)).toBe('');
    const spec = KEPT_SEARCH_LEARN[lang];
    expect(searchLearnCards(LEARN_CARDS, spec.query, lang === 'he').some(card => card.id === 'executive-function' && card.title[lang] === spec.title)).toBe(true);
    const query = lang === 'he' ? 'בִּיקוּרִימ' : 'VÍSIT';
    const prepare = lang === 'he' ? 'מִתְכּוֹנְנִים לַפְּגִישָׁה' : 'PRÉPARE FOR A VISIT';
    // v10: "Visits" is Care's first pill (#/consult); Appointments is a view inside it.
    expect(searchCatalog(query)[0].tab).toBe('consult');
    expect(searchCatalog(prepare)[0].tab).toBe('consult');
    for (const [route, key] of [['appointments', 'nav.tab.appointments'], ['consult', 'nav.pill.visits']] as const) {
      const entry = getSearchIndex().find(e => e.id === `route:${route}`)!;
      expect(entry.sub[lang]).toBe(placeForTab(route as any)[lang]);
      expect(entry.title[lang]).toBe(translate(lang as any, key));
    }
    expect(ROUTE_IDS).toHaveLength(45); // H19 (Arbor 2.0 R2): + programs
    expect(getSearchIndex().filter(entry => entry.kind === 'route' && entry.tab in RETIRED_ROUTES)).toEqual([]);
  });
  it('reuses isolated exact-font CI and the shared fail-closed aggregate without deployment or font uploads', () => {
    const workflow = read('.github/workflows/arbor-parent-release-capture.yml');
    expect(workflow).toContain('"codex/parent-capture-search-release" ]]; then scope=parent-kid-release;');
    expect(workflow).toContain('"codex/parent-confirmed-action-loops" ]]; then scope=confirmed-actions-release;');
    for (const gate of ['docker create --network none', 'CAPTURE_DISPOSABLE_CI=true', 'ARBOR_CAPTURE_FONT_MODE=exact', 'persist-credentials: false', 'contents: read']) expect(workflow).toContain(gate);
    expect(workflow).not.toMatch(/secrets\.|workflow_dispatch|id-token:|docker push|firebase deploy|--privileged|--network host/);
    const collector = read('app/scripts/capture/release-interactions.mjs');
    expect(collector).toContain("'kept-search': KEPT_SEARCH_STATES");
    expect(collector).toContain('keptSearch?.parsed ?? privateExport?.parsed ?? kidEntry?.parsed ?? confirmed?.parsed');
    expect(collector).toContain('if (record || confirmed || keptSearch) await context.addInitScript(installRecordShareSink)');
    expect(collector).toContain('doc.keptSearchBoundaries = KEPT_SEARCH_LIMITATIONS');
    expect(collector).toContain('await collectKeptSearchStates(');
  });
  it('keeps all fixture boundaries explicit and uses corrected native clocks before any load', () => {
    expect(KEPT_SEARCH_LIMITATIONS.map((row: any) => row.state)).toEqual(['lineage', 'persistence', 'share', 'child-switch', 'normalized-empty', 'prior-release']);
    const helpers = read('app/scripts/capture/kept-search-states.mjs');
    expect(helpers.indexOf('await page.addInitScript(installConfirmedDate')).toBeLessThan(helpers.indexOf("await load('journal')"));
    expect(helpers).toContain('Date.parse(KEPT_SEARCH_NOW) + (++sequence * 1000)');
    expect(helpers).toContain('waitConfirmedFrame');
    expect(helpers).toContain('restoreConfirmedDate');
    expect(helpers).not.toMatch(/page\.clock|performance\.now\s*=|requestAnimationFrame\s*=|finish\(\)|cancel\(\)/);
    for (const file of ['kept-search-states', 'kept-capture-states', 'normalized-search-states']) {
      const code = read(`app/scripts/capture/${file}.mjs`);
      expect(code).not.toMatch(/force:\s*true|dispatchEvent|__react|page\.route|route\.fulfill|evaluate\(\s*el\s*=>\s*el\.click\(/);
    }
  });
  it('source-selects actual capture, Journal, text Send and kept freshness controls', () => {
    const code = read('app/scripts/capture/kept-capture-states.mjs');
    for (const id of ['quicklog-moment-form', 'quicklog-keep-as', 'quicklog-reply-open', 'journal-entry-content-source', 'journal-entry-edit', 'journal-entry-delete', 'send-sheet-send', 'kept-item-send']) expect(code).toContain(id);
    expect(code).toContain("click({ clickCount: 2 })");
    expect(code).toContain("sent.lastText === text");
    expect(code).toContain('updated.timestamp === original.timestamp');
    expect(code).toContain('updated.contentSource === source');
    expect(code).toContain("await close('quicklog-moment-form');\n    await childSwitch");
    expect(code).toContain("'ACTUAL_FINAL_GUARD_REJECTS_CHANGED_SOURCE'");
    expect(translate('en', 'elev.keepsake.journal.share')).toBe('Keep as a card');
    expect(translate('he', 'elev.keepsake.journal.share')).toBe('שמרו ככרטיס');
    const quick = read('app/src/components/overview/QuickLogModal.tsx');
    expect(quick).toContain('data-kept-kind={kind} aria-pressed={kept === kind}');
    expect(quick).toContain('onSubmit={saveMoment}');
    const share = read('app/src/components/journal/JournalEntrySheet.tsx');
    expect(share).toContain('...(contentSourceLabel ? { sub: contentSourceLabel } : {})');
  });
  it('source-selects both global controls and actual Journal/Learn destinations, never a Kids action', () => {
    const code = read('app/scripts/capture/normalized-search-states.mjs');
    // H03 re-pin: the one global control is the Arbor Line's field and its listbox.
    expect(code).toContain("page.locator('[data-testid=line-input]')");
    expect(code).toContain("page.locator('[data-testid=line-results]')");
    expect(code).toContain("'journal-search'");
    expect(code).toContain("'learn-reader-heading'");
    expect(code).toContain("history.state?.arborLearnCard");
    expect(code).toContain("'MARKS_ONLY_NEVER_ENUMERATES_SYNTHETIC_PRIVATE_ROWS'");
    expect(code).not.toMatch(/kidMode|kid-mode|requestKid|search-ask-row.*click\(/);
    const normalize = read('app/src/lib/searchNormalize.ts');
    expect(normalize).not.toMatch(/^import /m);
    const hook = read('app/src/components/search/useSearchResults.ts');
    expect(hook.indexOf('if (!needle) return [];')).toBeLessThan(hook.indexOf('for (const l of behaviorLogs)'));
  });
  it('enters the current Journal feed through its real shelf control before inspecting rows', () => {
    const helpers = read('app/scripts/capture/kept-search-states.mjs');
    const capture = read('app/scripts/capture/kept-capture-states.mjs');
    const search = read('app/scripts/capture/normalized-search-states.mjs');
    expect(read('app/src/components/journal/ShelfGrid.tsx')).toContain('data-testid="shelf-all-by-date"');
    expect(read('app/src/components/journal/JournalShelves.tsx')).toContain('onOpenAll={() => goToRoute("journal", { view: "all" })}');
    expect(helpers).toContain("byId('shelf-all-by-date').click()");
    expect(capture).toContain("await byId('quicklog-reply-open').click();");
    expect(capture).toContain('await journalFeed(cell);');
    expect(search).toContain('await reset(); await journalFeed(cell);');
    expect(search).toContain("await arrive(cell, privateResult(), 'journal?view=all')");
    expect(search).toContain("const route = destination.split('?')[0]");
  });
  it('uses the stable dialog checkbox across actual moment/incident form replacement', () => {
    const code = read('app/scripts/capture/kept-capture-states.mjs');
    expect(code).toContain("page.getByRole('dialog').getByRole('checkbox')");
    expect(code).not.toContain("form().locator('input[type=\"checkbox\"]')");
    expect(code).not.toContain("incident.locator('input[type=\"checkbox\"]')");
    expect(read('app/src/components/overview/QuickLogModal.tsx')).toContain('onChange={(e) => toggleHardMoment(e.target.checked)}');
  });
  it('keeps Learn on its current route and checks the actual default Consult audience', () => {
    const code = read('app/scripts/capture/normalized-search-states.mjs');
    expect(KEPT_SEARCH_STATES.filter((row: any) => row.state.startsWith('learn-')).map((row: any) => row.route)).toEqual(['learn', 'learn']);
    expect(HASH_ALIASES.academy).toBe('masterclasses');
    expect(code).toContain("await load('learn')");
    expect(code).toContain("new URL(page.url()).hash === '#/learn'");
    expect(code).toContain("byId('consult-audience-row').getByRole('radio'");
    expect(code).toContain("'ACTUAL_DEFAULT_AUDIENCE_SELECTED'");
    expect(code).toContain('Prepare for the pediatrician');
    expect(code).toContain('מתכוננים לפגישה עם רופא/ת ילדים');
    expect(read('app/src/consult/packet.ts')).toContain('DEFAULT_EXPORT_AUDIENCE: ExportAudience = "pediatrician"');
    expect(read('app/src/components/sections/AskSpecialist.tsx')).toContain('onAudienceChange?.(audience)');
    for (const lang of ['en', 'he'] as const) {
      const audience = translate(lang, 'elev.carehonesty.consult.audience.pediatrician');
      expect(translate(lang, 'elev.consult.h1.audience', { audience: lang === 'en' ? audience.toLowerCase() : audience })).toBe(lang === 'en' ? 'Prepare for the pediatrician' : 'מתכוננים לפגישה עם רופא/ת ילדים');
    }
  });
  // H03 re-pin: an empty Arbor Line offers its three Keep rows at every width (the old jump
  // map belonged to the retired top-bar field and modal), and it never lists a record.
  it('treats a truly empty input as the Line\'s Keep rows at every width, with no private record', () => {
    const code = read('app/scripts/capture/normalized-search-states.mjs');
    expect(code).toContain("'TRUE_EMPTY_SHOWS_KEEP_ROWS'");
    expect(code).toContain("const commands = surface();");
    expect(code).toContain("'TRUE_EMPTY_LISTS_NO_PRIVATE_ROW'");
    expect(code).toContain("fixture.collections.behaviorLogs.every(row => !publicText.includes(row.trigger))");
  });
  it('requires exact Journal fixture, demo plan and approved-memory identities before and after a marks-only query', () => {
    const observe = (normalizedCapture as any).observeKeptJournalInventory;
    for (const lang of ['en', 'he'] as const) {
      const fixture = keptSearchFixture(bundle(), lang);
      const spec = { moments: fixture.collections.behaviorLogs, approvedMemory: lang === 'he' ? 'עובדה סינתטית שאושרה' : 'An approved synthetic fact' };
      const expected = [
        ...spec.moments.map((row: any) => ({ id: `journal-signal-moment-${row.id}`, words: row.trigger })),
        { id: 'journal-signal-plan-plan-1', words: null },
        { id: 'journal-signal-memory-synthetic-approved', words: spec.approvedMemory },
      ].sort((a, b) => a.id.localeCompare(b.id));
      let rows = expected;
      vi.stubGlobal('document', { querySelectorAll: (selector: string) => {
        expect(selector).toBe('[data-testid="journal-record-row"]');
        return rows.map(row => ({ id: row.id, querySelector: (wordsSelector: string) => {
          expect(wordsSelector).toBe('[data-testid="journal-row-words"]');
          return row.words === null ? null : { textContent: row.words };
        } }));
      } });
      try {
        const initial = observe(spec);
        expect(initial).toMatchObject({ ready: true, rows: expected });
        rows = [...expected].reverse();
        expect(observe({ ...spec, baseline: initial.rows })).toMatchObject({ ready: true, rows: expected });
        for (const invalid of [
          expected.slice(1),
          [...expected, { id: 'journal-signal-moment-extra', words: 'Unexpected row' }],
          expected.map((row, i) => i === 0 ? expected[1] : row),
          expected.map(row => row.id.endsWith('plan-plan-1') ? { ...row, id: 'journal-signal-plan-plan-2' } : row),
          expected.map(row => row.id.includes('moment-') ? { ...row, words: `${row.words} changed` } : row),
          expected.map(row => row.id.includes('memory-') ? { ...row, words: 'Unapproved fact' } : row),
          expected.map(row => row.id.includes('memory-') ? { ...row, id: 'journal-signal-unknown-source' } : row),
        ]) {
          rows = invalid;
          expect(observe(spec).ready).toBe(false);
          expect(observe({ ...spec, baseline: initial.rows, waitUntilReady: true })).toBe(false);
        }
        rows = expected.map(row => row.id.includes('memory-') ? { ...row, id: 'journal-signal-memory-another-approved' } : row);
        expect(observe(spec).ready).toBe(true);
        expect(observe({ ...spec, baseline: initial.rows }).ready).toBe(false);
        rows = expected;
        expect(observe({ ...spec, approvedMemory: '' }).ready).toBe(false);
        expect(observe({ ...spec, moments: spec.moments.slice(1) }).ready).toBe(false);
      } finally { vi.unstubAllGlobals(); }
    }
    const code = read('app/scripts/capture/normalized-search-states.mjs');
    expect(code).toContain('await page.waitForFunction(observeKeptJournalInventory');
    expect(code).toContain('baseline: initialInventory.rows');
    expect(code).toContain("'JOURNAL_EXACT_SEEDED_AND_DEMO_INVENTORY'");
    expect(code).not.toContain("querySelectorAll('[data-testid=\"journal-record-row\"]').length === 4");
  });
  it('uses the actual top-level server memory fact even when locale metadata differs or is absent', () => {
    const inventorySpec = (normalizedCapture as any).keptJournalInventorySpec;
    const seeded = { ...bundle(), memory: { approved: { fact: 'The exact server-ledger fact', source: 'parent' } } };
    for (const lang of ['en', 'he'] as const) {
      const fixture = keptSearchFixture(seeded, lang);
      expect(inventorySpec(fixture)).toEqual({ moments: fixture.collections.behaviorLogs, approvedMemory: seeded.memory.approved.fact });
      fixture.parsed.locales[lang].memory = { approved: { fact: 'Different locale metadata must not replace the server fact' } };
      expect(inventorySpec(fixture).approvedMemory).toBe(seeded.memory.approved.fact);
      delete fixture.parsed.memory;
      expect(inventorySpec(fixture).approvedMemory).toBeUndefined();
    }
    const code = read('app/scripts/capture/normalized-search-states.mjs');
    expect(code).toContain('const inventorySpec = keptJournalInventorySpec(fixture)');
    const seed = read('app/scripts/seed-demo-family.mjs');
    expect(seed).toContain('await seedMemory(memoryStore, family, familyId)');
    expect(seed).toContain('fact: family.memory.approved.fact');
  });
  it('requires a visible global no-match state without a marks-only Ask prefill or fallback catalogue', () => {
    const code = read('app/scripts/capture/normalized-search-states.mjs');
    expect(code).toContain("await results().count() === 0 && await byId('line-ask-row').count() === 0");
    expect(code).toContain("'MARKS_ONLY_VISIBLE_NO_MATCH_STATE'");
    expect(code).toContain("surface().getByText(he ? 'אין התאמות.' : 'No matches.', { exact: true })");
    expect(code).toContain('fixture.collections.behaviorLogs.every(row => !text.includes(row.trigger))');
    expect(code).toContain("await globalInput().fill('')");
    expect(code).toContain("'TRUE_EMPTY_SHOWS_KEEP_ROWS'");
    expect(translate('en', 'sm.noMatches')).toBe('No matches.');
    expect(translate('he', 'sm.noMatches')).toBe('אין התאמות.');
  });
  it('retains passive bounded evidence when a repeated native click lands outside a resized receipt', () => {
    const listeners = new Map<string, (event: any) => void>();
    let receipt = false;
    const dialog = { getBoundingClientRect: () => ({ x: 16, y: receipt ? 260 : 100, width: 343, height: receipt ? 300 : 600 }) };
    const doc = {
      querySelector: (selector: string) => selector === '[role="dialog"]' ? dialog : selector.includes('quicklog-moment-form') ? !receipt : selector.includes('quicklog-reply') ? receipt : null,
      addEventListener: (name: string, listener: any, capture: boolean) => { expect(capture).toBe(true); listeners.set(name, listener); },
      removeEventListener: (name: string, listener: any, capture: boolean) => { expect(capture).toBe(true); expect(listeners.get(name)).toBe(listener); listeners.delete(name); },
    };
    const target = (submit: boolean, backdrop = false) => ({ matches: () => submit, getAttribute: () => null, hasAttribute: () => backdrop, tagName: submit ? 'BUTTON' : 'DIV' });
    const event = (type: string, node: any, detail: number) => ({ type, target: node, detail, isTrusted: true,
      preventDefault: () => { throw new Error('passive probe cannot cancel'); }, stopPropagation: () => { throw new Error('passive probe cannot intercept'); } });
    vi.stubGlobal('window', {}); vi.stubGlobal('document', doc);
    try {
      installKeptCaptureProbe();
      listeners.get('click')!(event('click', target(true), 1));
      listeners.get('submit')!(event('submit', target(false), 0));
      receipt = true;
      listeners.get('click')!(event('click', target(false, true), 2));
      for (let n = 0; n < 15; n++) listeners.get('click')!(event('click', target(false), 1));
      const result = finishKeptCaptureProbe();
      expect(result.events).toHaveLength(12);
      expect(result).toMatchObject({ observed: 18, omitted: 6, formPresent: false, receiptPresent: true });
      expect(result.events[0]).toMatchObject({ trusted: true, target: 'submit', detail: 1, formPresent: true, receiptPresent: false, dialog: { height: 600 } });
      expect(result.events[2]).toMatchObject({ trusted: true, target: 'modal-backdrop', detail: 2, formPresent: false, receiptPresent: true, dialog: { height: 300 } });
      expect(listeners.size).toBe(0);
      expect((window as any).__arborKeptCaptureProbe).toBeUndefined();
      expect(finishKeptCaptureProbe()).toEqual({ unavailable: true });
    } finally { vi.unstubAllGlobals(); }
    const code = read('app/scripts/capture/kept-capture-states.mjs');
    expect(code).toContain('finally { cell.captureEvents = await page.evaluate(finishKeptCaptureProbe); }');
    expect(code).toContain("click({ clickCount: 2 })");
    expect(code).toContain("cell.captureStage = 'actual-receipt-done'");
  });
  it('preserves the actual receipt and invalid form pixels before bounded follow-through', () => {
    const helper = read('app/scripts/capture/kept-search-states.mjs');
    const runner = read('app/scripts/capture/release-interactions.mjs');
    expect(helper).toContain('const run = (route, state, action, afterCapture) => screen(');
    expect(helper).toContain('}, afterCapture);');
    expect(runner.indexOf('await afterCapture(cell)')).toBeGreaterThan(runner.indexOf('await captureScreenshot(page'));
    expect(runner).toContain('afterCapture && cell.shot && cell.failures.length === 0');
    const capture = read('app/scripts/capture/kept-capture-states.mjs');
    const plain = capture.slice(capture.indexOf("await run('journal', 'capture-plain-saved'"), capture.indexOf("await run('journal', 'capture-quote-default'"));
    const [receipt, opened] = plain.split('}, async cell => {');
    expect(receipt).toContain("cell.pixelStage = 'actual-save-receipt-before-open-or-done'");
    expect(receipt).toContain("'RECEIPT_OPEN_44PX'"); expect(receipt).toContain("'RECEIPT_DONE_44PX'");
    expect(receipt).toContain('VISIBLE_BEFORE_PNG');
    expect(receipt).not.toMatch(/reply-open'\)\.click|receiptDone\(/);
    expect(opened).toContain('RETAINED_THROUGH_PNG');
    expect(opened).toContain("await byId('quicklog-reply-open').click()");
    expect(opened).toContain("'RECEIPT_OPENS_ACTUAL_JOURNAL_ROW'");
    expect(opened).toContain("'PERSISTED_JOURNAL_ROW_REACHABLE'");
    const required = capture.slice(capture.indexOf("await run('journal', 'capture-required-fields'"), capture.indexOf('for (const [key, id, source]'));
    const [invalid, cleanup] = required.split('}, async cell => {');
    for (const id of ['BLANK_WORDS_CANNOT_PERSIST_OR_RECEIPT', 'BLANK_WORDS_ACTUAL_LOCALIZED_ERROR_VISIBLE', 'INCIDENT_REQUIRES_RESPONSE_BEFORE_REVIEW', 'REQUIRED_RESPONSE_ACTUAL_LOCALIZED_ERROR_VISIBLE_BEFORE_PNG', 'INVALID_RESPONSE_FIELD_VISIBLE_BEFORE_PNG']) expect(invalid).toContain(id);
    expect(invalid).not.toMatch(/uncheck\(|await close\(/);
    expect(cleanup.indexOf('REQUIRED_RESPONSE_ERROR_RETAINED_THROUGH_PNG')).toBeLessThan(cleanup.indexOf('.uncheck()'));
    expect(cleanup).toContain('RETURN_TO_MOMENT_HAS_NO_DORMANT_KEEP');
    expect(cleanup).toContain("await close('quicklog-moment-form')");
    for (const lang of ['en', 'he'] as const) for (const key of ['beh.toast.fillTrigger', 'ql.errToast']) expect(capture).toContain(translate(lang, key));
    for (const file of ['kept-search-states', 'kept-capture-states', 'normalized-search-states']) expect(read(`app/scripts/capture/${file}.mjs`)).not.toMatch(/waitForTimeout|setTimeout|setInterval|addStyleTag|setContent|innerHTML\s*=|textContent\s*=(?!=)/);
  });
  it('retains the initial Consult pixels and separately records the real scrolled summary target', () => {
    const source = read('app/scripts/capture/normalized-search-states.mjs');
    const arrival = source.slice(source.indexOf('await run(route, `search-${kind}-arrival`'), source.indexOf("await run('learn', 'learn-normalized-search'"));
    const [initial, followThrough] = arrival.split("}, route === 'consult' ? async cell => {");
    expect(initial).toContain('actual-consult-arrival-initial-viewport-before-capture-scroll');
    expect(initial).not.toMatch(/scrollIntoView|await frame\(|captureScreenshot/);
    expect(followThrough).toContain("byId('consult-build')");
    expect(followThrough).toContain('CONSULT_BUILD_SUMMARY_SCROLLED_44PX');
    expect(followThrough).toContain('CONSULT_BUILD_SUMMARY_FULLY_VISIBLE_AND_HITTABLE');
    expect(followThrough).toContain('initialShot: cell.shot');
    expect(followThrough).toContain('cell.supplementalShots');
    expect(followThrough).toContain('search-prepare-arrival.scrolled.exact.png');
    expect(followThrough).toContain('await captureScreenshot(page,');
    expect(followThrough).toContain('CONSULT_BUILD_SUMMARY_RETAINED_THROUGH_SCROLLED_PNG');
    expect(followThrough).not.toMatch(/cell\.shot\s*=|page\.screenshot|\.click\(/);
    expect(source).toContain("import { captureScreenshot } from './font-runtime.mjs'");
    expect(read('app/src/components/sections/AskSpecialist.tsx')).toContain('data-testid="consult-build"');
  });
  it('rejects faded, clipped, missing and edge-occluded pixel targets even when their centers look valid', () => {
    const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height, width, height });
    const baseStyle = { opacity: '1', visibility: 'visible', display: 'block', overflowX: 'visible', overflowY: 'visible' };
    const evaluate = (patch: any = {}) => {
      const parent = { parentElement: null, getBoundingClientRect: () => patch.parentBox ?? box(0, 60, 375, 640) };
      const target = { isConnected: patch.connected ?? true, disabled: patch.disabled ?? false, parentElement: parent, contains: () => false, getBoundingClientRect: () => patch.box ?? box(20, 610, 200, 44) };
      vi.stubGlobal('innerWidth', 375); vi.stubGlobal('innerHeight', 812);
      vi.stubGlobal('getComputedStyle', (el: any) => ({ ...baseStyle, ...(el === parent ? { overflowY: 'auto', ...patch.parentStyle } : patch.style) }));
      vi.stubGlobal('document', { documentElement: { scrollWidth: patch.scrollWidth ?? 375 }, elementFromPoint: (_x: number, y: number) => patch.missingHit || (patch.edgeCovered && y > 650) ? null : target });
      return observeKeptPixelTarget(target);
    };
    try {
      expect(evaluate()).toMatchObject({ ready: true, fullyVisible: true, hits: [true, true, true, true, true] });
      for (const patch of [
        { connected: false }, { disabled: true }, { style: { opacity: '0.5' } }, { parentStyle: { visibility: 'hidden' } }, { parentStyle: { display: 'none' } },
        { box: box(20, 680, 200, 44) }, { box: box(-1, 610, 200, 44) }, { box: box(200, 610, 200, 44) }, { box: box(20, 610, 200, 0) },
        { parentBox: box(25, 60, 350, 640), parentStyle: { overflowX: 'hidden' } }, { scrollWidth: 380 }, { missingHit: true }, { edgeCovered: true },
      ]) expect(evaluate(patch).ready, JSON.stringify(patch)).toBe(false);
      const edge = evaluate({ edgeCovered: true });
      expect(edge.hits[0]).toBe(true); expect(edge.hits[2]).toBe(false);
      expect(evaluate({ box: box(20, 610, 200, 91) }).fullyVisible).toBe(false);
    } finally { vi.unstubAllGlobals(); }
  });

});
