/**
 * kidExitRecap — KID-12: the parent strip shown on Kid Mode EXIT.
 *
 * The parent hands over the device, the child plays, and the parent used to
 * get nothing back: `closeKidMode` cleared state and returned nothing, and no
 * "since last visit" source read the practice ledgers. The copy and the fold
 * already existed (`lib/i18nElevation/childsignals.ts`, `foldChildActivity`) —
 * they were simply never mounted on the exit path.
 *
 * This module is the pure half: given the activity ledgers and the moment Kid
 * Mode opened, it produces ONE parent-register line naming what happened.
 *
 * ── TWO REGISTERS, KEPT APART (binding) ─────────────────────────────────────
 * The strip is shown on EXIT, to the PARENT. It is never rendered inside Kid
 * Mode and never uses kid.* copy. Equally, nothing here is a reward, a score,
 * or a streak the child would see — it reuses the existing parent-facing
 * `elev.childsignals.title.*` counts.
 *
 * ── CLINICAL FIREWALL ───────────────────────────────────────────────────────
 * COUNTS ONLY. Correctness, ratings and scores exist on the raw practice
 * records and are deliberately never read here — same rule `foldChildActivity`
 * follows. No percentage, no verdict, no colour meaning good or bad.
 */

/** The activity kinds the exit strip can name (mirrors ChildActivityType).
 *  B-SHELL-04: `hero` joined — a finished hero story was the one thing a child
 *  could do in Kid Mode that the exit recap never named. The guard in
 *  kidExitRecap.test.ts pins KID_ACTIVITY_KINDS ⊇ ChildActivityType. */
export type KidActivityKind = "practice" | "speech" | "mimic" | "adventure" | "mission" | "hero";

export const KID_ACTIVITY_KINDS: readonly KidActivityKind[] = [
  "hero",
  "speech",
  "mimic",
  "adventure",
  "mission",
  "practice",
];

/** Timestamps only — the ledgers' other fields are deliberately not accepted,
 *  so a score can never reach this module even by accident. */
export type KidActivityLedgers = Partial<Record<KidActivityKind, (string | number | undefined | null)[]>>;

export type KidActivityCounts = Partial<Record<KidActivityKind, number>>;

type Stamped = { timestamp?: string | null };
/**
 * B-KID-31 (KA-20, VETO): the ONE builder of the activity ledgers, so every
 * caller counts only what HAPPENED — a Mood Mountain check-in is the child
 * saying how they feel, not a round (`kind === "mood-checkin"` is dropped,
 * the starEvents rule), and a story counts only when FINISHED (`completedAt`;
 * a started-not-finished book is not a story read). Hero runs are optional:
 * the Practice door reports stories by title through its own `stories` line.
 */
export function kidActivityLedgers(
  practice: {
    speech: { items: Stamped[] };
    mimic: { items: Stamped[] };
    missions: { items: Stamped[] };
    adventures: { items: Stamped[] };
    events: { items: (Stamped & { kind: string })[] };
  },
  heroRuns?: { completedAt?: string | null }[],
): KidActivityLedgers {
  return {
    speech: practice.speech.items.map((x) => x.timestamp),
    mimic: practice.mimic.items.map((x) => x.timestamp),
    mission: practice.missions.items.map((x) => x.timestamp),
    adventure: practice.adventures.items.map((x) => x.timestamp),
    practice: practice.events.items.filter((x) => x.kind !== "mood-checkin").map((x) => x.timestamp),
    ...(heroRuns ? { hero: heroRuns.filter((r) => r.completedAt).map((r) => r.completedAt) } : {}),
  };
}

const msOf = (stamp: string | number | undefined | null): number | null => {
  if (stamp == null || stamp === "") return null;
  const ms = typeof stamp === "number" ? stamp : Date.parse(stamp);
  return Number.isFinite(ms) ? ms : null;
};

