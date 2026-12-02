/**
 * H22 (Arbor 2.0, AB-ForYou-D) — "a brief with sources". This week's brief is
 * a Learn read; each Learn shelf cites the public documents its reads draw on
 * (the catalogue's own PRACTICE_SOURCES, nothing invented), and the brief says
 * that the brief itself is Arbor's summary of them, marked as such.
 */
import { PRACTICE_SOURCES, type PracticeSource } from "../content/practices";
import type { LearnCategoryId } from "./learnLibrary";

const S = PRACTICE_SOURCES;

export const BRIEF_SOURCES: Readonly<Record<LearnCategoryId, readonly PracticeSource[]>> = {
  minds: [S.harvardExecutiveFunction, S.aapPowerOfPlay],
  language: [S.ashaActivities, S.harvardServeReturn],
  feelings: [S.cdcPositiveParenting, S.harvardServeReturn],
  behavior: [S.cdcPositiveParenting, S.aapBrightFutures],
  sleep: [S.aapHealthyChildrenSleep, S.nhsStartForLifeSleep],
  play: [S.aapPowerOfPlay, S.whoUnicefCcd],
  screens: [S.aapMediaYoungMinds, S.whoMovement],
  eating: [S.whoFeeding, S.aapBrightFutures],
  motion: [S.whoMovement, S.cdcMilestones],
  parent: [S.cdcPositiveParenting, S.harvardServeReturn],
};

export function briefSources(category: LearnCategoryId): readonly PracticeSource[] {
  return BRIEF_SOURCES[category] ?? [S.cdcPositiveParenting];
}
