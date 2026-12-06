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

export type ApprovedKind = "hard-moment" | "practice";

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
