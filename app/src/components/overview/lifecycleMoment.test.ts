import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { planToday } from "./todayModules";
import { LIFECYCLE_STICKY_KINDS } from "./useLifecycleMoment";
import { resolveLifecycle } from "../../lib/lifecycle";
import { en as lifecycleEn } from "../../lib/i18nElevation/lifecycle";

import { todayFile, todayLiveSource } from "../../testTodaySource";

/**
 * Wave E surface acceptance — the lifecycle module on Today (ENG-09, ENG-L0/L1/
 * L2/L3/L5, ENG-20).
 *
 * The vitest env is node-only, so the render-shape checks are SOURCE scans in
 * the house pattern. Two rules apply to every scan here, because both have bitten
 * this repo:
 *   · CRLF. Every file is normalised to \n before scanning — a source scan that
 *     silently returns "" on CRLF passes vacuously and proves nothing.
 *   · Every extraction is guarded with toBeTruthy() before it is asserted on,
 *     and every ban carries a NEGATIVE CONTROL built from the pre-change shape,
 *     so the scan is proven to catch what it claims to catch.
 */

const SRC_ROOT = path.resolve(__dirname, "..", "..");

/** Read + normalise line endings. A CRLF checkout must not neuter a scan. */
function read(rel: string): string {
  return fs.readFileSync(path.join(SRC_ROOT, rel), "utf8").replace(/\r\n/g, "\n");
}
const stripComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const overviewRaw = todayLiveSource();
const cardRaw = read("components/overview/LifecycleMomentCard.tsx");
const hookRaw = read("components/overview/useLifecycleMoment.ts");
const overview = stripComments(overviewRaw);
const card = stripComments(cardRaw);
const hook = stripComments(hookRaw);

