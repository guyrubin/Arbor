import { describe, expect, it } from 'vitest';
import { buildCourse, MAX_CLICKS, placeReached, rollOut, straightReach } from './windupRaceRules';

describe('Rover’s first straight', () => {
  it('predicts the same place and reach as the running simulation, with and without a ball', () => {
    for (const seed of [1, 3, 11, 20]) {
      const c = buildCourse('theStraight',seed);
      for(let clicks = 1; clicks <= MAX_CLICKS; clicks++) {
        const {run} = rollOut(c,c.start,clicks);
        const prediction = straightReach(c,c.start,clicks)!;
        expect(prediction.place).toBe(run.goal ? 'flower' : placeReached(c,run.x));
        expect(prediction.distance).toBeCloseTo(Math.min(1,(run.reach-c.start)/(c.goal-c.start)));
        const original = JSON.stringify(run.balls);
        straightReach(c,run.x,1,run.balls);
        expect(JSON.stringify(run.balls)).toBe(original);
      }
    }
  });
  it('leaves the steering and wind challenges open', () => {
    expect(straightReach(buildCourse('gustAlley',7),2,5)).toBeNull();
  });
});