/** How many rows each ledger gained since `sinceMs`. Kinds with none are
 *  omitted entirely, so a quiet session produces an empty object (and no
 *  strip) rather than a row of zeroes. */
export function countsSince(ledgers: KidActivityLedgers, sinceMs: number): KidActivityCounts {
  const out: KidActivityCounts = {};
  for (const kind of KID_ACTIVITY_KINDS) {
    let n = 0;
    for (const stamp of ledgers[kind] ?? []) {
      const ms = msOf(stamp);
      if (ms != null && ms >= sinceMs) n += 1;
    }
    if (n > 0) out[kind] = n;
  }
  return out;
}

/**
 * B-KID-143 / B-BOOK-47: a recap belongs to the exact child/account that
 * entered Kid Mode. If auth or the selected child ever changes mid-session,
 * suppress the old recap rather than offering a potentially mixed-family
 * Keep action after exit. A switch back does NOT revive the old session.
 * This is ephemeral UI state; it records no child data.
 */
export function makeKidExitRecapScopeGuard(initialScope: string | null): {
  observe(scope: string | null): void;
  mayOffer(): boolean;
} {
  // Firebase restores a persisted user asynchronously. A not-yet-known owner
  // is NOT an account switch: bind once auth resolves, then never rebind.
  let expected = initialScope;
  let changed = false;
  return {
    observe(scope: string | null) {
      if (scope === null) return;
      if (expected === null) expected = scope;
      else if (scope !== expected) changed = true;
    },
    mayOffer() { return expected !== null && !changed; },
  };
}

/** Total rows across every kind — the "was anything at all done?" test. */
export function totalActivity(counts: KidActivityCounts): number {
  return KID_ACTIVITY_KINDS.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0);
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/**
 * The ONE parent-register line, or null when nothing happened (no strip, no
 * empty toast). `t` must resolve the `elev.childsignals.*` keys — pass
 * `withChildSignals(t, he)` so the existing EN + HE aggregated titles are
 * reused verbatim rather than re-authored.
 */
export function kidExitRecapLine(
  counts: KidActivityCounts,
  t: Translate,
  childName: string,
  /** B-PLAY-05: extra parent-register parts (finished story titles) and the
   *  wrapper key; the exit strip passes neither and is unchanged. */
  opts: { extraParts?: readonly string[]; stripKey?: string } = {},
): string | null {
  const parts: string[] = [];
  for (const kind of KID_ACTIVITY_KINDS) {
    const n = counts[kind];
    if (!n) continue;
    parts.push(t(`elev.childsignals.title.${kind}.${n === 1 ? "one" : "many"}`, { count: n }));
  }
  for (const extra of opts.extraParts ?? []) if (extra.trim()) parts.push(extra);
  if (parts.length === 0) return null;
  const name = childName.trim() || t("elev.childsignals.prov.fallback");
  return t(opts.stripKey ?? "elev.learnCare.kidExit.strip", {
    name,
    summary: parts.join(t("elev.learnCare.kidExit.join")),
  });
}

/**
 * B-BOOK-47: the exit line with the book finished in this session — its title
 * among the parts, then its AUTHORED ask-after question. Parent register (the
 * exit strip); the book comes from the read ledger, which holds no path or
 * choice, so the line can never name the one the child took.
 */
export function kidExitRecapWithBook(
  counts: KidActivityCounts,
  t: Translate,
  childName: string,
  book: { title: string; question: string } | null,
  /** H24: parts named before the book (a Kids Studio session's per-world
   *  counts), so the studio recap composes its book line through this helper. */
  opts: { extraParts?: readonly string[] } = {},
): string | null {
  const extraParts = [...(opts.extraParts ?? []), ...(book ? [t("elev.learnCare.kidExit.book", { title: book.title })] : [])];
  const strip = kidExitRecapLine(counts, t, childName, extraParts.length ? { extraParts } : {});
  return strip && book?.question ? `${strip}. ${t("elev.learnCare.kidExit.askAfter", { question: book.question })}` : strip;
}

