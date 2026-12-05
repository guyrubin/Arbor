import type { ActiveTab } from "../context/ArborContext";
import type { HubId } from "./surfaceContract";

export type NavItem = {
  tab: ActiveTab;
  label: string;
  /** Material Symbols Rounded ligature for the shared <Icon>: the glyph on this
   *  destination's pill in the hub's contextual pill row (Shell). One glyph per
   *  destination — components/ui/iconFamily.guard.test.ts fails when two
   *  different destinations share one. */
  msIcon: string;
  /** v3 IA-02: the pill's own short label key, when the nav.tab.<tab> name is
   *  too long for a pill or repeats the place it sits in. Absent → nav.tab.<tab>. */
  labelKey?: string;
};
/** Generalized sidebar badge: the two legacy app-state badges
 *  ("milestone" | "plans") OR a free-form { kind: "count" } slot that any
 *  category can carry (e.g. Ask Arbor unread coach count), fed from app state in
 *  the Sidebar (never hardcoded). */
export type NavBadge = "milestone" | "plans" | { kind: "count" } | { kind: "dot" };
export type NavSection = {
  /** One of the ten Heartwood hub ids (surfaceContract HUB_IDS) — typed so the
   *  sections, the surface contracts, and usePulses() can never drift apart
   *  (the pulse map is a Record<HubId, …> consumed by section id). */
  id: HubId;
  label: string;
  /** Material Symbols Rounded ligature for the hub's glyph (UC-2 visual-match),
   *  rendered via the shared <Icon> (MobileNav's More sheet). The three
   *  companion places — Now / My child / Together — take their glyphs from
   *  lib/companionPlaces.ts, never from here. */
  msIcon: string;
  /** optional sidebar badge fed from app state */
  badge?: NavBadge;
  /** The FULL set of leaf capabilities that resolve to this category. Used by
   *  sectionForTab() for direct highlight resolution. NOT all of these appear
   *  in the sub-tab pill row — see `primaryTabs`. */
  items: NavItem[];
  /** UC-3: the CURATED, short sub-tab pill row (the wireframe's CATFEAT feel):
   *  the hub/Overview item first + at most 1–2 truly primary leaves. The hub's
   *  secondary capabilities live in `tools` below (NOT a global drawer).
   *  subTabsForSection() returns THIS; hubTabsForSection() returns primary +
   *  primaryTabs + tools as the full contextual pill set. */
  primaryTabs: NavItem[];
  /** UC-6: the hub's OWN secondary capabilities — the tools that used to live in
   *  the (now-removed) global TOOLS drawer, folded into the hub they belong to.
   *  Rendered as contextual pills (after the primary sub-tabs) when you are in
   *  this hub, so tools feel integrated rather than a separate drawer. */
  tools: NavItem[];
};

/**
 * Heartwood D2+D3 (fluid IA): the TEN-hub Arbor information architecture —
 * TODAY · JOURNAL · ASK ARBOR · BEHAVIORS · GROWTH · PRACTICE · STORIES ·
 * LEARN · CARE NETWORK · PROFILE.
 *
 * D2 split the former ACADEMY into two hubs along the register seam: STORIES
 * (child-starring content — Story Journeys, Bedtime Stories, Hero Comics) vs
 * LEARN (parent learning — Masterclasses, Learn Library, Family Formation).
 * D3 promoted PRACTICE from a Growth tools pill to its own depth-0 hub owning
 * the kid-facing drill suite (speech/mimic/feelings/journey/adventures);
 * Copilot stays in Growth per canon. The Weekly Report re-homed from Profile
 * to Today.
 *
 * Each category exposes a SHORT primary sub-tab set (its CATFEAT row) plus its
 * own `tools` (secondary capabilities). UC-6 REMOVED the global TOOLS drawer:
 * each hub's tools are now folded into that hub and rendered as contextual pills
 * (hubTabsForSection = primary + sub-tabs + tools), so the sidebar is the ten
 * hubs only and tools feel integrated rather than a separate drawer.
 *
 * NOTHING is dropped: the union of (category hubs) + (primaryTabs) + (per-hub
 * tools) + (TAB_SECTION_FALLBACK) covers EVERY one of the 43 ActiveTab routes —
 * the navigation guard test enforces this 43-route floor.
 */
