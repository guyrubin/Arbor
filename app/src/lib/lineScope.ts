/**
 * H03 (Arbor 2.0, A-System §5 · DS-Spec "Ask Arbor line") — what the Arbor Line says on a
 * screen: its prompt, in the place's words, and its Knows chip.
 *
 * HONESTY (Gated in the H03 spec): the Knows chip names what the request ACTUALLY carries.
 * Every /chat request carries one child (coachDisclosure), never the family or the parent
 * alone, and no area. So the chip is always "Knows: {child}" — on Now, Family and For you
 * too — until a family or parent-only context mode is built and evaluated (G-EVAL), and the
 * area suffix ("· Talking") waits for the same. The For you prompt may speak to the parent
 * ("Ask anything about being a parent"); the chip still names the child it carries.
 */
import type { ActiveTab } from "./routes";
import { placeForTab } from "./companionPlaces";

export type LinePlaceholderKey =
  | "companion.line.placeholder.now"
  | "companion.line.placeholder.child"
  | "companion.line.placeholder.you"
  | "companion.line.placeholder.followup"
  | "companion.line.placeholder.week";

export type LineScope = {
  placeholderKey: LinePlaceholderKey;
  /** Variables for the placeholder ({name}). */
  vars: Record<string, string>;
  /** The scope the Knows chip names: the child the request carries. */
  knows: string;
  /** The active family question the request also carries ("" without one). */
  topic: string;
};

const firstName = (name: string | undefined): string => (name ?? "").trim().split(/\s+/)[0] ?? "";

export function lineScopeFor({ tab, childName, topicTitle, conversationShown = false }: { tab: ActiveTab; childName?: string; topicTitle?: string | null; conversationShown?: boolean }): LineScope {
  const name = firstName(childName);
  const knows = name;
  const topic = name ? (topicTitle ?? "").trim() : "";
  if (conversationShown && name) return { placeholderKey: "companion.line.placeholder.followup", vars: { name }, knows, topic };
  const place = placeForTab(tab).id;
  if (place === "learn") return { placeholderKey: "companion.line.placeholder.you", vars: {}, knows, topic };
  if ((place === "child" || place === "together") && name) return { placeholderKey: "companion.line.placeholder.child", vars: { name }, knows, topic };
  // polish 2 Dec (AB-Week-D): Now › Week asks about the week; the chip still names the child carried.
  if (tab === "weekly") return { placeholderKey: "companion.line.placeholder.week", vars: {}, knows, topic };
  return { placeholderKey: "companion.line.placeholder.now", vars: {}, knows, topic };
}

/** The Knows chip's scope words: "Dylan", or "Dylan · <question>" while a question is active. */
export function knowsScope(scope: { knows: string; topic: string }): string {
  return scope.topic ? `${scope.knows} · ${scope.topic}` : scope.knows;
}
