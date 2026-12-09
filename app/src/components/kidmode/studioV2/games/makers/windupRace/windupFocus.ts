/** Keyboard and screen-reader focus between the Wind-up Racer's phases (Kids Studio wave 6).
 *  Each phase's own buttons come and go (the opening's tap-to-begin, Wind and Go while winding,
 *  Lean in a gusty run), so the control that carried the child on is usually gone and the browser
 *  drops focus to the page body. The racer hands focus (missions/useStepFocus) to the new phase's
 *  primary control, or, in a phase without one (the crouch, a calm run, a rest, the flourish),
 *  to the scene itself (`data-wr-scene`, the canvas the screen reader names), so the keys
 *  (Space to lean, Enter to go) keep working and focus stays in the game's dialog. */

/** The scene: a canvas named for the screen reader, focusable by script only (tabIndex -1). */
export const WINDUP_SCENE = '[data-wr-scene]';

export type WindupFocusPhase = 'openShot' | 'scoutPan' | 'winding' | 'crouching' | 'running' | 'resting' | 'flourish' | 'travelling' | 'finale' | 'finished';

/** Where focus goes when the racer enters `phase` (`gusts`: this chapter's run has a Lean button).
 *  At the finish card: Play again (inside the Studio the session's own result screen owns it). */
export function windupFocusTarget(phase: WindupFocusPhase, gusts: boolean): string {
  switch (phase) {
    case 'openShot': return '[data-play-skip]';
    case 'winding': return '[data-wr-wind]';
    case 'running': return gusts ? '[data-wr-lean]' : WINDUP_SCENE;
    case 'finished': return '[data-kid-finish-again]';
    default: return WINDUP_SCENE;
  }
}

/** The step key: a new phase, a new chapter, or the finish card each move focus once. */
export function windupFocusStep(phase: WindupFocusPhase, chapter: number, finished: boolean): string {
  return finished ? 'finished' : `${phase}:${chapter}`;
}