export const SECTIONS: NavSection[] = [
  {
    id: "today",
    label: "Today",
    msIcon: "home",
    items: [
      { tab: "overview", label: "Overview", msIcon: "dashboard" },
      { tab: "day-windows", label: "Day Windows", msIcon: "schedule" },
      { tab: "smart-reminders", label: "Smart Reminders", msIcon: "notifications" },
    ],
    // Today is a single-surface hub; its tools (Day Windows, Reminders, and —
    // Heartwood D3 — the Weekly Report, re-homed from Profile as the week's
    // rhythm readout) render as contextual pills inside the hub.
    primaryTabs: [
      { tab: "overview", label: "Overview", msIcon: "dashboard" },
    ],
    tools: [
      { tab: "day-windows", label: "Day Windows", msIcon: "schedule" },
      { tab: "smart-reminders", label: "Reminders", msIcon: "notifications" },
      { tab: "weekly", label: "Weekly Report", msIcon: "bar_chart" },
    ],
  },
  {
    id: "journal",
    label: "Journal",
    msIcon: "edit_note",
    // Journal and Story are two DENSITIES of one timeline surface (TimelineTab),
    // not two capabilities: they render the same ledger stream. The density
    // toggle lives IN the surface, so the hub exposes a single capability — a
    // pill row switching the same thing would re-create the duplication this
    // collapse removes. `timeline` is therefore no longer a separately-navigable
    // leaf; it stays a valid deep-link route that resolves back to this section
    // via TAB_SECTION_FALLBACK.
    items: [
      { tab: "journal", label: "Journal", msIcon: "edit_note" },
    ],
    primaryTabs: [
      { tab: "journal", label: "Journal", msIcon: "edit_note" },
    ],
    tools: [],
  },
  {
    id: "ask",
    label: "Ask Arbor",
    msIcon: "forum",
    badge: { kind: "count" },
    items: [
      { tab: "coach", label: "Ask Arbor", msIcon: "forum" },
    ],
    primaryTabs: [
      { tab: "coach", label: "Ask Arbor", msIcon: "forum" },
    ],
    tools: [],
  },
  {
    id: "behaviors",
    label: "Behaviors",
    msIcon: "monitoring",
    items: [
      { tab: "behaviors", label: "Behaviors", msIcon: "monitoring" },
      { tab: "plans", label: "Action Plans", msIcon: "tune" },
    ],
    primaryTabs: [
      { tab: "behaviors", label: "Behaviors", msIcon: "monitoring" },
    ],
    // Action Plans moved here from Growth (clarity): every plan template is a
    // behavior challenge (morning departure, screen shutdown, sibling conflict),
    // so "turn a challenge into a step-by-step plan" is a Behaviors tool.
    tools: [
      { tab: "plans", label: "Action Plans", msIcon: "tune" },
    ],
  },
  {
    id: "growth",
    label: "Growth",
    msIcon: "eco",
    badge: "milestone",
    items: [
      // B-GROWTH-06: a sprout, not a gauge — no meter metaphor on a child.
      { tab: "development", label: "Development", msIcon: "eco" },
      { tab: "milestones", label: "Milestones", msIcon: "check_circle" },
      { tab: "language", label: "Language & Communication", msIcon: "translate" },
      { tab: "daily-play", label: "Daily Play", msIcon: "playing_cards" },
    ],
    // Growth is now purely developmental: Development hub + the two clinical
    // spines (milestones, language), with Daily Play and the Development Check as
    // tools. Action Plans moved to Behaviors. Heartwood D3: the Practice Studio
    // pill promoted OUT of Growth into its own depth-0 Practice hub; Copilot
    // stays homed here per canon (fallback → growth).
    primaryTabs: [
      // B-GROWTH-06: a sprout, not a gauge — no meter metaphor on a child.
      { tab: "development", label: "Development", msIcon: "eco" },
      { tab: "milestones", label: "Milestones", msIcon: "check_circle" },
      { tab: "language", label: "Language & Communication", msIcon: "translate" },
    ],
    tools: [
      // B-GROWTH-25: the Routines pill is gone — #/routines retired to Plans,
      // where the twelve boards are one-tap plan templates.
      { tab: "daily-play", label: "Daily Play", msIcon: "playing_cards" },
      // M4 surfacing (IA masterplan): the quick-check screener was fallback-only
      // (reachable via one ChildProfile JumpLink) — now a visible Growth pill.
      { tab: "screening", label: "Development Check", msIcon: "fact_check" },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    msIcon: "extension",
    // Heartwood D3: Practice promoted from a Growth tools pill to a depth-0 hub.
    // #/practice hosts the parent-register Practice Studio LAUNCHER (the door
    // into the ten practice worlds); the kid-register Hero Arcade lives only
    // inside Kid Mode. The standalone drill routes (speech/mimic/feelings/
    // journey/adventures) are the hub's tools: listing them here renders them
    // as always-visible one-click pills in the hub's contextual pill row
    // (hubTabsForSection) IN ADDITION to the launcher's tiles — they were
    // already reachable as deep links pre-D3, but the pill row widens the
    // register seam (kid-register worlds one click from parent chrome).
    // RESOLVED (IA-08 / RUN-12, Guy default ratified 2026-09-07): `tools` is
    // EMPTY. The six drill routes are reached through the launcher's own tiles
    // (PracticeStudioTab), which say what each world nurtures and how many
    // sessions the child has had — a parent door. The pill row put the same six
    // one click from parent chrome with no such framing, and the routes stay
    // valid deep links via TAB_SECTION_FALLBACK (`check:floors` walks them).
    items: [
      { tab: "practice", label: "Practice Studio", msIcon: "extension" },
    ],
    primaryTabs: [
      { tab: "practice", label: "Practice Studio", msIcon: "extension" },
    ],
    tools: [],
  },
  {
    id: "stories",
    label: "Stories",
    msIcon: "auto_stories",
    // Heartwood D2 (Academy split, register seam): STORIES is the child-starring
    // half — Story Journeys render AS personalized comics starring the child's
    // hero; Bedtime Stories and Hero Comics are the hub's tools. The parent-
    // learning half lives in the LEARN hub.
    items: [
      { tab: "stories", label: "Story Journeys", msIcon: "auto_stories" },
    ],
    primaryTabs: [
      { tab: "stories", label: "Story Journeys", msIcon: "auto_stories" },
    ],
    tools: [
      // W2-SHELLPLAY r2 (stories): ONE evening door. The Bedtime pill rendered
      // the same BedtimeStoryBody as the Tonight cover's "From today" mode, two
      // evening doors above the fold. The pill leaves the Stories row; the route
      // stays live (TAB_SECTION_FALLBACK maps it to this hub) for its own
      // doors — the Overview Tonight card, search — and its contract demotes
      // into "stories" (surfaceContract demotionTarget). No capability is lost.
      // M4 surfacing (IA masterplan): Hero Comics is THE viral surface — an
      // in-hub tile AND a one-click pill; resolves here via fallback.
      { tab: "comics", label: "Hero Comics", msIcon: "auto_awesome" },
    ],
  },
  {
    id: "learn",
    label: "Learn",
    msIcon: "school",
    // Heartwood D2 (Academy split, register seam): LEARN is the parent-learning
    // half — Masterclasses (hub) + Learn Library, with Family Formation as the
    // hub's tool. Child-starring content lives in the STORIES hub. NOTE: the
    // section id "learn" is ALSO a route id (the Learn Library leaf), so
    // #/learn deep-links land on the Library (routes are canon and always win
    // over aliases) while the sidebar hub button opens Masterclasses.
    items: [
      { tab: "masterclasses", label: "Parent Masterclasses", msIcon: "school" },
      { tab: "learn", label: "Learn Library", msIcon: "local_library" },
    ],
    primaryTabs: [
      { tab: "masterclasses", label: "Parent Masterclasses", msIcon: "school" },
      { tab: "learn", label: "Learn Library", msIcon: "local_library" },
    ],
    tools: [
      { tab: "family", label: "Family Formation", msIcon: "favorite" },
    ],
  },
  {
    id: "care",
    label: "Care, together",
    msIcon: "diversity_1",
    items: [
      { tab: "consult", label: "Consult", msIcon: "assessment" },
      { tab: "school-brief", label: "School Brief", msIcon: "backpack" },
      { tab: "sharing", label: "Trusted Sharing", msIcon: "share" },
      { tab: "appointments", label: "Appointments", msIcon: "calendar_month" },
      { tab: "safety", label: "Safety & Escalation", msIcon: "gpp_maybe" },
      { tab: "handoff", label: "Visit summary", msIcon: "description" },
    ],
    // Hub (Consult) + Safety (the load-bearing escalation surface). School Brief,
    // Trusted Sharing and Appointments are the hub's contextual tools (folded out
    // of the drawer). W4.4: My Care Team merged into Trusted Sharing — one
    // roster surface over the same share grants.
    // v3 FEAT-09: the full Care row is Consult · Safety · Care summary · School
    // brief · Trusted sharing · Appointments. Safety stays second (primaryTabs);
    // Care summary (#/handoff, the summary builder) leads the tools. The pill
    // names are short (nav.pill.*); nav.tab.* stays the long name search and the
    // Safety ring read.
    primaryTabs: [
      { tab: "consult", label: "Consult", msIcon: "assessment" },
      { tab: "safety", label: "Safety", msIcon: "gpp_maybe", labelKey: "nav.pill.safety" },
    ],
    tools: [
      { tab: "handoff", label: "Visit summary", msIcon: "description" },
      { tab: "school-brief", label: "School brief", msIcon: "backpack", labelKey: "nav.pill.school-brief" },
      { tab: "sharing", label: "Trusted sharing", msIcon: "share", labelKey: "nav.pill.sharing" },
      { tab: "appointments", label: "Appointments", msIcon: "calendar_month" },
    ],
  },
  {
    id: "profile",
    label: "Profile",
    msIcon: "person",
    items: [
      { tab: "profile", label: "Development Profile", msIcon: "person" },
    ],
    // Hub only. B-CAREPRO-38: Child Memory retired into About (RETIRED_ROUTES;
    // the ledger opens in place there), so it is no longer a tool here and
    // resolves to Profile via TAB_SECTION_FALLBACK. B-CAREPRO-24: The
    // Science left the pill row — it still resolves to Profile via
    // TAB_SECTION_FALLBACK (highlight) and keeps its TrustLink, EvidenceChip
    // and Settings doors. Heartwood D3: the Weekly Report re-homed to Today.
    primaryTabs: [
      { tab: "profile", label: "Development Profile", msIcon: "person" },
    ],
    tools: [],
  },
];

/**
 * Map any leaf tab to its owning section — including tabs that are NOT surfaced
 * as primary items, so the sidebar still highlights the right category when one
 * of those views opens by deep link or programmatic navigation. The guard test
 * (navigation.test.ts) asserts sectionForTab() resolves for EVERY ActiveTab.
 */
export const TAB_SECTION_FALLBACK: Partial<Record<ActiveTab, HubId>> = {
  // Growth — the development hub absorbs copilot/screening; strengths is
  // folded into the Development Profile but resolves to Growth's map spine.
  // Copilot stays homed in Growth per canon (NOT the Practice hub).
  copilot: "growth",
  screening: "growth",
  strengths: "growth",
  // B-GROWTH-25: #/routines retired to Plans (RETIRED_ROUTES) — it resolves
  // to the hub that owns plans.
  routines: "behaviors",
  // B-CAREPRO-38: #/memory retired to About (RETIRED_ROUTES) — Profile highlights.
  memory: "profile",

  // Practice (Heartwood D3) — the standalone drill routes are the Practice
  // hub's tools; they stay valid deep links resolving here for highlighting,
  // reached through the launcher's tiles.
  journey: "practice",
  speech: "practice",
  mimic: "practice",
  feelings: "practice",
  adventures: "practice",

  // Journal — Story is the rich DENSITY of the one timeline surface, reached by
  // the in-surface density toggle (and deep links), not by its own pill.
  timeline: "journal",

  // Today — the Weekly Report is the week's rhythm readout, re-homed from
  // Profile to the Today hub (Heartwood D3).
  weekly: "today",
  // v10.1: Now › Family plan (its own pill in HOME_PILLS.now).
  "family-plan": "today",

  // Ask Arbor — coach is a first-class section. B-ASKJB-12: #/scholar is
  // retired to coach (RETIRED_ROUTES; its lens choice is Ask's ToneSheet) but
  // keeps its seat, mapped to Ask so the sidebar highlights.
  scholar: "ask",

  // Stories / Learn (Heartwood D2 Academy split) — Hero Comics is a Stories
  // tool (child-starring register); Family Formation a Learn tool (parent
  // register). Both stay valid deep-link routes mapped for highlight.
  comics: "stories",
  // W2-SHELLPLAY r2: ONE evening door — the Bedtime pill left the Stories row
  // (the cover's "From today" mode is the same body); the route stays a valid
  // deep link for its own doors (Overview Tonight card, search).
  "bedtime-stories": "stories",
  family: "learn",
  // H19 (Arbor 2.0 R2): Together › Programs highlights the Practice hub, as Routines does.
  programs: "practice",

  // Care — the former handoff/reports/find-pro doors live inside Consult; they
  // stay valid, deep-linkable routes mapped to Care so the sidebar highlights.
  reports: "care",
  handoff: "care",
  "find-pro": "care",
  // W4.4: My Care Team merged into Trusted Sharing — #/care-team stays a valid
  // deep-link route resolving to Care (Shell hosts it on TrustedSharing).
  "care-team": "care",
  // Internal/admin: attribution dashboard reached by deep link / admin Settings.
  attribution: "care",
  // UC-4: The Science is a product trust/editorial page, not a care surface —
  // re-homed to Profile (Profile › The Science) so the TOOLS entry and the
  // sidebar highlight agree.
  science: "profile",
};

/**
 * v10 (design system v10.1, Guy 16 Nov 2026) — routes that render with NO pill
 * row. Only the admin attribution dashboard: it keeps its Care highlight
 * (TAB_SECTION_FALLBACK) but is not a capability a parent moves between.
 * Gentle reminders and Your day at a glance now wear Now's row (they fold into
 * Now's pills); Safety keeps Care's row.
 */
export const NO_PILL_ROW_TABS: ReadonlySet<ActiveTab> = new Set<ActiveTab>(["attribution"]);

/**
 * v10 — the pill row of every home, and the ONLY rendered pill order for a
 * route whose home it is. Three places and three doors, at most two levels
 * deep (home, then pill); a view inside a pill (a chip, a filter) changes the
 * screen in place and is never a pill. 15 pills: 4 · 3 · 3 · 0 · 2 · 3 (Now's
 * fourth, Family plan, joins with its route). Every folded route stays a deep
 * link and lights the pill it belongs to (PILL_LIT).
 *   - Now:      Today · Week (NOW-09: Plans went back to Together, lit as Routines).
 *   - My child: Milestones · Moments · About <name>.
 *   - Together: Routines · Play · Stories (the old in-page filter row, now the
 *               shell's row).
 *   - Talk:     none; a panel over any page.
 *   - For you, the parent: For you · Library.
 *   - Care: no row (CARE-02); People and sharing is in the avatar menu.
 * One glyph per destination, checked with SECTIONS by
 * components/ui/iconFamily.guard.test.ts; `history` stays Talk's.
 */
export type PillHome = HomeId;
/** @deprecated v4 name; every home has a row now. */
export type PillPlace = PillHome;
export const HOME_PILLS: Readonly<Record<PillHome, readonly NavItem[]>> = {
  now: [
    // The home pill is drawn from lib/companionPlaces (the place's own glyph
    // and name); this glyph only keeps the row's one-glyph check whole.
    // H14 (Arbor 2.0, AB-Now-D / AB-Week-D): Now's two tabs are Today and Week.
    { tab: "overview", label: "Today", msIcon: "home", labelKey: "nav.pill.today" },
    { tab: "weekly", label: "Week", msIcon: "bar_chart", labelKey: "nav.pill.weekly" },
    // NOW-09 (AB-Now-D, DS-Scope §1): Now is Today and Week only. Plans are the child's
    // routines and live in Together (TAB_HOME); Now's focus card and Week keep their doors.
  ],
  // H07 (Arbor 2.0): Family is a place of its own; its pill is the Family plan the
  // Now row used to carry. One pill draws no row (Shell shows a row above one), so
  // the place opens the plan itself until H05/H08 bring Inbox · Next two weeks.
  family: [
    { tab: "family-plan", label: "Family plan", msIcon: "groups", labelKey: "nav.pill.family-plan" },
  ],
  child: [
    // H15 (Arbor 2.0): Portrait · Milestones · Moments · About (B-Portrait-D tabs).
    { tab: "development", label: "Portrait", msIcon: "yard", labelKey: "nav.pill.development" },
    { tab: "milestones", label: "Milestones", msIcon: "map", labelKey: "nav.pill.milestones" },
    { tab: "timeline", label: "Moments", msIcon: "photo_library", labelKey: "nav.pill.portrait" },
    { tab: "profile", label: "About", msIcon: "person", labelKey: "nav.pill.profile" },
  ],
  together: [
    { tab: "practice", label: "Routines", msIcon: "extension", labelKey: "nav.pill.routines" },
    { tab: "daily-play", label: "Play", msIcon: "playing_cards", labelKey: "nav.pill.play" },
    { tab: "stories", label: "Stories", msIcon: "auto_stories", labelKey: "nav.pill.stories" },
    // H19 (Arbor 2.0 R2): Programs is Together's fourth tab (the program page stays #/development?view=program).
    { tab: "programs", label: "Programs", msIcon: "self_improvement", labelKey: "nav.pill.programs" },
  ],
  talk: [],
  // H22 (Arbor 2.0 R2): For you is one place with two in-page tabs (This week ·
  // Your playbook, `?view=playbook`), like Family's views; no generic library,
  // so the Library pill left. #/learn still opens a read and lights For you.
  learn: [
    { tab: "masterclasses", label: "For you", msIcon: "school", labelKey: "nav.pill.foryou" },
  ],
  // CARE-02 (AB-Care-D): Care is one page with no tab row; #/consult is Care. People and
  // sharing is a row of the avatar menu (DS-Objects "Menu › People and sharing"), and
  // #/sharing, #/reports stay addresses whose Back returns to Care.
  care: [
    { tab: "consult", label: "Care", msIcon: "assessment", labelKey: "nav.pill.visits" },
  ],
};
/** @deprecated v4 alias of HOME_PILLS. */
export const PLACE_PILLS = HOME_PILLS;

/**
 * v10 — which pill a folded route lights. A former screen keeps its route (a
 * deep link, a search hit, a door inside a view) and, while it is open, the row
 * says which pill it belongs to. A route not listed lights its own pill, if it
 * has one, and otherwise none (Safety, Gentle reminders' Now).
 */
export const PILL_LIT: Readonly<Partial<Record<ActiveTab, ActiveTab>>> = {
  // Now
  "day-windows": "weekly",
  "smart-reminders": "overview",
  // My child
  // H15: #/milestones is its own pill now (the milestone map).
  screening: "development",
  copilot: "development",
  journal: "timeline",
  behaviors: "timeline",
  language: "timeline",
  memory: "profile",
  strengths: "profile",
  science: "profile",
  // Together
  // NOW-09: a plan (and the retired routines id) is a routine of the child's: it lights Routines.
  plans: "practice",
  routines: "practice",
  journey: "practice",
  speech: "daily-play",
  mimic: "daily-play",
  feelings: "daily-play",
  adventures: "daily-play",
  "bedtime-stories": "stories",
  comics: "stories",
  family: "stories",
  // For you (H22): a read opened from This week's brief lights For you.
  learn: "masterclasses",
  // Care, together
  handoff: "consult",
  "school-brief": "consult",
  "find-pro": "consult",
  appointments: "consult",
  // CARE-02: People and sharing (#/sharing, #/care-team) is a menu row, not a pill; it lights none.
};

/** The pill `tab` lights in its home's row (itself when it is a pill). */
export function pillLitTab(tab: ActiveTab): ActiveTab {
  return PILL_LIT[tab] ?? tab;
}

/** v10 — true when `tab` is itself a pill of its home's row. */
export function isPillReading(tab: ActiveTab): boolean {
  return HOME_PILLS[homeIdForTab(tab)].some((it) => it.tab === tab);
}
/** @deprecated v4 name of isPillReading. */
export const isPlaceReading = isPillReading;

/** The pill Shell lights for `tab`: its own or the one it folds into, if that pill is in its home's row. */
export function litPillFor(tab: ActiveTab): ActiveTab | null {
  const lit = pillLitTab(tab);
  return HOME_PILLS[homeIdForTab(tab)].some((it) => it.tab === lit) ? lit : null;
}

/** Homes whose first pill is the home's own name ("Now", "For you"). */
const FIRST_PILL_IS_HOME: ReadonlySet<HomeId> = new Set<HomeId>(["now", "family", "learn", "care"]);

/**
 * NOW-05 (DS-Scope §4: one scope marker per screen) — routes whose page draws its own scope
 * marker and eyebrow beside its title (AB-Week-D: "Family · Dylan and Leni · NOW › WEEK · …";
 * For you: the parent's own "You" chip and "For you · <day>").
 * The shell draws no scope line above them, so the screen never carries two markers.
 */
// The desk scope line also carries the account menu (Care, Safety, settings: A-System section 3), so it
// is never hidden. A page may draw its own marker only until the shell chip reads the right scope
// (Family · names / You · parent, the household scope); then the page marker goes, not the shell line.
export const PAGE_DRAWS_SCOPE: ReadonlySet<ActiveTab> = new Set<ActiveTab>([]);
export function pageDrawsScope(tab: ActiveTab): boolean {
  return PAGE_DRAWS_SCOPE.has(tab);
}

/**
 * v10 — the top bar's breadcrumb after the home's title: place › pill › view.
 * V77: the lit pill always shows, except on the first pill of Now and For you,
 * where the place stands alone ("Now", not "Now › Now"); a folded route adds
 * its own view name (nav.view.<route>) after the pill it lights. A route may
 * add one last level of its own (lib/shellSlots useShellCrumb). Talk is a
 * panel and Safety lights its ring, so neither has a crumb.
 */
export function shellCrumbFor(tab: ActiveTab): { pill: ActiveTab | null; view: ActiveTab | null } {
  const home = homeIdForTab(tab);
  // Talk is a panel; a rowless admin route keeps its Back link instead.
  if (home === "talk" || NO_PILL_ROW_TABS.has(tab)) return { pill: null, view: null };
  // V77 N-Safety-D: the lit Safety ring already says where you are.
  if (tab === "safety") return { pill: null, view: null };
  const row = HOME_PILLS[home];
  const lit = litPillFor(tab);
  // V77: the crumb names the lit pill, the first one too (My child › Milestones,
  // Together › Routines, Care, together › Visits), except where the first pill
  // is the home's own name (Now, For you): the title already says it.
  const pill = lit && !(row[0]?.tab === lit && FIRST_PILL_IS_HOME.has(home)) ? lit : null;
  const view = lit === tab ? null : tab === row[0]?.tab ? null : tab;
  return { pill, view };
}

/** The pill row Shell renders for `tab` (empty = none): its home's row. */
export function pillRowFor(_section: NavSection, tab: ActiveTab): readonly NavItem[] {
  if (NO_PILL_ROW_TABS.has(tab)) return [];
  return HOME_PILLS[homeIdForTab(tab)];
}

export function sectionForTab(tab: ActiveTab): NavSection {
  const direct = SECTIONS.find((s) => s.items.some((i) => i.tab === tab));
  if (direct) return direct;
  const fallbackId = TAB_SECTION_FALLBACK[tab];
  return SECTIONS.find((s) => s.id === fallbackId) ?? SECTIONS[0];
}

/**
 * v3 IA-04 (table A) — every route's v3 HOME: one of the three places a parent
 * stands in (now · child · together) or one of the three doors they open
 * (talk · learn · care). A route takes its hub's home, so a new route lands
 * somewhere without a second edit; TAB_HOME names only the routes whose v3
 * home differs from their hub's. lib/companionPlaces turns the id into its
 * place or door (homeForTab) and into the place Back returns to (placeForTab).
 * It lives here so companionPlaces keeps importing only this module and
 * i18nCompanion. SECTIONS and TAB_SECTION_FALLBACK are untouched: a home is
 * where a route belongs, not which hub highlights. v3 IA-02: the home also
 * picks the pill row (pillRowFor → PLACE_PILLS).
 */
/** H07 (Arbor 2.0): five places (now · family · child · together · learn = For you),
 *  then the two doors that are not places (talk, a panel; care, its own entry below
 *  the divider). The id `learn` names For you, to keep its routes and pills unchurned. */
export type HomeId = "now" | "family" | "child" | "together" | "talk" | "learn" | "care";
const SECTION_HOME: Record<HubId, HomeId> = { today: "now", growth: "child", journal: "child", profile: "child", behaviors: "child", practice: "together", stories: "together", ask: "talk", learn: "learn", care: "care" };
/** Daily Play is a Growth tool, but in v3 it is play the family shares, so it
 *  lives in Together. FEAT-07: plans (and the retired routines id, which still
 *  redirects to plans) live in Together too, beside the Together Routines
 *  category that starts and runs a routine plan. */
/** v10: Plans (and the retired routines id) move to Now; How Arbor works sits
 *  under About; Family formation is a Stories ritual; Safety's page sits under
 *  Care (its own hub already resolves there). */
const TAB_HOME: Partial<Record<ActiveTab, HomeId>> = {
  "daily-play": "together",
  // NOW-09 (DS-Scope §1): routines and plans are the child's, so they live in Together.
  plans: "together",
  routines: "together",
  science: "child",
  family: "together",
  // H07: the Family place. #/family stays Family formation (a Stories ritual); the
  // Family PLACE is the family-plan route, never #/family.
  "family-plan": "family",
};

export function homeIdForTab(tab: ActiveTab): HomeId {
  return TAB_HOME[tab] ?? SECTION_HOME[sectionForTab(tab).id];
}

export function primaryTabOf(section: NavSection): ActiveTab {
  return section.primaryTabs[0].tab;
}

/**
 * UC-3: the CURATED Overview-first sub-tab pill row for a section — the section's
 * primary (hub/Overview) item first, followed by at most 1–2 truly primary
 * leaves (the wireframe's CATFEAT feel). The hub's secondary capabilities live
 * in `section.tools` (surfaced by hubTabsForSection), NOT a global drawer.
 */
export function subTabsForSection(section: NavSection): NavItem[] {
  return section.primaryTabs;
}

/**
 * UC-6: the hub's FULL contextual pill set — primary first, then its remaining
 * primary sub-tabs, then its own tools (the secondary capabilities that used to
 * live in the global TOOLS drawer, now folded into the owning hub). De-duped by
 * tab. Shell renders this row when length > 1, so a hub shows ALL its
 * capabilities as contextual pills and tools feel integrated, not a separate
 * drawer.
 *
 * Order: [primaryTabOf] + (primaryTabs minus primary) + tools.
 */
export function hubTabsForSection(section: NavSection): NavItem[] {
  const primary = section.primaryTabs[0];
  const ordered = [primary, ...section.primaryTabs.slice(1), ...section.tools];
  const seen = new Set<ActiveTab>();
  const out: NavItem[] = [];
  for (const it of ordered) {
    if (seen.has(it.tab)) continue;
    seen.add(it.tab);
    out.push(it);
  }
  return out;
}

/**
 * TJB-25 / RUN-07 / IA-07 — Today's compact pill set (Guy default #16).
 *
 * MEASURED at 390 (ledger-TJB Screen 1): Today's row is four pills — Overview,
 * Day Windows, Reminders, Weekly Report — in an 80 px sticky band, and the
 * fourth sat off-screen in BOTH scroll directions with no affordance saying it
 * was there. Two of the four are settings-grade panels a parent opens rarely
 * and deliberately (Day Windows is a read-only rhythm view; Reminders is a
 * preferences dashboard); the Weekly Report is the one Today pill that is a
 * destination in the day's own rhythm. So below `md` the row collapses to
 * Overview + Weekly Report, and the two panels keep their doors elsewhere —
 * Reminders and Day Windows are both rows in Settings, and both routes stay
 * valid deep links (law 6: nothing here removes a route, only a pill).
 *
 * The hiding is a CLASS, not a filtered list: the pills stay in the DOM and
 * return at `md` with no JS, no media-query hook and no second render path.
 */
export const COMPACT_HIDDEN_TOOLS: Readonly<Partial<Record<HubId, readonly ActiveTab[]>>> = {
  today: ["day-windows", "smart-reminders"],
};

/** True when `tab`'s pill is hidden below `md` inside `section`. */
export function isCompactHiddenTool(section: NavSection, tab: ActiveTab): boolean {
  return (COMPACT_HIDDEN_TOOLS[section.id] ?? []).includes(tab);
}
