import { seeded, type Course, type RunState } from './foxTrailRules';

/** One firefly per landscape, on a lamp that a move can wake. The route
 * changes with the course seed. Missed lamps offer a second chance further on.
 * Derive everything from this run's existing lamp states. */
export function perches(course: Course) {
  const random = seeded(course.seed ^ 0x57ac);
  return course.stretches.map((_, i) => {
    const available = course.lamps.filter(l => l.stretch === i && l.after >= 0);
    return available.slice(Math.floor(random() * Math.ceil(available.length / 2)));
  });
}

export function needsGuide(course: Course, s: RunState) {
  const i = s.nextHurdle;
  return s.mode === 'onTheRun' && i >= 2 && course.hurdles[i]?.stretch === s.stretch
    && course.hurdles[i - 2].stretch === s.stretch && s.hurdles[i - 1] === 2 && s.hurdles[i - 2] === 2;
}

/** Only dilate the display clock in the approach window. A clean pass restores
 * normal speed. A deliberate choice of the slower pace always takes priority. */
export function trailTempo(course: Course, s: RunState, practice: boolean) {
  if (s.mode !== 'onTheRun') return 1;
  if (practice) return .68;
  if (needsGuide(course, s) && course.hurdles[s.nextHurdle].x - s.x < 200) return .78;
  return 1;
}
