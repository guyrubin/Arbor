/**
 * W2.4 + W2.7 + W1.9 — search surfaces + nav-weighting guards (source-level).
 *
 * Node harness (vitest environment: "node") — no DOM/React rendering; wiring
 * is asserted at source level (same convention as kidLock.test.ts).
 *
 * Covers:
 *  1. Mobile entry points render: accessories-strip button (Shell) + More
 *     sheet row (MobileNav) both open the ONE SearchModal via
 *     requestOpenSearch, and Shell's listener re-checks the kid gate.
 *  2. KID-LOCK guard intact: Ctrl/Cmd+K early-returns on the gate and the
 *     modal stays unmounted while locked (pins mirror kidLock.test.ts).
 *  3. Nav weighting (2.7) is EMPHASIS ONLY: primary ids unchanged, no tab
 *     removed/reordered, quieter treatment is tokens/opacity/size only.
 *  4. Analytics events wired: search_open (mobile/desktop/more) and
 *     search_result_tap({kind}) on both result surfaces.
 *  5. i18nElevation/searchnav module shape (registration-ready en/he records).
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { en as searchnavEn, he as searchnavHe, searchnavText } from "../../lib/i18nElevation/searchnav";
import { normalizeSearchText } from "../../lib/searchNormalize";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.join(__dirname, "..", "..");
const readSrc = (...rel: string[]) => readFileSync(path.join(SRC_ROOT, ...rel), "utf8");

const shell = readSrc("components", "layout", "Shell.tsx");
const mobileNav = readSrc("components", "layout", "MobileNav.tsx");
const searchModal = readSrc("components", "search", "SearchModal.tsx");
const topbarSearch = readSrc("components", "search", "TopbarSearch.tsx");
const line = readSrc("components", "line", "ArborLine.tsx");
const workspace = readSrc("components", "companion", "CompanionWorkspace.tsx");

/* ── H03 re-pin (Arbor 2.0, D1): search folded into the Arbor Line ───────────
 * Before H03 the phone had the strip's magnifier (SearchModal) and lg+ the top-bar field
 * (TopbarSearch), with Ctrl/Cmd-K choosing per width (B-SHELL-37). Now ONE search surface at
 * every width: the Line's field. Every old door (requestOpenSearch, the field-focus event,
 * Ctrl/Cmd-K) lands on it through Shell's one listener, behind the same kid gate. SearchModal
 * and TopbarSearch stay in the tree unmounted for one release (their event names are reused). */
