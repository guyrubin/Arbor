/**
 * H03 (Arbor 2.0, A-System §5 · DS-Spec "Ask Arbor line") — what the Arbor Line says on a
 * screen: its prompt, in the place's words, and its Knows chip.
 *
 * HONESTY (Gated in the H03 spec): the chip's NAME is what the request actually carries.
 * Every /chat request carries one child (coachDisclosure), never the family or the parent
 * alone. So `knows` is always the child ("Knows: Dylan") — on Now, Family and For you too —
 * until a family or parent-only context mode is built and evaluated (G-EVAL; SHELL-01/07).
 *
 * S2 (Arbor Design System 2030): after the child the chip says WHERE the parent asks from,
 * as the place boards draw it — "Dylan · Talking" on Portrait and Milestones (the open area,
 * published by the page through `useLinePlaceArea`), "Dylan · My child" on Moments and
 * About, "Dylan · Together" on Together's tabs, "Dylan · the family" on Family. An active
 * family question (FEAT-01, carried as its topicId) wins over the place. The prompt follows
 * the place and, on Together and Family, its tab or view. Places publish through this module;
 * they never edit the Line.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { ActiveTab } from "./routes";
import { placeForTab } from "./companionPlaces";
import type { DomainId } from "./domains/registry";

export type LinePlaceholderKey =
  | "companion.line.placeholder.now"
  | "companion.line.placeholder.child"
  | "companion.line.placeholder.you"
  | "companion.line.placeholder.followup"
  | "companion.line.placeholder.week"
  // S2: the place boards' own prompts (components/line/lineCopy.ts).
  | "line:placeholder.family"
  | "line:placeholder.family.weeks"
  | "line:placeholder.child.area"
  | "line:placeholder.moments"
  | "line:placeholder.together.practice"
  | "line:placeholder.together.daily-play"
  | "line:placeholder.together.stories"
  | "line:placeholder.together.programs";

/** What the chip says after the child: the place, or the open area. Words are resolved by the Line. */
export type LinePlaceTopic =
  | { kind: "area"; area: DomainId }
  | { kind: "place"; place: "child" | "together" | "family" };

export type LineScope = {
  placeholderKey: LinePlaceholderKey;
  /** Variables for the placeholder ({name}, {area}: an area id the Line turns into words). */
  vars: Record<string, string>;
  /** The scope the Knows chip names: the child the request carries. */
  knows: string;
  /** The active family question the request also carries ("" without one). */
  topic: string;
  /** S2: where the parent asks from, when no question is active (null: nothing to add). */
  place: LinePlaceTopic | null;
};

const firstName = (name: string | undefined): string => (name ?? "").trim().split(/\s+/)[0] ?? "";

const TOGETHER_TABS = ["practice", "daily-play", "stories", "programs"] as const;

export function lineScopeFor({ tab, childName, topicTitle, conversationShown = false, area = null, familyView = null }: {
  tab: ActiveTab; childName?: string; topicTitle?: string | null; conversationShown?: boolean;
  /** S2: the area the page has open (Portrait, Milestones), published through useLinePlaceArea. */
  area?: DomainId | null;
  /** S2: Family's view (`?view=weeks` asks about dates). */
  familyView?: string | null;
}): LineScope {
  const name = firstName(childName);
  const knows = name;
  const topic = name ? (topicTitle ?? "").trim() : "";
  const at = (placeholderKey: LinePlaceholderKey, vars: Record<string, string>, place: LinePlaceTopic | null): LineScope =>
    ({ placeholderKey, vars, knows, topic, place: name && !topic ? place : null });
  if (conversationShown && name) return at("companion.line.placeholder.followup", { name }, null);
  const placeId = placeForTab(tab).id;
  if (placeId === "learn") return at("companion.line.placeholder.you", {}, null);
  if (placeId === "family") {
    return at(familyView === "weeks" ? "line:placeholder.family.weeks" : "line:placeholder.family", {}, { kind: "place", place: "family" });
  }
  if (placeId === "together" && name) {
    const own = (TOGETHER_TABS as readonly string[]).includes(tab) ? `line:placeholder.together.${tab}` as LinePlaceholderKey : "companion.line.placeholder.child";
    return at(own, { name }, { kind: "place", place: "together" });
  }
  if (placeId === "child" && name) {
    if ((tab === "development" || tab === "milestones") && area) return at("line:placeholder.child.area", { area }, { kind: "area", area });
    if (tab === "timeline") return at("line:placeholder.moments", {}, { kind: "place", place: "child" });
    return at("companion.line.placeholder.child", { name }, { kind: "place", place: "child" });
  }
  if (placeId === "together" || placeId === "child") return at("companion.line.placeholder.now", {}, null);
  // polish 2 Dec (AB-Week-D): Now › Week asks about the week; the chip still names the child carried.
  if (tab === "weekly") return at("companion.line.placeholder.week", {}, null);
  return at("companion.line.placeholder.now", {}, null);
}

/** The Knows chip's scope words: "Dylan", "Dylan · <question>" or "Dylan · <place>". */
export function knowsScope(scope: { knows: string; topic: string }): string {
  return scope.topic ? `${scope.knows} · ${scope.topic}` : scope.knows;
}

/* ── S2: the open area, published by the page (never by editing the Line) ── */

let openArea: DomainId | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const l of listeners) l(); };

export function publishLineArea(area: DomainId | null): void {
  if (openArea === area) return;
  openArea = area;
  emit();
}
export function readLineArea(): DomainId | null { return openArea; }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The Line reads the area the page has open (null when no page publishes one). */
export function useLineArea(): DomainId | null {
  return useSyncExternalStore(subscribe, readLineArea, () => null);
}

/** A page with an open area calls this; the Line follows it, and forgets it when the page leaves. */
export function useLinePlaceArea(area: DomainId | null): void {
  useEffect(() => {
    publishLineArea(area);
  }, [area]);
  useEffect(() => () => publishLineArea(null), []);
}
