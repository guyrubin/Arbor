/**
 * H03 (Arbor 2.0, A-System §5 · DS-Spec "Ask Arbor line") — what the Arbor Line says on a
 * screen: its prompt, in the place's words, and its Knows chip.
 *
 * HONESTY (Gated in the H03 spec): the Knows chip names what the request ACTUALLY carries.
 * Every /chat request carries one child (coachDisclosure), never the family or the parent
 * alone, and no area or place. So the chip is always "Knows: {child}" (plus an active family
 * question, which /chat carries as its topicId) — on Now, Family and For you too — until a
 * family or parent-only context mode is built and evaluated (G-EVAL; SHELL-01/07), and the
 * area / place suffix ("· Talking", "· Together") waits for the same: /chat must carry it
 * first (critic S2-C1-03; Guy's decision, LINE_KNOWS_NAMES_PLACE).
 *
 * S2 (Arbor Design System 2030): the PROMPT follows the place and, on Portrait and
 * Milestones, the open area ("Ask about Talking, or keep something you saw", published by the
 * page through `useLinePlaceArea`); on Together and Family, its tab or view. `place` records
 * where the parent asks from, ready for the chip once the request carries it. Places publish
 * through this module; they never edit the Line.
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
  | "line:placeholder.together.programs"
  // S2 (critic S2-C1-02): the phone's short prompts (linePhonePlaceholder).
  | "line:placeholder.family.phone"
  | "line:placeholder.family.weeks.phone"
  | "line:placeholder.child.area.phone"
  | "line:placeholder.moments.phone"
  | "line:placeholder.together.practice.phone"
  | "line:placeholder.together.daily-play.phone"
  | "line:placeholder.together.stories.phone"
  | "line:placeholder.together.programs.phone"
  | "line:placeholder.week.phone"
  // DS 2030 AB-Care-D: Care's landing asks about the visit (the chip still names only the child).
  | "line:placeholder.care"
  | "line:placeholder.care.phone";

/** Critic S2-C1-03 (H03 honesty gate): the chip names the place only once /chat carries it.
 *  Off until Guy decides and the request sends the area or place (CoachTab / ArborContext /
 *  the /chat contract). The prompt names the place meanwhile; the chip claims nothing more. */
export const LINE_KNOWS_NAMES_PLACE = false as boolean;

/** What the chip would say after the child: the place, or the open area. Words are resolved by the Line. */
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
  if (tab === "consult" && name) return at("line:placeholder.care", {}, null);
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

/** SHELL-05 (critic S2-C1-02): below 1024 px the Line draws the place's SHORT prompt, so it
 *  fits at 390 px in English and Hebrew. The place boards' long prompts are desktop-length;
 *  the phone boards draw the short line. Keys without a long form pass through. */
export function linePhonePlaceholder(key: LinePlaceholderKey): LinePlaceholderKey {
  if (key === "companion.line.placeholder.week") return "line:placeholder.week.phone";
  if (key.startsWith("line:") && !key.endsWith(".phone")) return `${key}.phone` as LinePlaceholderKey;
  return key;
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
