// Channels are bitmasks, clockwise from north. Paths share cells at forks.
// The first tile opens to the tap above, the last tile of each path to a flower below.
export const N = 1, E = 2, S = 4, W = 8;
export function turn(mask: number) { return ((mask << 1) & 15) | (mask >> 3); }
const BEDS = [
  { size: 3, paths: [[1, 4, 7]], twists: [4] },
  { size: 3, paths: [[0, 3, 4, 5, 8]], twists: [3, 4, 5] },
  { size: 3, paths: [[1, 4, 3, 6], [1, 4, 5, 8]], twists: [1, 4, 3, 5, 8] },
  { size: 4, paths: [[1, 5, 4, 8, 12], [1, 5, 6, 10, 11, 15]], twists: [5, 4, 8, 12, 6, 10, 11, 15] },
];

// Replay changes the route itself. Path indices always advance east, west
// or south, sharing the same irrigation fork at the start.
const ORCHARD = [
  { size: 3, paths: [[0, 3, 4, 7]], twists: [3, 4] },
  { size: 3, paths: [[2, 1, 4, 3, 6]], twists: [2, 1, 4, 3] },
  { size: 4, paths: [[2, 6, 5, 9, 8, 12], [2, 6, 10, 14]], twists: [6, 5, 9, 8, 10, 14] },
  { size: 4, paths: [[1, 5, 4, 8, 12], [1, 5, 9, 13], [1, 5, 6, 7, 11, 15]], twists: [1, 4, 8, 12, 9, 13, 6, 7, 11, 15] },
];

export function brook(level: number, replay: number) {
  const { size, paths, twists } = (replay % 4 >= 2 ? ORCHARD : BEDS)[level];
  const mirror = (i: number) => replay % 2 ? i + size - 1 - 2 * (i % size) : i;
  const source = mirror(paths[0][0]);
  const flowers = paths.map(p => mirror(p[p.length - 1]));
  const solution: number[] = Array(size * size).fill(0);
  solution[source] = N;
  for (const route of paths) {
    const path = route.map(mirror);
    path.slice(1).forEach((to, i) => {
      const from = path[i];
      solution[from] |= to === from + 1 ? E : to === from - 1 ? W : S;
      solution[to] |= to === from + 1 ? W : to === from - 1 ? E : N;
    });
    solution[path[path.length - 1]] |= S;
  }
  const start = solution.slice();
  twists.forEach((cell, j) => {
    const i = mirror(cell);
    start[i] = turn(start[i]);
    if ((j + replay) % 2) start[i] = turn(turn(start[i]));
  });
  return { source, flowers, size, solution, start, order: [...new Set(paths.flat().map(mirror))] };
}

export function flow(tiles: readonly number[], bed: ReturnType<typeof brook>) {
  const { size, source, flowers } = bed;
  const wet = new Set<number>();
  // Breadth-first arrival times let the rivulets spread out from the can.
  const distance = new Map<number, number>();
  if (tiles[source] & N) { wet.add(source); distance.set(source, 0); }
  for (const cell of wet) {
    const link = (a: number, b: number, other: number) => {
      if (!wet.has(other) && (tiles[cell] & a) && (tiles[other] & b)) {
        wet.add(other);
        distance.set(other, distance.get(cell)! + 1);
      }
    };
    if (cell % size) link(W, E, cell - 1);
    if (cell % size < size - 1) link(E, W, cell + 1);
    link(N, S, cell - size);
    link(S, N, cell + size);
  }
  const blooming = flowers.filter(cell => wet.has(cell) && (tiles[cell] & S));
  const hint = bed.order.find(cell => tiles[cell] !== bed.solution[cell]);
  return { wet, distance, blooming, hint, complete: blooming.length === flowers.length };
}