describe("H03 · one search surface at every width: the Arbor Line", () => {
  it("no magnifier in the phone strip, no field in the top bar, no modal mounted", () => {
    expect(shell).not.toContain('requestOpenSearch("mobile")');
    expect(shell).not.toContain("<SearchModal");
    expect(shell).not.toContain("<TopbarSearch");
    expect(readSrc("components", "layout", "Topbar.tsx")).not.toContain("<TopbarSearch");
    expect(mobileNav).not.toContain("requestOpenSearch");
    expect(line).toContain('role="combobox"');
    expect(line).toContain('role="listbox"');
    expect(line).toContain('role="option"');
  });

  it("every old door routes through the ONE seam to the Line, after the kid gate", () => {
    // H03 (critic r1): the event lives in searchEvents.ts, so nothing mounted imports the
    // retired SearchModal component; Shell's listener imports it from there.
    const events = readSrc("components", "search", "searchEvents.ts");
    expect(events).toContain('export const SEARCH_OPEN_EVENT = "arbor:search:open"');
    expect(events).toContain("export function requestOpenSearch");
    expect(shell).toContain('import { SEARCH_OPEN_EVENT } from "../search/searchEvents";');
    expect(shell).not.toMatch(/from "\.\.\/search\/SearchModal"/);
    const listenerAt = shell.indexOf("const onOpenRequest");
    expect(listenerAt).toBeGreaterThan(-1);
    const guardAt = shell.indexOf("if (isKidModeActive()) return;", listenerAt);
    const focusAt = shell.indexOf("requestLineFocus();", listenerAt);
    expect(guardAt).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(focusAt);
    expect(shell).toContain("window.addEventListener(SEARCH_OPEN_EVENT, onOpenRequest);");
    expect(shell).toContain("window.addEventListener(SEARCH_FIELD_FOCUS_EVENT, onOpenRequest);");
    // NEGATIVE CONTROL: a listener without the gate would be caught.
    const gated = (src: string) => {
      const body = src.slice(src.indexOf("const onOpenRequest"), src.indexOf("requestLineFocus();", src.indexOf("const onOpenRequest")));
      return body.includes("if (isKidModeActive()) return;");
    };
    expect(gated(shell)).toBe(true);
    expect(gated(shell.replace(/(const onOpenRequest = \(\) => \{\s*)if \(isKidModeActive\(\)\) return;/, "$1"))).toBe(false);
  });

  it("Ctrl/Cmd+K still early-returns on the gate, then focuses the Line (B-SHELL-37 muscle memory)", () => {
    const comboAt = shell.indexOf('e.key.toLowerCase() === "k"');
    expect(comboAt).toBeGreaterThan(-1);
    const guardAt = shell.indexOf("if (isKidModeActive()) return;", comboAt);
    const focusAt = shell.indexOf("requestLineFocus();", comboAt);
    expect(guardAt).toBeGreaterThan(comboAt);
    expect(focusAt).toBeGreaterThan(guardAt);
    expect(line).toContain('export const LINE_FOCUS_EVENT = "arbor:line:focus";');
    expect(line).toMatch(/const focus = \(\) => \{ flushSync\(\(\) => setOpen\(true\)\); inputRef\.current\?\.focus\(\);/);
    expect(line).toContain("window.addEventListener(LINE_FOCUS_EVENT, focus);");
    expect(line).toContain("window.removeEventListener(LINE_FOCUS_EVENT, focus);");
  });

  it("the Line is not mounted in Kid Mode, nor on Safety", () => {
    // polish 2 Dec (A-System §5.2): the Line also shows (listening, no field) beside a docked
    // conversation whose microphone is open; the Kid Mode and Safety seals still gate every mount.
    expect(workspace).toMatch(/\{\(!visible \|\| \(lineHears && !modal\)\) && !kidLocked && activeTab !== "safety" && <div className="arbor-parent companion-launcher-rail companion-line-rail"/);
  });

  it("TopbarSearch never owned a duplicate Ctrl/Cmd+K listener (Shell is the one owner)", () => {
    expect(topbarSearch).not.toContain("metaKey");
    expect(line).not.toContain("metaKey");
  });

  it("the results layer sits above the page and below sheets (50) and the skip link (80)", () => {
    const css = readSrc("components", "line", "arborLine.css");
    const z = Number(/\.arbor-line-results \{[^}]*z-index: (\d+)/.exec(css)?.[1]);
    expect(z).toBeGreaterThan(0);
    expect(z).toBeLessThan(50);
    expect(css).toMatch(/\.arbor-line-row \{[^}]*min-block-size: 44px/);
  });
});

/* ── H07 / H03: the phone bar is the five places; Talk folds into the Line ── */
describe("H07 · the phone bar: five places, no Talk, no Menu", () => {
  it("five places navigate; the conversation is the Line's, over the page", () => {
    expect(mobileNav).toContain("COMPANION_PLACES.map((place) =>");
    expect(mobileNav).not.toContain('data-testid="dock-talk"');
    expect(mobileNav).not.toContain("requestCompanionConversation");
    expect(mobileNav).not.toContain('setActiveTab("coach")');
    expect(mobileNav).not.toContain("MENU_DOOR_IDS");
    expect(mobileNav).not.toContain("<Sheet");
    expect(shell).toContain("<CompanionWorkspace");
    expect(workspace).toContain("<ArborLine");
    // S6: the answer view adds its own props after `visible`.
    expect(workspace).toMatch(/<CoachTab key=\{childProfile\.id\} embedded visible=\{visible\}[ />]/);
  });

  it("colours stay on tokens; quieter rendering is never opacity", () => {
    const css = readSrc("components", "layout", "shellChrome.css");
    const tabs = css.slice(css.indexOf(".phone-tabs-bar"), css.indexOf(".strip-place"));
    expect(tabs).toContain("var(--arbor-muted)");
    expect(tabs).toContain("var(--arbor-ink)");
    expect(tabs).not.toMatch(/opacity:\s*0\.[0-9]/);
    expect(tabs).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(mobileNav.slice(mobileNav.indexOf("<nav"))).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

/* ── 4. Analytics wiring ─────────────────────────────────────────────────── */
describe("search analytics", () => {
  it("search_open fires with the Line's surface; search_result_tap carries the kind", () => {
    expect(line).toContain('track("search_open", { surface: "line" })');
    expect(line).toContain('track("search_result_tap", { kind: row.kind })');
    // the retired surfaces keep their own events while they stay in the tree
    expect(searchModal).toContain('track("search_result_tap", { kind: r.kind })');
    expect(topbarSearch).toContain('track("search_result_tap", { kind: entry.kind })');
  });
});

/* ── 5. searchnav i18n module shape ──────────────────────────────────────── */
describe("i18nElevation/searchnav — registration-ready module", () => {
  it("en and he cover identical elev.searchnav.* key sets", () => {
    const enKeys = Object.keys(searchnavEn).sort();
    const heKeys = Object.keys(searchnavHe).sort();
    expect(enKeys).toEqual(heKeys);
    for (const k of enKeys) expect(k.startsWith("elev.searchnav.")).toBe(true);
  });

  it("every SearchKind has a badge label in both languages", () => {
    const kinds = ["route", "learn", "masterclass", "routine", "scholar", "hard-moment", "activity", "milestone", "journey", "world"];
    for (const k of kinds) {
      expect(searchnavEn["elev.searchnav.kind." + k], k).toBeTruthy();
      expect(searchnavHe["elev.searchnav.kind." + k], k).toBeTruthy();
    }
  });

  it("searchnavText resolves per language and falls back to the key", () => {
    expect(searchnavText("elev.searchnav.kind.route", false)).toBe("Go");
    expect(searchnavText("elev.searchnav.kind.route", true)).toBe("מעבר");
    expect(searchnavText("elev.searchnav.nope", true)).toBe("elev.searchnav.nope");
  });

  it("index.ts registers the searchnav module (integrator merge landed)", () => {
    const idx = readSrc("lib", "i18nElevation", "index.ts");
    expect(idx).toContain('import * as searchnav from "./searchnav"');
    expect(idx).toMatch(/\r?\n\s+searchnav,\r?\n/);
  });
});

/* ── Critic r1 (W2-ASKJB): the topbar search hit target meets the 44 px floor ── */
describe("TopbarSearch hit target is the whole 44 px pill", () => {
  it("the pill is a <label> with min-h-11 / 44px and the input stretches to fill it", () => {
    expect(topbarSearch).toMatch(/<label\s+className="[^"]*\bmin-h-11\b/);
    expect(topbarSearch).toContain('height: "44px"');
    expect(topbarSearch).not.toContain('height: "40px"');
    // Critic r2: field-bare keeps the global input fill off (one surface).
    const inputClasses = topbarSearch.match(/<input[\s\S]{0,1500}?className="([^"]+)"/)?.[1].split(/\s+/);
    expect(inputClasses).toEqual(expect.arrayContaining(["field-bare", "min-h-11", "self-stretch"]));
    // A 1px border would take 2 px from the input; the hairline is an inset shadow.
    expect(topbarSearch).not.toMatch(/border:\s*open/);
  });
});

/* ── B-SHELL-14: one search result model + "Ask Arbor about …" ───────────── */
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({}) }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ t: (k: string) => k, uiLang: "en" }) }));