describe("the scans actually read the files they claim to", () => {
  it("every source is non-empty after normalisation and comment-stripping", () => {
    for (const [name, src] of [
      ["Today (NowView + loop)", overview],
      ["LifecycleMomentCard.tsx", card],
      ["useLifecycleMoment.ts", hook],
    ] as const) {
      expect(src, `${name} extracted empty — the scan would pass vacuously`).toBeTruthy();
      expect(src.length, name).toBeGreaterThan(500);
    }
    // And no CR survived: a scan written against \n would otherwise miss.
    expect(overview.includes("\r")).toBe(false);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   ENG-09 — the module is genuinely MOUNTED, and inside the Rule-A budget
   ═══════════════════════════════════════════════════════════════════════════ */
describe("ENG-09 — the lifecycle module is wired into Today", () => {
  it("NEGATIVE CONTROL: the pre-change OverviewTab had none of this", () => {
    // The shipped file before Wave E: a module plan with no lifecycle want.
    const before = [
      "  const modulePlan = useMemo(",
      "    () => resolveTodayModules(",
      "      {",
      "        since: isReturning && sinceBase.rows.length > 0,",
      "        rail: railWould,",
      "      },",
    ].join("\n");
    expect(before).toBeTruthy();
    expect(before).not.toMatch(/lifecycle/);
    expect(before).not.toMatch(/<LifecycleMomentCard/);
    // The same scans applied to the current file must therefore find them.
    expect(overview).toMatch(/lifecycle/);
  });

  // P5 r1 pass A5 re-pin: the moment is ONE short note in the practice
  // header (the pack), never a card in the door.
  it("mounts the hook; the moment is the practice header's note, never a card", () => {
    expect(overview).not.toMatch(/import LifecycleMomentCard/);
    expect(overview).toContain("const now = useNowClock();");
    // H12: the Plus moment may hold this open\'s slot (hold), so the moment waits, never burns.
    expect(overview).toContain("useLifecycleMoment({ previousVisitAt, now: now.getTime(), hold: plusMoment.active || urgentSetupToday(childProfile, now), hardMoment: arborPause.paused })");
    expect((overview.match(/<LifecycleMomentCard/g) ?? []).length).toBe(0);
    expect(overview).toContain("headerNote={lifecycleNote}");
  });

  // B-LOOP-07 re-pin: the lifecycle moment is never a Today module any more —
  // it renders behind the "More for today" door, only when resolved.
  it("renders only when a moment was resolved AND the coordinator chose it (never a sibling module)", () => {
    // H11 (Arbor 2.0): the one exemption is the first evening's close, which
    // answers the sign-up the parent just finished and asks no proactive slot.
    expect(overview).toContain('const lifecycleKey = lifecycle.moment && (firstEvening || todayOffer.offer?.kind === "what-changed") ? LIFECYCLE_NOTE[lifecycle.moment.kind] : undefined;');
    expect(overview).toContain('const firstEvening = lifecycle.moment?.kind === "first-evening";');
    expect(overview).not.toMatch(/data-module="today-lifecycle"/);
  });

  it("mounts useLastVisit exactly once — the hook WRITES, so twice is a double stamp", () => {
    expect((overview.match(/useLastVisit\(/g) ?? []).length).toBe(1);
    // The lifecycle hook is handed the value, never allowed to re-derive it.
    expect(hook).not.toMatch(/useLastVisit/);
  });

  // B-TODAY-21: the since-strip is gone; the ONE What-changed card sits in the
  // anchor ROW (the seat the dev-map card held), so the lifecycle moment now
  // renders after that row — still after the day's action (P1-A).
  it("never leads the page: the note sits inside the practice card's header, else right after the lead; What changed sits in the week card below", () => {
    // Parity 9 Oct: Now places the note. v4 re-pin: the door dissolved; What
    // changed is lines inside "This week so far", far below the lead.
    const view = stripComments(todayFile("NowView.tsx"));
    expect(view).toContain("headerNote={lifecycleNote}");
    const note = view.indexOf('className="now-lifecycle-note"');
    expect(note).toBeGreaterThan(view.indexOf("<NowRecommendation"));
    // v10.1: the lead chain (with the note) is built before what waits (the Notice block).
    expect(note).toBeLessThan(view.indexOf("const noticeStep"));
    expect(view.indexOf("<NowWhatChangedLines")).toBeGreaterThan(view.indexOf("<NowThisWeek"));
    const lines = stripComments(todayFile("NowTodayLines.tsx"));
    expect(lines).toContain('<WhatChanged variant="lines"');
  });

  it("the budget has no lifecycle module id (todayModules v3: practice · notice · tonight · door)", () => {
    const src = fs.readFileSync(path.join(__dirname, "todayModules.ts"), "utf8");
    expect(src).toMatch(/export type TodayModuleId = "practice" \| "notice" \| "tonight" \| "door";/);
  });

  it("Rule A holds: Today renders at most three modules, a lifecycle moment included (it is not one)", () => {
    for (const evening of [false, true]) {
      const plan = planToday({ evening, practice: true, notice: true, tonight: true, practiceAnswered: true });
      expect(plan.order.length).toBeLessThanOrEqual(3);
      expect(plan.order).not.toContain("lifecycle" as never);
    }
  });

  it("day-0 with no data: the practice (from age) and notice only; the moment cannot be produced before a capture", () => {
    const plan = planToday({ evening: false, practice: true, notice: true, tonight: false });
    expect(plan.order).toEqual(["practice", "notice"]);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   The card: counts only, tokens only, RTL, 44px, every string through t()
   ═══════════════════════════════════════════════════════════════════════════ */
describe("LifecycleMomentCard — clinical firewall and house style", () => {
  it("NEGATIVE CONTROL: the scans catch the shapes they ban", () => {
    const scored = 'style={{ color: pct >= 70 ? "var(--arbor-clay)" : "var(--arbor-yellow-ink)" }}';
    const hex = 'style={{ background: "#f4f1ea" }}';
    const raw = "<h2>Welcome back</h2>";
    expect(scored).toMatch(/(?:pct|score|percent|accuracy)\s*>=\s*\d+\s*\?/);
    expect(hex).toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(raw).toMatch(/<h2>[A-Za-z]/);
    // The real file must match none of them.
    expect(card).not.toMatch(/(?:pct|score|percent|accuracy)\s*>=\s*\d+\s*\?/);
  });

  it("renders no percentage, score, ring or verdict tag", () => {
    for (const banned of [/\bpercent\b/i, /\bscore\b/i, /ProgressRing/, /\btoFixed\(/, /%\s*[<{]/]) {
      expect(card, `banned primitive ${banned}`).not.toMatch(banned);
    }
  });

  it("the accent is chosen by moment KIND, never by a value (no chromatic verdict)", () => {
    expect(card).toMatch(/const KIND_STYLE: Record<LifecycleMomentKind/);
    expect(card).toMatch(/const style = KIND_STYLE\[moment\.kind\]/);
    // A threshold-coloured branch is the exact shape the tree-wide firewall bans.
    expect(card).not.toMatch(/\?\s*"var\(--arbor-[\w-]+\)"\s*:\s*"var\(--arbor-[\w-]+\)"\s*\}/);
  });

  it("the only numbers it renders are the resolver's three counts", () => {
    expect(card).toMatch(/moment\.counts\.total/);
    expect(card).toMatch(/moment\.counts\.week/);
    expect(card).toMatch(/moment\.counts\.noticed/);
    // `daysAway` is not even in scope here — the card cannot leak the gap.
    expect(card).not.toMatch(/daysAway/);
  });

  it("token-only colour: no hex literal, no rgba (the ratchet)", () => {
    expect(card).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(card).not.toMatch(/rgba\(/);
    expect((card.match(/var\(--arbor-/g) ?? []).length).toBeGreaterThan(10);
  });

  it("RTL-safe and reachable: logical properties, mirrored chevrons, 44px targets", () => {
    expect(card).not.toMatch(/\b(?:ml|mr|pl|pr)-\d/);
    expect(card).toMatch(/rtl:-scale-x-100/);
    const buttons = (card.match(/<button/g) ?? []).length;
    const targets = (card.match(/min-h-\[44px\]|h-11/g) ?? []).length;
    expect(buttons).toBeGreaterThan(0);
    expect(targets).toBeGreaterThanOrEqual(buttons);
  });

  it("every user-visible string goes through t() — no inline copy, no HE ternary", () => {
    expect(card).not.toMatch(/uiLang\s*===\s*"he"\s*\?/);
    expect(card).not.toMatch(/>[A-Za-z][A-Za-z ']{4,}</);
    expect(card).toMatch(/t\(`elev\.lifecycle\.\$\{k\}\.title`/);
  });

  it("uses only icon names that exist in the shipped font subset", () => {
    const subset = new Set(
      fs
        .readFileSync(
          path.join(SRC_ROOT, "..", "public", "fonts", "material-symbols-rounded-subset.icons.txt"),
          "utf8",
        )
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    );
    expect(subset.size).toBeGreaterThan(100);
    // Every literal the card hands to <Icon> — the KIND_STYLE table plus the
    // inline `name="…"` props.
    const used = [
      ...[...cardRaw.matchAll(/icon:\s*"([a-z][a-z0-9_]*)"/g)].map((m) => m[1]),
      ...[...cardRaw.matchAll(/<Icon\s+name="([a-z][a-z0-9_]*)"/g)].map((m) => m[1]),
    ];
    expect(used.length, "no icon names extracted — the scan would pass vacuously").toBeGreaterThan(8);
    // A name outside the shipped subset renders as its own English ligature —
    // "cake" as the word cake, in the middle of a Hebrew parent's screen.
    const missing = used.filter((n) => !subset.has(n));
    expect(missing, `icon names outside the shipped subset: ${missing.join(", ")}`).toEqual([]);
    // NEGATIVE CONTROL: a name the subset genuinely lacks would be caught.
    expect(subset.has("rocket_launch_not_a_real_subset_entry")).toBe(false);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   ENG-L2 — the ask writes the real field, through the real sanitiser
   ═══════════════════════════════════════════════════════════════════════════ */
describe("ENG-L2 — the interests capture is wired to the field that already works", () => {
  it("writes interests[] + the timestamp through the profile seam", () => {
    expect(hook).toMatch(/updateChild\(childId, \{/);
    expect(hook).toMatch(/interests: cleaned/);
    expect(hook).toMatch(/interestsUpdatedAt: new Date\(now\)\.toISOString\(\)/);
  });

  it("every token passes the shared CI-29 sanitiser (never a hand-rolled filter)", () => {
    expect(hook).toMatch(/import \{ sanitizeInterestToken \} from "\.\.\/\.\.\/playbank\/select"/);
    expect(hook).toMatch(/sanitizeInterestToken\(v\)/);
  });

  it("the ask STAYS until it is answered; announcements retire after one render", () => {
    // ENG-L0 (2026-09-04) added "first-moment": it stopped being an
    // announcement and now carries the resumable day-0 chain (moment →
    // keepsake → tonight's story), which a one-render retirement would make
    // impossible to pick back up. The RULE is unchanged and is what the
    // assertions below actually protect: a kind is sticky only when it is an
    // open question or an unfinished walk, and everything else is marked seen
    // the first time it renders.
    // H11 (Arbor 2.0) adds "first-evening": it is still retired after the
    // render that draws it, but by NowFirstEvening's mount (markShown) rather
    // than by this hook, so an open of Now that could not draw it (a higher
    // lead, a paused Arbor) does not use it up unseen.
    // JOURNEY-05 adds "co-parent-ask": an open question (the invitation it creates must not vanish mid-answer);
    // it retires on "Not now" (dismiss) or once the invitation exists (markShown).
    expect([...LIFECYCLE_STICKY_KINDS].sort()).toEqual(["co-parent-ask", "first-evening", "first-moment", "interest-ask"]);
    expect(hook).toMatch(/const markShown = useCallback\(\(\) => \{\s*if \(momentKey\) markLifecycleSeen\(childId, momentKey\);/);
    expect(hook).toMatch(
      /if \(!LIFECYCLE_STICKY_KINDS\.has\(momentKind\)\) markLifecycleSeen\(childId, momentKey\)/,
    );
    // Negative control: the announcements really are NOT sticky, so the line
    // above is not vacuously true for every kind.
    for (const announcement of [
      "welcome-back",
      "birthday",
      "age-band",
      "first-month",
      "first-week",
      "day-one",
    ] as const) {
      expect(LIFECYCLE_STICKY_KINDS.has(announcement), `${announcement} must retire after one render`).toBe(false);
    }
  });

  it("the card offers curated chips from the EXISTING shared interest keys", () => {
    expect(card).toMatch(/"interest\.trains"/);
    expect(card).not.toMatch(/const SUGGESTION_LABELS[^=]*=\s*\[\s*"Trains"/);
  });

  it("claims only what is true: the copy promises PLAY, and only PLAY", () => {
    // WHAT CHANGED (2026-09-04, ENG-L2 trace). The original note here said
    // `interests` never reached the coach at all. That is no longer accurate:
    // ai/prompts.ts MODEL_PROFILE_FIELDS now allow-lists "interests" and
    // promptProfile projects it, so the tokens ARE serialised into
    // buildChatPrompt's "Current Child Profile Context" block.
    //
    // The assertion below still stands, and for a sharper reason: the coach is
    // given the interest as CONTEXT, and is nowhere INSTRUCTED to build on it.
    // Play selection is different — playbank/select.ts applies a real 1.3x
    // interest boost and names the match in the why-line. Copy that promised
    // the coach would use it would be promising an instruction that does not
    // exist in the prompt.
    expect(lifecycleEn["elev.lifecycle.loves.body"]).toBeTruthy();
    expect(lifecycleEn["elev.lifecycle.loves.body"]).not.toMatch(/\bcoach\b/i);
    expect(lifecycleEn["elev.lifecycle.loves.saved"]).not.toMatch(/\bcoach\b/i);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   The cascade this hook must not have
   ═══════════════════════════════════════════════════════════════════════════ */
describe("one open burns ONE moment, never the whole queue", () => {
  const armed = {
    onboardingCompletedAt: new Date(2026, 7, 28, 8).toISOString(),
    previousVisitAt: new Date(2026, 7, 1, 9).toISOString(),
    birthDate: "2022-09-04",
    band: "early-school",
    recordedBand: "preschool",
    interestCount: 0,
    totalMoments: 9,
    weekMoments: 0,
    noticedMilestones: 3,
    now: new Date(2026, 8, 4, 9).getTime(),
  };

  it("NEGATIVE CONTROL: a LIVE seen-set would burn every waiting moment in one pass", () => {
    // This is exactly what happens if the ledger feeding the resolver updates
    // when a moment is marked seen: the resolver yields the next one, the same
    // effect retires it, and the parent silently loses the lot.
    const live: string[] = [];
    for (let i = 0; i < 8; i++) {
      const m = resolveLifecycle({ ...armed, seen: [...live] }).moment;
      if (!m) break;
      live.push(m.key);
    }
    expect(live.length).toBeGreaterThan(1);
  });

  it("a FROZEN seen-set yields the same single moment however often it re-resolves", () => {
    const frozen: readonly string[] = [];
    const keys = new Set<string>();
    for (let i = 0; i < 8; i++) keys.add(resolveLifecycle({ ...armed, seen: frozen }).moment!.key);
    expect([...keys]).toHaveLength(1);
  });

  it("the hook freezes the ledger for the mount and never re-reads it into state", () => {
    // A ref pinned to the child id, read once — not useState + setLedger.
    expect(hook).toMatch(/ledgerRef\s*=\s*useRef</);
    expect(hook).toMatch(/ledgerRef\.current\?\.id !== childId/);
    expect(hook).not.toMatch(/setLedger\(/);
    // What hides the acted-on card is local state, not a re-resolve.
    // H12: a held open (the Plus moment holds the slot) shows and retires nothing.
    expect(hook).toMatch(/const moment = settled \|\| input\.hold \? null : state\.moment/);
  });
});

/* ═══════════════════════════════════════════════════════════════════════════
   No push, no email, no local notification — anywhere in this feature
   ═══════════════════════════════════════════════════════════════════════════ */
describe("in-app only — nothing here schedules or sends", () => {
  it("NEGATIVE CONTROL: the scan catches a scheduled-notification wiring", () => {
    const wouldBe = [
      'import { LocalNotifications } from "@capacitor/local-notifications";',
      "await LocalNotifications.schedule({ notifications: [{ id: 1 }] });",
    ].join("\n");
    expect(wouldBe).toMatch(/@capacitor\/local-notifications|LocalNotifications|\.schedule\(/);
  });

  it("no lifecycle file imports a notification, push or mail path", () => {
    for (const [name, src] of [
      ["card", card],
      ["hook", hook],
      ["spine", stripComments(read("lib/lifecycle.ts"))],
      ["ledger", stripComments(read("lib/lifecycleState.ts"))],
    ] as const) {
      for (const banned of [
        /@capacitor\/local-notifications/,
        /LocalNotifications/,
        /from "[^"]*\/push"/,
        /RESEND_API_KEY/,
        /\bsendMail\b|\bsendEmail\b/,
      ]) {
        expect(src, `${name} must not reach for ${banned}`).not.toMatch(banned);
      }
    }
  });

  it("the package still has no local-notifications dependency (nothing was added)", () => {
    const pkg = JSON.parse(read("../package.json")) as { dependencies?: Record<string, string> };
    expect(pkg.dependencies).toBeTruthy();
    expect(Object.keys(pkg.dependencies ?? {})).not.toContain("@capacitor/local-notifications");
  });
});
