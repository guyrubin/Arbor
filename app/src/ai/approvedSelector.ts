/**
 * V15 wave 2 AI-01 — the typed, allow-listed selector for AI suggestions.
 *
 * A model may only PICK from items the server already approved; it never
 * writes a URL, a route, a payload or an action. `selectApproved` reads the
 * model's chosen item IDS (bare strings) and returns only the matching items
 * of a server-built catalog. Every href is built here, by app code, from the
 * catalog item (`routeHash`) — never from model text.
 *
 * The catalog passes the existing governance gates at build time:
 *  - hard-moment guides: `availableHardMomentCards` (hardMomentPublication:
 *    published or inside the active pilot window, not withdrawn, not expired,
 *    bilingual, age-fit for the child);
 *  - practices: `isPracticePublishable` (isPublishableContent, fail-closed for
 *    drafts) and the child's own age band.
 *
 * Fail-closed on everything else: unknown ids, anything that is not a short
 * slug (URLs, `#/…` hashes, `javascript:`), objects carrying their own
 * href/action/payload, duplicates, and anything past the read cap.
 */
import type { ContentLocale, LocalizedText } from "../content/governance.js";
import { hardMomentCatalogue, type HardMomentCard } from "../content/hardMomentCards.js";
import { availableHardMomentCards } from "../content/selectCards.js";
import { isPracticePublishable, PRACTICES, type Practice } from "../content/practices.js";
import { bandForAgeMonths } from "../lib/milestoneData.js";
import { routeHash, type ActiveTab } from "../lib/routes.js";
import type { PilotRelease } from "../content/pilotRelease.js";
import { learnCardById } from "../learn/learnCards.js";
import { ROUTINES, routinesForAge } from "../lib/routines.js";
import { programRenderable } from "../content/pilotRenderable.js";
import { programById, programName } from "../content/programs/index.js";
import { isDomainId } from "../lib/domains/registry.js";
import { en as DOMAIN_NAMES_EN, he as DOMAIN_NAMES_HE } from "../lib/i18nElevation/domains.js";

/** V15 AI-02: "learn" | "routine" | "program" | "area" are the typed objects an answer may point to. */
export type ApprovedKind = "hard-moment" | "practice" | AnswerObjectKind;
export type AnswerObjectKind = "learn" | "routine" | "program" | "area";

/** One server-approved item. `route`/`params` are app-owned; the model never sees or sets them. */
export interface ApprovedCatalogItem {
  readonly id: string;
  readonly kind: ApprovedKind;
  readonly title: LocalizedText;
  readonly route: ActiveTab;
  readonly params: Readonly<Record<string, string>>;
}

export type ApprovedCatalog = ReadonlyMap<string, ApprovedCatalogItem>;

/** What a surface may render: exactly these fields, href built by app code. */
export interface ApprovedSelection {
  readonly id: string;
  readonly kind: ApprovedKind;
  readonly title: LocalizedText;
  readonly href: string;
}

/** A catalog id is a short lowercase slug; nothing with `:`, `/`, `#`, `?`, spaces or case games. */
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,79}$/;
/** Entries read from the model's list at most — a flood is not scanned past this. */
export const MAX_MODEL_IDS = 12;
/** Selections returned at most (a surface shows a handful, never a feed). */
export const MAX_SELECTIONS = 3;

export interface CatalogContext {
  ageMonths: number | null | undefined;
  locale: ContentLocale;
  now?: Date;
  release?: PilotRelease;
}

/**
 * The server-side approved catalog for one child, built only from items the
 * governance gates admit right now. Pass `hardMoments` / `practices` only in
 * tests; production reads the shipped catalogues.
 */
export function buildApprovedCatalog(
  context: CatalogContext,
  sources: { hardMoments?: HardMomentCard[]; practices?: readonly Practice[] } = {},
): ApprovedCatalog {
  const now = context.now ?? new Date();
  const catalog = new Map<string, ApprovedCatalogItem>();
  const months = context.ageMonths;
  for (const card of availableHardMomentCards({ ...context, now }, sources.hardMoments ?? hardMomentCatalogue)) {
    if (!ID_PATTERN.test(card.id)) continue;
    catalog.set(card.id, Object.freeze({ id: card.id, kind: "hard-moment", title: card.title, route: "behaviors", params: Object.freeze({}) }));
  }
  if (typeof months === "number" && Number.isFinite(months) && months >= 0) {
    const band = bandForAgeMonths(months).label;
    for (const practice of sources.practices ?? PRACTICES) {
      if (!ID_PATTERN.test(practice.id) || catalog.has(practice.id)) continue;
      if (!isPracticePublishable(practice, now)) continue;
      if (bandForAgeMonths(practice.ageMonths).label !== band) continue;
      catalog.set(practice.id, Object.freeze({
        id: practice.id,
        kind: "practice",
        title: practice.do,
        route: "journal",
        params: Object.freeze({ shelf: practice.shelf }),
      }));
    }
  }
  return catalog;
}

