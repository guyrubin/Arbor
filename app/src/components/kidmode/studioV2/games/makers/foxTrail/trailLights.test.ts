import { describe, expect, it } from 'vitest';
import { buildCourse, cleanPilot, idlePilot, initialRun, run } from './foxTrailRules';
import { needsGuide, perches, trailTempo } from './trailLights';

describe('The travelling fireflies', () => {
  it('offers reachable lamps in every landscape and varies the hiding place', () => {
    const starts = new Set<number>();
    for (let seed = 1; seed <= 24; seed++) {
      const course = buildCourse(seed), spots = perches(course);
      expect(spots).toHaveLength(3);
      expect(perches(course)).toEqual(spots);
      for (const [i, row] of spots.entries()) {
        expect(row.length).toBeGreaterThan(0);
        expect(row.every(l => l.stretch === i && l.after >= 0)).toBe(true);
      }
      starts.add(spots[0][0].x);
    }
    expect(starts.size).toBeGreaterThan(2);
  });

  it('a lit perch stays found, and every run gets home', () => {
    const course = buildCourse(77);
    const clean = run(course, initialRun(course), cleanPilot(), 130);
    const quiet = run(course, initialRun(course), idlePilot, 170);
    for (const row of perches(course)) {
      expect(row.find(l => clean.lamps[l.id] !== 2)).toBe(row[0]);
      const retry = initialRun(course);
      retry.lamps[row[0].id] = 2;
      expect(row.find(l => retry.lamps[l.id] !== 2)).toBe(row[1]);
    }
    expect(quiet.mode).toBe('atHome');
  });

  it('offers timing help locally and never speeds up a slow run', () => {
    const course = buildCourse(1), s = initialRun(course);
    s.mode = 'onTheRun'; s.nextHurdle = 2; s.x = course.hurdles[2].x - 100;
    s.hurdles[0] = 2;
    expect(trailTempo(course, s, false)).toBe(1);
    s.hurdles[1] = 2;
    expect(needsGuide(course, s)).toBe(true);
    expect(trailTempo(course, s, false)).toBe(.78);
    expect(trailTempo(course, s, true)).toBe(.68);
    s.hurdles[2] = 1; s.nextHurdle++;
    expect(needsGuide(course, s)).toBe(false);
  });
});