/** B-PLAY-05: the fallback window when no Kid Mode session is known (7 days). */
export const SINCE_LAST_PLAY_FALLBACK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * B-PLAY-05 + W2-SHELLPLAY critic r1 — the Practice door's ONE sentence:
 * "Since Tuesday, Dylan played 3 rounds and finished <title>."
 *
 * One unit ("rounds": every ledger row is one round played), one stated window
 * (the weekday the latest Kid Mode session began; "In the last 7 days" when
 * none is known — the fallback window), and at most one finished story title,
 * which the caller renders bidi-isolated in the editorial face. Hebrew takes
 * the verb's gender from the child's profile; with no gender on file it uses
 * an impersonal form — never a slash. null when nothing happened, so day 0
 * renders nothing. Counts only — no correctness, no score, no streak.
 */
export interface DoorSinceSentence {
  /** Text before the story title (or the whole sentence when there is none). */
  before: string;
  /** The finished story's title, or null. Render inside a bidi isolate. */
  title: string | null;
  after: string;
  rounds: number;
}

/** The window the door sentence and the Practice tiles share, named once:
 *  "In the last 7 days" (fallback) · "Today" · "Since {weekday}". */
export function doorWindowLabel(input: { sinceMs: number; sinceIsFallback: boolean; nowMs: number; uiLang: "en" | "he"; t: Translate }): string {
  const locale = input.uiLang === "he" ? "he-IL" : "en-GB";
  const sameDay = new Date(input.sinceMs).toDateString() === new Date(input.nowMs).toDateString();
  return input.sinceIsFallback
    ? input.t("elev.practice.door.when.week")
    : sameDay
    ? input.t("elev.practice.door.when.today")
    : input.t("elev.practice.door.when.day", {
        day: new Intl.DateTimeFormat(locale, { weekday: "long" }).format(new Date(input.sinceMs)),
      });
}

/** The sentinel split around the title, so the title can be its own node. */
const TITLE_SLOT = "[[title]]";

export function doorSinceSentence(input: {
  ledgers: KidActivityLedgers;
  stories: ReadonlyArray<{ title: string; completedAt?: string | null }>;
  sinceMs: number;
  /** true when sinceMs is the 7-day fallback, not a known session start. */
  sinceIsFallback: boolean;
  nowMs: number;
  uiLang: "en" | "he";
  gender?: string | null;
  t: Translate;
  childName: string;
  /** W2-SHELLPLAY critic r2: the Practice page passes the SUM of its tile
   *  chips (studioCountsSince), so the door never counts what no tile shows. */
  total?: number;
}): DoorSinceSentence | null {
  const rounds = input.total ?? totalActivity(countsSince(input.ledgers, input.sinceMs));
  const story = input.stories.find((s) => {
    const ms = msOf(s.completedAt ?? null);
    return ms != null && ms >= input.sinceMs && !!s.title?.trim();
  });
  if (rounds === 0 && !story) return null;

  const when = doorWindowLabel(input);
  const g = input.gender === "boy" || input.gender === "girl" ? input.gender : "neutral";
  const shape = rounds > 0 && story ? "playedFinished" : rounds > 0 ? "played" : "finished";
  const name = input.childName.trim() || input.t("elev.childsignals.prov.fallback");
  const roundsText = rounds > 0 ? input.t(rounds === 1 ? "elev.practice.door.rounds.one" : "elev.practice.door.rounds.many", { n: rounds }) : "";
  const full = input.t(`elev.practice.door.sentence.${shape}.${g}`, {
    when,
    name,
    rounds: roundsText,
    title: story ? TITLE_SLOT : "",
  });
  if (!story) return { before: full, title: null, after: "", rounds };
  const [before, after = ""] = full.split(TITLE_SLOT);
  return { before, title: story.title.trim(), after, rounds };
}