describe("B-SHELL-14 · both surfaces render ONE hook", () => {
  const hook = readSrc("components", "search", "useSearchResults.ts");

  it("the Line (and the retired SearchModal and TopbarSearch) call useSearchResults with the same limits; none owns a model", () => {
    for (const src of [searchModal, topbarSearch, line]) {
      expect(src).toMatch(/import \{ useSearchResults, type SearchRow \} from "(?:\.\/|\.\.\/search\/)useSearchResults";/);
      expect(src).toContain("useSearchResults(");
      expect(src).toContain("catalogLimit: 12, recordLimit: 12");
      expect(src).not.toContain('import("../../lib/searchIndex")');
      expect(src).not.toContain("behaviorLogs");
      expect(src).not.toContain("searchCatalog(");
    }
    // the lazy import contract moved into the hook — still a dynamic import()
    expect(hook).toContain('import("../../lib/searchIndex")');
    expect(hook).toMatch(/import type \{ SearchEntry, SearchKind \} from "\.\.\/\.\.\/lib\/searchIndex";/);
  });

  it("record rows stay on-device: the hook never writes to searchIndex", () => {
    expect(hook).not.toMatch(/getSearchIndex\(\)\.push|addToIndex|registerEntry/);
    expect(readSrc("lib", "searchIndex.ts")).not.toContain("behaviorLogs");
  });

  it("v3 IA-05r: a thread row opens its conversation in the Talk panel", () => {
    const thread = hook.slice(hook.indexOf("for (const c of conversations)"), hook.indexOf("for (const m of milestones)"));
    expect(thread).toContain('openConversation(c.id); requestCompanionConversation({ source: "search" });');
    expect(thread).not.toContain("setActiveTab(");
    expect(hook).toContain('import { requestCompanionConversation } from "../../lib/companionConversation";');
  });

  it("a log row reads in place on #/journal, focused — no Behaviors switch, no capture sheet", () => {
    // v10: the log row is built once (logRow) and used by the record search.
    const log = hook.slice(hook.indexOf("const logRow = "), hook.indexOf("const term = q.trim();"));
    expect(log).toContain('requestJournalFocus("moment-" + l.id); setActiveTab("journal");');
    expect(hook.slice(hook.indexOf("for (const l of behaviorLogs)"), hook.indexOf("for (const c of conversations)"))).toContain("out.push(logRow(l));");
    expect(log).not.toMatch(/setActiveTab\("behaviors"\)|openCaptureSheet/);
  });

  it("the ask row seeds the composer (prefill only) and opens the Talk panel; first on '?'", () => {
    // F-TALK-1 re-pin: seedCoach alone opens the panel over the place; no coach page.
    expect(hook).toContain('seedCoach({ prompt: term, source: "search" }); },');
    expect(hook).not.toContain('seedCoach({ prompt: term, source: "search" }); setActiveTab("coach");');
    // v3 IA-05r re-pin (critic ruling [10]): Talk is a panel over the current
    // page. seedCoach requests it, so the ask row no longer moves to #/coach,
    // and no search row does.
    expect(hook).toContain('go: () => { seedCoach({ prompt: term, source: "search" }); },');
    expect(hook).not.toContain('setActiveTab("coach")');
    expect(readSrc("context", "ArborContext.tsx")).toMatch(/const seedCoach = [\s\S]*?requestCompanionConversation\(\{ source: opts\.source \}\);/);
    // v10 re-pin: an exactly named destination leads, then the parent's records,
    // then the catalogue, then Keep and Ask (Ask first on "?").
    expect(hook).toContain("? (ask && askFirst(term) ? [ask, ...lead, ...record, ...rest, ...(keep ? [keep] : [])] : [...lead, ...record, ...rest, ...(keep ? [keep] : []), ...(ask ? [ask] : [])])");
  });

  it("analytics carry the kind only — never the query", () => {
    expect(searchModal).toContain('track("search_result_tap", { kind: r.kind })');
    expect(topbarSearch).toContain('track("search_result_tap", { kind: entry.kind })');
    for (const src of [searchModal, topbarSearch, hook, line]) {
      expect(src).not.toMatch(/track\([^)]*\b(q|query|term)\b[^)]*\)/);
    }
  });
});