/** The model's chosen ids: a bare array of strings, or `{ ids: string[] }`. Anything else → none. */
function modelIds(modelOutput: unknown): unknown[] {
  if (Array.isArray(modelOutput)) return modelOutput;
  if (modelOutput && typeof modelOutput === "object" && !Array.isArray(modelOutput)) {
    const ids = (modelOutput as { ids?: unknown }).ids;
    if (Array.isArray(ids)) return ids;
  }
  return [];
}

/**
 * Keep only catalog items the model named by id. Non-string entries (objects
 * with their own href/action/payload, numbers, nulls) are dropped whole — the
 * selector never lifts an id out of an object the model shaped.
 */
export function selectApproved(modelOutput: unknown, catalog: ApprovedCatalog, limit = MAX_SELECTIONS): ApprovedSelection[] {
  const cap = Math.max(0, Math.min(MAX_SELECTIONS, Math.floor(limit) || 0));
  const out: ApprovedSelection[] = [];
  const seen = new Set<string>();
  for (const raw of modelIds(modelOutput).slice(0, MAX_MODEL_IDS)) {
    if (out.length >= cap) break;
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (!ID_PATTERN.test(id) || seen.has(id)) continue;
    // Own-property lookup only: a prototype key ("constructor", "__proto__") never resolves.
    const item = catalog.get(id);
    if (!item || item.id !== id) continue;
    seen.add(id);
    out.push(Object.freeze({ id: item.id, kind: item.kind, title: item.title, href: `#${routeHash(item.route, item.params)}` }));
  }
  return out;
}

/* ════════════════════════════════════════════════════════════════════════════
   V15 AI-02 — native typed objects in a coach answer.

   The turn's object catalog holds ONLY existing, eligible app objects the
   server re-validated for this request: a live Learn read (learnCardById —
   pilot window, withdrawn ids), a ready-made routine offered at this age
   (routinesForAge), a development area (the domain registry) and the child's
   ACTIVE program (server-read enrolment — never a client claim). Catalog keys
   are namespaced `<kind>.<id>` so kinds never collide; the model picks keys
   (through the existing `sourceCardsUsed` list) and the server returns bare
   `{ kind, id }` refs. Titles, states and links are resolved by app code on
   the client from its own registries; no model text ever reaches a link.
   ════════════════════════════════════════════════════════════════════════════ */

export const ANSWER_OBJECT_KINDS: readonly AnswerObjectKind[] = ["learn", "routine", "program", "area"];
/** A server-validated reference: exactly these two fields. */
export interface AnswerObjectRef { readonly kind: AnswerObjectKind; readonly id: string }
/** Candidates read from a request at most. */
export const MAX_OBJECT_CANDIDATES = 6;

const isAnswerKind = (v: unknown): v is AnswerObjectKind => typeof v === "string" && (ANSWER_OBJECT_KINDS as readonly string[]).includes(v);
export const answerObjectKey = (kind: AnswerObjectKind, id: string): string => `${kind}.${id}`;

const areaTitle = (id: string): LocalizedText => ({ en: DOMAIN_NAMES_EN[`elev.domains.${id}`] ?? id, he: DOMAIN_NAMES_HE[`elev.domains.${id}`] ?? id });

/** One candidate → its catalog item, or null when it is not an eligible existing object right now. */
function objectItem(kind: AnswerObjectKind, id: string, ctx: { ageMonths: number | null | undefined; now: Date; activeProgramId: string | null }): ApprovedCatalogItem | null {
  if (!ID_PATTERN.test(id)) return null;
  const key = answerObjectKey(kind, id);
  if (!ID_PATTERN.test(key)) return null;
  switch (kind) {
    case "learn": {
      const card = learnCardById(id, ctx.now);
      return card ? { id: key, kind, title: card.title, route: "learn", params: {} } : null;
    }
    case "routine": {
      const offered = routinesForAge(typeof ctx.ageMonths === "number" && Number.isFinite(ctx.ageMonths) ? ctx.ageMonths : null);
      const routine = ROUTINES.find((r) => r.id === id);
      return routine && offered.includes(routine) ? { id: key, kind, title: routine.title, route: "practice", params: { routine: id } } : null;
    }
    case "program": {
      // Only the enrolment the server itself read — a client cannot name a program into the answer.
      const program = id === ctx.activeProgramId ? programById(id) : undefined;
      const name = program && programRenderable(program, ctx.now) ? programName(id) : undefined;
      return name ? { id: key, kind, title: name, route: "development", params: { view: "program" } } : null;
    }
    case "area":
      return isDomainId(id) ? { id: key, kind, title: areaTitle(id), route: "development", params: { view: "area", area: id } } : null;
  }
}

