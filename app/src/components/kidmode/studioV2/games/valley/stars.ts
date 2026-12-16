// Each picture is authored as a single walk. The player can take any valid walk.
export interface Picture {
  points: [number, number][];
  walk: number[];
  name: { en: string; he: string };
}
export const PICTURES: Picture[] = [
  { name: { en: "A kite!", he: "עפיפון!" },
    points: [[22,88],[48,68],[17,38],[48,10],[80,38]], walk: [0,1,2,3,4,1] },
  { name: { en: "A sailboat!", he: "סירת מפרש!" },
    points: [[49,10],[49,59],[90,59],[73,85],[26,85],[10,59],[19,41]], walk: [1,0,6,1,2,3,4,5,1] },
  { name: { en: "A little house!", he: "בית קטן!" },
    points: [[19,85],[19,40],[50,10],[81,40],[81,85]], walk: [0,1,2,3,1,4,3,0,4] },
  { name: { en: "A butterfly!", he: "פרפר!" },
    points: [[31,9],[50,45],[10,25],[13,59],[32,86],[68,86],[87,59],[90,25],[69,9]], walk: [0,1,2,3,4,1,5,6,7,1,8] },
];

export type Edge = [number, number];
export function edges(walk: readonly number[]): Edge[] {
  return walk.slice(1).map((b, i) => [walk[i], b]);
}
export function unused(picture: Picture, path: number[]) {
  const all = edges(picture.walk);
  for (const [a,b] of edges(path)) {
    const index = all.findIndex(line => line.includes(a) && line.includes(b));
    if (index >= 0) all.splice(index, 1);
  }
  return all;
}
export function neighbors(lines: Edge[], at: number) {
  return lines.filter(line => line.includes(at)).map(([a,b]) => a === at ? b : a);
}

// Small finite graphs. A hint always preserves a real finishing path, even after a detour.
export function nextStar(lines: Edge[], at: number): number | undefined {
  for (const edge of lines) {
    if (!edge.includes(at)) continue;
    const next = edge[0] === at ? edge[1] : edge[0];
    if (lines.length === 1 || nextStar(lines.filter(e => e !== edge), next) !== undefined) return next;
  }
  return undefined;
}