describe("B-SHELL-14 · localized record matching + the ask copy (EN + HE)", () => {
  it("a Hebrew query matches a log whose stored behaviorType is English", async () => {
    const { logSearchText } = await import("./useSearchResults");
    const { translate } = await import("../../lib/i18n");
    const { BEHAVIOR_TYPES } = await import("../../content/behaviorTaxonomy");
    const sensory = BEHAVIOR_TYPES.find((b) => b.value === "Sensory Overload")!;
    const heLabel = translate("he", sensory.labelKey);
    expect(/[\u0590-\u05FF]/.test(heLabel)).toBe(true);
    const text = logSearchText({ behaviorType: "Sensory Overload", trigger: "loud mall", response: "", notes: "" });
    expect(text).toContain(normalizeSearchText(heLabel));
    expect(text).toContain("sensory overload");
    expect(text).toContain("loud mall");
    // NEGATIVE CONTROL: the pre-change haystack (raw fields only) misses the Hebrew query.
    const pre = "Sensory Overload loud mall  ".toLowerCase();
    expect(pre.includes(heLabel.toLowerCase())).toBe(false);
  });

  it("askFirst only when the query ends with '?'", async () => {
    const { askFirst } = await import("./useSearchResults");
    expect(askFirst("sleep?")).toBe(true);
    expect(askFirst("  שינה? ")).toBe(true);
    expect(askFirst("sleep")).toBe(false);
  });

  it("'Ask Arbor about …' exists in both languages, and a Hebrew query is isolated in the English line", async () => {
    const { translate } = await import("../../lib/i18n");
    expect(translate("en", "sm.askAbout", { q: "sleep" })).toBe("Ask Arbor about “sleep”");
    expect(translate("en", "sm.askAbout", { q: "שינה" })).toBe("Ask Arbor about “\u2068שינה\u2069”");
    expect(translate("he", "sm.askAbout", { q: "שינה" })).toContain("שינה");
    for (const key of ["sm.askAbout", "sm.askAbout.sub", "sm.kind.ask"]) {
      expect(/[\u0590-\u05FF]/.test(translate("he", key)), key).toBe(true);
      expect(translate("en", key)).not.toBe(key);
    }
  });
});