/**
 * The turn's object catalog. `candidates` is untrusted request input
 * (`[{ kind, id }]`, read up to MAX_OBJECT_CANDIDATES); `learnCardId` is the
 * Learn read the request was grounded on; `activeProgramId` comes from the
 * server's own enrolment read. Anything not eligible right now is left out.
 */
export function buildAnswerObjectCatalog(input: {
  candidates?: unknown;
  learnCardId?: unknown;
  activeProgramId?: string | null;
  ageMonths: number | null | undefined;
  now?: Date;
}): ApprovedCatalog {
  const ctx = { ageMonths: input.ageMonths, now: input.now ?? new Date(), activeProgramId: input.activeProgramId ?? null };
  const pairs: [unknown, unknown][] = [];
  if (typeof input.learnCardId === "string") pairs.push(["learn", input.learnCardId]);
  if (Array.isArray(input.candidates)) {
    for (const raw of input.candidates.slice(0, MAX_OBJECT_CANDIDATES)) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      pairs.push([(raw as { kind?: unknown }).kind, (raw as { id?: unknown }).id]);
    }
  }
  if (ctx.activeProgramId) pairs.push(["program", ctx.activeProgramId]);
  const catalog = new Map<string, ApprovedCatalogItem>();
  for (const [kind, id] of pairs) {
    if (!isAnswerKind(kind) || typeof id !== "string") continue;
    const item = objectItem(kind, id, ctx);
    if (item && !catalog.has(item.id)) catalog.set(item.id, Object.freeze({ ...item, params: Object.freeze({ ...item.params }) }));
  }
  return catalog;
}

/** The model's picks (its raw cited ids) → bare `{ kind, id }` refs of catalog objects, capped at MAX_SELECTIONS. */
export function selectAnswerObjects(modelIds: unknown, catalog: ApprovedCatalog): AnswerObjectRef[] {
  return selectApproved(modelIds, catalog).flatMap((pick) => {
    if (!isAnswerKind(pick.kind)) return [];
    return [Object.freeze({ kind: pick.kind, id: pick.id.slice(pick.kind.length + 1) })];
  });
}

/**
 * The prompt block that offers the catalog to the model (rides the existing
 * knowledgeContext channel, so the pinned template is untouched). Empty when
 * the catalog is empty: those requests stay byte-identical.
 */
export function renderAnswerObjectsBlock(catalog: ApprovedCatalog): string {
  if (catalog.size === 0) return "";
  const what: Record<AnswerObjectKind, string> = { learn: "Learn read", routine: "ready-made routine", program: "the family's active program", area: "development area of the child's record" };
  const lines = [...catalog.values()].flatMap((item) => isAnswerKind(item.kind) ? [`- ${item.id} — ${what[item.kind]}: "${item.title.en.slice(0, 120)}"`] : []);
  return (
    "\n\nARBOR OBJECTS (existing places in Arbor the parent can open; if your answer points the parent to one, add its id exactly as written to sourceCardsUsed; never invent an id, never write a link):\n" +
    lines.join("\n")
  );
}

/**
 * Client normalization seam: a stored or received `answerObjects` list →
 * known-kind, slug-shaped refs only (reads MAX_MODEL_IDS entries, no duplicates).
 * The renderer then resolves each against its own registries, drops misses
 * and shows at most MAX_SELECTIONS.
 */
export function normalizeAnswerObjects(raw: unknown): AnswerObjectRef[] {
  if (!Array.isArray(raw)) return [];
  const out: AnswerObjectRef[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, MAX_MODEL_IDS)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const { kind, id } = item as { kind?: unknown; id?: unknown };
    if (!isAnswerKind(kind) || typeof id !== "string" || !ID_PATTERN.test(id)) continue;
    const key = answerObjectKey(kind, id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ kind, id });
  }
  return out;
}
