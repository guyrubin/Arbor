// Each spring sets the height of the next parabolic flight. Distances are in board units.
export const HOOPS = [[1], [2, 0], [1, 0, 2], [2, 1, 0]] as const;
export const HEIGHT = [22, 42, 62];
export const FLOOR = 76;
export const padX = (i: number, count: number) => 12 + i * 75 / count;
export const flightY = (setting: number, u: number) => FLOOR - HEIGHT[setting] * 4 * u * (1 - u);
export function hoopPattern(level: number, replay: number) {
  // The first course teaches one bounce. Encore runs use longer paths.
  const course = replay ? [[1, 2], [0, 2, 1], [2, 2, 0], [1, 0, 1]][level] : HOOPS[level];
  return course.map((h, i) => (h + replay * (1 + i % 2)) % HEIGHT.length);
}
export function firstMiss(aim: readonly number[], rings: readonly number[]) {
  return rings.findIndex((h, i) => flightY(aim[i], 0.5) !== FLOOR - HEIGHT[h]);
}

/** Longer airtime for a higher hop. Preview, flight and ring checks use the same curve.
 * End the flight at the first missed ring so the child sees which pad to change. */
export function flight(aim: readonly number[], rings: readonly number[]) {
  const miss = firstMiss(aim, rings);
  const frames: { x: number; y: number; ms: number }[] = [];
  let ms = 0;
  for (let i = 0; i < aim.length; i++) {
    const duration = 100 * Math.sqrt(HEIGHT[aim[i]]);
    const steps = i === miss ? 15 : 30;
    for (let j = i ? 1 : 0; j <= steps; j++) {
      const u = j / 30;
      frames.push({ x: padX(i + u, aim.length), y: flightY(aim[i], u), ms: ms + u * duration });
    }
    if (i === miss) break;
    ms += duration;
  }
  return { frames, miss, duration: frames[frames.length - 1].ms };
}

/** Match a lifted pad to the closest apex in the field's own coordinates. */
export function nearestHeight(yPercent: number) {
  const lift = FLOOR - yPercent;
  return HEIGHT.reduce((best, height, i) =>
    Math.abs(height - lift) < Math.abs(HEIGHT[best] - lift) ? i : best, 0);
}
