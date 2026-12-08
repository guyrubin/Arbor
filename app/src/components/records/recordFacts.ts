/**
 * Arbor 3.0 V15 · Lane B1 — what one timeline entry says, as recorded. Pure.
 * A leaf speaks through the existing `leafStory` (the same headline, words and
 * "how" its source view shows); a step or plan through its ledger row. Nothing
 * here is inferred: a missing fact is null and renders as "Not recorded".
 */
import type { ActionLoopEntry } from "../../actionLoop/model";
import type { BehaviorLog, Milestone } from "../../types";
import { leafStory } from "../companion/portrait/LeafSource";
import type { PortraitRingsCopy } from "../companion/portrait/portraitRingsCopy";
import type { RecordsCopy } from "./recordsCopy";
import type { TimelineEntry } from "./recordsModel";

type T = (key: string, vars?: Record<string, string | number>) => string;

export interface EntryFacts {
  /** The headline (the parent's words where there are any). */
  what: string;
  /** The parent's own recorded words, or null. */
  words: string | null;
  /** How it was recorded (the source line). */
  how: string;
  /** What is known about this kind of record (type-level, never about the child). */
  known: string;
  /** What came before, only when the record itself holds it (a hard moment's "what happened first"). */
  before: string | null;
  /** What followed, only when recorded (a hard moment's resolution note, a step's own answer). */
  after: string | null;
  /** For a step: its answer afterwards and the date of that answer. */
  answer: { label: string; at: string | null } | null;
  /** For a step or plan: where it came from. */
  from: string | null;
}

export function entryFacts(e: TimelineEntry, ctx: { prc: PortraitRingsCopy; rc: RecordsCopy; t: T; milestones: readonly Milestone[]; logs: readonly BehaviorLog[]; gender: string | null; loops?: readonly ActionLoopEntry[] }): EntryFacts {
  const { rc } = ctx;
  if (e.leaf && e.leaf.observation.value.type === "practice") {
    // A practice the parent logged: its own words are the ledger row's (what they did / said).
    const row = (ctx.loops ?? []).find((r) => `actionLoops:${r.id}` === e.leaf!.id);
    // The practice's authored line names it; only the parent's own Tonight line counts as their words.
    const title = row ? (row.practiceDo?.trim() || row.recommendation.trim() || null) : null;
    const words = row?.whatHappened?.trim() || null;
    const answer = row?.outcome ? { label: rc.outcomes[row.outcome] ?? row.outcome, at: row.outcomeAt ?? null } : null;
    return { what: title ?? rc.timeline.practice, words, how: rc.timeline.practiceHow, known: rc.known[e.type], before: null, after: answer?.label ?? null, answer, from: null };
  }
  if (e.leaf) {
    const story = leafStory(e.leaf, { copy: ctx.prc, t: ctx.t, milestones: ctx.milestones, logs: ctx.logs, gender: ctx.gender });
    const words = story.words?.trim() || null;
    const what = words && e.leaf.kind !== "seen" ? words : story.title;
    const log = story.log;
    const hard = e.type === "hard";
    return {
      what, words, how: story.how, known: rc.known[e.type],
      before: hard && log?.trigger?.trim() ? log.trigger.trim() : null,
      after: log?.resolutionNotes?.trim() || null,
      answer: null, from: null,
    };
  }
  const row = e.loop!;
  const answer = row.outcome ? { label: rc.outcomes[row.outcome] ?? row.outcome, at: row.outcomeAt ?? null } : null;
  return {
    what: row.recommendation.trim(),
    // The step's line is its own wording (often authored), not the parent's words about the child.
    words: null,
    how: rc.timeline.stepFrom(rc.stepSources[row.source] ?? rc.stepSources.other),
    known: rc.known[e.type],
    before: null,
    after: answer ? `${answer.label}` : null,
    answer,
    from: rc.stepSources[row.source] ?? rc.stepSources.other,
  };
}
