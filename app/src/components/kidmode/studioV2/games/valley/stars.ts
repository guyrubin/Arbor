// Each picture is authored as a single walk. The player can take any valid walk.
export interface Picture {
  points: [number, number][];
  walk: number[];
  // Facets follow the silhouette even on an alternate trail.
  facets: number[][];
  name: { en: string; he: string };
}
export const PICTURES: Picture[] = [
  { name: { en: "A kite!", he: "עפיפון!" },
    points: [[22,88],[48,68],[17,38],[48,10],[80,38]],
    walk: [0,1,2,3,4,1], facets: [[1,2,3],[1,3,4]] },
  { name: { en: "A sailboat!", he: "סירת מפרש!" },
    points: [[49,10],[49,59],[90,59],[73,85],[26,85],[10,59],[19,41]],
    walk: [1,0,6,1,2,3,4,5,1], facets: [[0,6,1],[1,2,3],[1,3,4],[1,4,5]] },
  { name: { en: "A little house!", he: "בית קטן!" },
    points: [[19,85],[19,40],[50,10],[81,40],[81,85]],
    walk: [0,1,2,3,1,4,3,0,4], facets: [[1,2,3],[0,1,3],[3,4,0]] },
  { name: { en: "A butterfly!", he: "פרפר!" },
    points: [[31,9],[50,45],[10,25],[13,59],[32,86],[68,86],[87,59],[90,25],[69,9]],
    walk: [0,1,2,3,4,1,5,6,7,1,8], facets: [[1,2,3],[1,3,4],[1,5,6],[1,6,7]] },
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

// An encore reveals four different pictures before the course mirrors.
// Every graph is one continuous trail, with no overlapping edges.
const ENCORE: Picture[] = [
  { name: { en: "A crown!", he: "כתר!" },
    points: [[16,77],[10,25],[32,46],[50,10],[68,46],[90,25],[84,77]],
    walk: [0,1,2,3,4,5,6,0], facets: [[0,1,2],[0,2,6],[2,3,4],[2,4,6],[4,5,6]] },
  { name: { en: "A fish!", he: "דג!" },
    points: [[10,22],[32,50],[10,78],[61,17],[90,50],[61,83]],
    walk: [1,0,2,1,3,4,5,1], facets: [[0,1,2],[1,3,4],[1,4,5]] },
  { name: { en: "A mountain camp!", he: "מחנה בהרים!" },
    points: [[10,81],[38,15],[54,54],[70,24],[91,81],[66,81],[38,81]],
    walk: [1,0,6,5,4,3,2,1,6,2,5], facets: [[0,1,6],[1,2,6],[6,2,5],[2,3,5],[3,4,5]] },
  { name: { en: "A flower!", he: "פרח!" },
    points: [[51,44],[27,11],[51,19],[75,11],[87,46],[68,66],[33,66],[13,46],[51,89]],
    walk: [2,1,0,2,3,0,4,5,0,6,7,0,8], facets: [[1,2,0],[2,3,0],[0,4,5],[0,6,7]] },
];

export function starPicture(level: number, replay: number): Picture {
  const original = (replay % 2 ? ENCORE : PICTURES)[level];
  if (replay % 4 < 2) return original;
  return { ...original, points: original.points.map(([x, y]) => [100 - x, y]) };
}

/** A wrong fork can leave playable edges, but no finishing route. A hint
 * unpicks only the dead branch and points out a valid next stitch. */
export function recoverTrail(picture: Picture, path: number[]) {
  for (let end = path.length; end > 0; end--) {
    const prefix = path.slice(0, end);
    const lines = unused(picture, prefix);
    if (nextStar(lines, prefix[end - 1]) !== undefined) return prefix;
  }
  return [picture.walk[0]];
}
