/** The makers' one idle-hint timings (KS3-I D1), React-free so the pure rules
 * modules (mammothStory, paperBoatRules, seasonDialRules) can read them without
 * pulling in a component or a hook. play/playJuice re-exports them beside
 * `useIdleHint`; nothing else defines a hint time. */
export const IDLE_HINT = {
  /** Quiet time before the first hint on a step, in ms. */
  first: 1500,
  /** Quiet time before the one repeat, in ms. */
  again: 6000,
  /** Shows per step: the first, and one repeat. */
  shows: 2,
} as const;

/** For a frame loop: is a show due after `idleMs` of quiet on a step that has
 * shown `shown` times? Never once the step has had its first and its repeat. */
export function idleHintDue(idleMs: number, shown: number, first: number = IDLE_HINT.first, again: number = IDLE_HINT.again): boolean {
  if (!(shown < IDLE_HINT.shows) || !Number.isFinite(idleMs)) return false;
  return idleMs >= (shown > 0 ? again : first);
}
