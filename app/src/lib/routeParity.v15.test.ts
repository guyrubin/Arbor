import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  FALLBACK_ROUTE, HASH_ALIASES, MOVED_PATHS, RETIRED_ROUTES, ROUTE_IDS, SUB_ROUTES,
  resolveHash, resolveRouteId, routeHash, splitHash, type ActiveTab,
} from "./routes";
import {
  COMPANION_DOORS, COMPANION_PLACES, backTargetFor, homeForTab, isCompanionHome, placeForTab,
} from "./companionPlaces";
import { contractFor } from "./surfaceContract";
import { DOMAIN_IDS } from "./domains/registry";
import { ROUTINES } from "./routines";

/**
 * Arbor 3.0 V15 · E01 — route parity (IA-01..03, CC-01 source evidence).
 *
 * One executable inventory of EVERY address the hash router accepts: the route
 * ids, the hash aliases, the retired ids, the moved paths and the sub-routes,
 * plus the query modes the V15 slices write. For each it proves the address
 * lands on exactly one canonical route, that route has a home (one of the five
 * places or one of the two doors in companionPlaces), and its Back / return
 * target is defined. No key is left to an unknown binding; no alias chain loops;
 * no retired id resolves to nothing.
 *
 * This test READS the shell; it changes no navigation. The existing per-map
 * guards (routes.test.ts, routes.query.test.ts, companionPlaces.test.ts,
 * routeReachability.test.ts, surfaceContract.test.ts) stay where they are; this
 * file is the one union over all of them that the V15 slices bind against.
 */

const SRC = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

const ROUTE_SET: ReadonlySet<string> = new Set(ROUTE_IDS);
const PLACE_TABS = COMPANION_PLACES.map((p) => p.tab as ActiveTab);
const DOOR_TABS = COMPANION_DOORS.map((d) => d.tab as ActiveTab);

type Kind = "route" | "alias" | "retired" | "moved" | "sub";
const INVENTORY: ReadonlyArray<{ key: string; kind: Kind }> = [
  ...ROUTE_IDS.map((key) => ({ key, kind: "route" as const })),
  ...Object.keys(HASH_ALIASES).map((key) => ({ key, kind: "alias" as const })),
  ...Object.keys(RETIRED_ROUTES).map((key) => ({ key, kind: "retired" as const })),
  ...Object.keys(MOVED_PATHS).map((key) => ({ key, kind: "moved" as const })),
  ...Object.keys(SUB_ROUTES).map((key) => ({ key, kind: "sub" as const })),
];

/** One hop of the router's key → key relation, as resolveRouteId walks it. */
function nextHop(key: string): string | null {
  const k = key.toLowerCase();
  if (RETIRED_ROUTES[k]) return RETIRED_ROUTES[k];
  if (ROUTE_SET.has(key)) return key;
  if (HASH_ALIASES[k]) return HASH_ALIASES[k];
  return null;
}

/** Back, followed until it stops: every route must reach a home in at most one step. */
function backChain(tab: ActiveTab): ActiveTab[] {
  const seen: ActiveTab[] = [tab];
  let cur = backTargetFor(tab);
  while (cur) {
    const t = cur.tab as ActiveTab;
    if (seen.includes(t)) throw new Error(`Back loops: ${[...seen, t].join(" → ")}`);
    seen.push(t);
    cur = backTargetFor(t);
  }
  return seen;
}

describe("E01 · the shell under the routes (kept as is)", () => {
  it("five places in order: Now overview · Family family-plan · My child development · Together practice · For you masterclasses", () => {
    expect(COMPANION_PLACES.map((p) => [p.id, p.tab])).toEqual([
      ["now", "overview"], ["family", "family-plan"], ["child", "development"], ["together", "practice"], ["learn", "masterclasses"],
    ]);
  });

  it("two doors: Talk coach and Care consult; Talk returns to Now, Care to My child", () => {
    expect(COMPANION_DOORS.map((d) => [d.id, d.tab])).toEqual([["talk", "coach"], ["care", "consult"]]);
    expect(placeForTab("coach").id).toBe("now");
    expect(placeForTab("consult").id).toBe("child");
  });

  it("every place and door tab is a live route id (not retired) and is its own home with no Back", () => {
    for (const tab of [...PLACE_TABS, ...DOOR_TABS]) {
      expect(ROUTE_SET.has(tab), tab).toBe(true);
      expect(RETIRED_ROUTES[tab], `${tab} is retired`).toBeUndefined();
      expect(resolveRouteId(`#/${tab}`), tab).toBe(tab);
      expect(backTargetFor(tab), tab).toBeNull();
    }
    for (const tab of PLACE_TABS) expect(isCompanionHome(tab), tab).toBe(true);
  });
});

describe("E01 · inventory: every key resolves to exactly one canonical route", () => {
  it("the inventory is the union of the five maps, and the counts are pinned", () => {
    // Re-pin deliberately when a route, alias, retirement, moved path or sub-route is added.
    expect({
      routes: ROUTE_IDS.length,
      aliases: Object.keys(HASH_ALIASES).length,
      retired: Object.keys(RETIRED_ROUTES).length,
      moved: Object.keys(MOVED_PATHS).length,
      sub: Object.keys(SUB_ROUTES).length,
    }).toEqual({ routes: 45, aliases: 31, retired: 7, moved: 1, sub: 1 });
  });

  it("a key is bound by one map only (no alias also retired, moved or a sub-route; no alias a route id)", () => {
    const aliasKeys = Object.keys(HASH_ALIASES);
    const retiredKeys = Object.keys(RETIRED_ROUTES);
    const pathKeys = [...Object.keys(MOVED_PATHS), ...Object.keys(SUB_ROUTES)];
    for (const k of aliasKeys) {
      expect(ROUTE_SET.has(k), `alias ${k} shadows a route id`).toBe(false);
      expect(retiredKeys, `alias ${k} is also retired`).not.toContain(k);
      expect(pathKeys, `alias ${k} is also a path`).not.toContain(k);
    }
    for (const k of pathKeys) {
      expect(ROUTE_SET.has(k), `path ${k} shadows a route id`).toBe(false);
      expect(retiredKeys).not.toContain(k);
    }
    // Retired keys are route ids by design (the id keeps its ROUTE_IDS seat; only the hash moves).
    for (const k of retiredKeys) expect(ROUTE_SET.has(k), `retired ${k} lost its seat`).toBe(true);
    expect(new Set(pathKeys).size).toBe(pathKeys.length);
  });

  for (const { key, kind } of INVENTORY) {
    it(`${kind} #/${key} → one live canonical route with a home and a defined return`, () => {
      const canonical = resolveRouteId(`#/${key}`);
      expect(canonical, `#/${key} resolves to nothing`).not.toBeNull();
      const tab = canonical as ActiveTab;
      // Canonical: a route id, not retired, and a fixed point of the resolver.
      expect(ROUTE_SET.has(tab), `#/${key} → ${tab} is not a route id`).toBe(true);
      expect(RETIRED_ROUTES[tab], `#/${key} → ${tab} is itself retired`).toBeUndefined();
      expect(resolveRouteId(`#/${tab}`)).toBe(tab);
      // Never the unknown fallback, whatever was stored.
      expect(resolveHash(`#/${key}`, "reports")).toEqual({ tab, unknown: false });
      // Case-insensitive keys (aliases, retired, paths) land on the same route typed in caps.
      if (kind !== "route") expect(resolveRouteId(`#/${key.toUpperCase()}`), `#/${key.toUpperCase()}`).toBe(tab);
      // A home: one of the five places or one of the two doors.
      const home = homeForTab(tab);
      if (home.kind === "place") expect(PLACE_TABS).toContain(home.place.tab);
      else expect(DOOR_TABS).toContain(home.door.tab);
      expect(COMPANION_PLACES).toContain(placeForTab(tab));
      // The address keeps the home of the route it lands on (a retired seat included).
      if (ROUTE_SET.has(key)) expect(homeForTab(key as ActiveTab)).toBe(home);
      // Back / return: null only on a home's own route; otherwise a home that itself has no Back.
      const chain = backChain(tab);
      expect(chain.length, `Back from ${tab}: ${chain.join(" → ")}`).toBeLessThanOrEqual(2);
      expect([...PLACE_TABS, ...DOOR_TABS]).toContain(chain[chain.length - 1]);
      // A surface contract owns it (SC-1).
      expect(contractFor(tab), `${tab} has no surface contract`).toBeDefined();
    });
  }

  it("no alias chain loops: every key reaches a fixed point within two hops", () => {
    for (const { key } of INVENTORY.filter((e) => e.kind !== "moved" && e.kind !== "sub")) {
      const seen = [key];
      let cur: string | null = key;
      for (let hop = 0; hop < 3; hop += 1) {
        const nxt: string | null = nextHop(cur!);
        expect(nxt, `#/${seen.join(" → ")} dead-ends`).not.toBeNull();
        if (nxt === cur) break;
        expect(seen, `loop: ${[...seen, nxt].join(" → ")}`).not.toContain(nxt);
        seen.push(nxt!);
        cur = nxt;
      }
      expect(nextHop(cur!), `#/${seen.join(" → ")} has no fixed point`).toBe(cur);
      expect(seen.length, `#/${seen.join(" → ")}`).toBeLessThanOrEqual(3);
      expect(resolveRouteId(`#/${key}`)).toBe(cur);
    }
  });

  it("no retired id resolves to nothing, to itself or to another retired id; its stored tab restores there too", () => {
    for (const [key, target] of Object.entries(RETIRED_ROUTES)) {
      expect(target).not.toBe(key);
      expect(ROUTE_SET.has(target)).toBe(true);
      expect(RETIRED_ROUTES[target], `${key} → ${target} is retired`).toBeUndefined();
      expect(resolveHash("", key)).toEqual({ tab: target, unknown: false });
    }
  });

  it("moved paths and sub-routes cut to their route and carry their mode", () => {
    for (const [key, { route, query }] of [...Object.entries(MOVED_PATHS), ...Object.entries(SUB_ROUTES)]) {
      const cut = splitHash(`#/${key}`);
      expect(cut.key, key).toBe(route);
      for (const [k, v] of Object.entries(query)) expect(cut.query.get(k), `${key} ${k}`).toBe(v);
    }
  });

  it("negative control: an unbound key is unknown and lands on the fallback, flagged", () => {
    expect(resolveRouteId("#/v15-not-a-route")).toBeNull();
    expect(resolveHash("#/v15-not-a-route", "reports")).toEqual({ tab: FALLBACK_ROUTE, unknown: true });
  });

  it("admin: #/attribution is a live route homed behind Care, deep-link only", () => {
    expect(resolveRouteId("#/attribution")).toBe("attribution");
    const home = homeForTab("attribution");
    expect(home.kind === "door" && home.door.id).toBe("care");
    expect(backTargetFor("attribution")?.tab).toBe("consult");
  });
});

/** The query modes the V15 slices write, each with the route that must own it. */
const AREA_MODES = DOMAIN_IDS.map((area) => ({ hash: `#${routeHash("development", { view: "area", area })}`, route: "development" as ActiveTab, params: { view: "area", area } }));
const LEAF_MODES = DOMAIN_IDS.map((area) => ({ hash: `#${routeHash("development", { area, leaf: `${area}-leaf`, from: "area" })}`, route: "development" as ActiveTab, params: { area, leaf: `${area}-leaf`, from: "area" } }));
const ROUTINE_MODES = ROUTINES.flatMap((r) => [
  { hash: `#${routeHash("practice", { routine: r.id })}`, route: "practice" as ActiveTab, params: { routine: r.id } },
  { hash: `#${routeHash("practice", { f: "routines", routine: r.id })}`, route: "practice" as ActiveTab, params: { f: "routines", routine: r.id } },
]);
const PROGRAM_MODES = [{ hash: "#/development?view=program", route: "development" as ActiveTab, params: { view: "program" } }];
const QUERY_MODES = [...AREA_MODES, ...LEAF_MODES, ...ROUTINE_MODES, ...PROGRAM_MODES];

describe("E01 · the V15 query modes resolve to their owner", () => {
  it("covers the eight areas, every routine and the program page", () => {
    expect(DOMAIN_IDS).toHaveLength(8);
    expect(ROUTINES.length).toBeGreaterThan(0);
    expect(QUERY_MODES).toHaveLength(8 + 8 + ROUTINES.length * 2 + 1);
  });

  for (const { hash, route, params } of QUERY_MODES) {
    it(`${hash} → #/${route} with its parameters, in its place`, () => {
      expect(resolveHash(hash, "reports")).toEqual({ tab: route, unknown: false });
      const cut = splitHash(hash);
      expect(cut.key).toBe(route);
      for (const [k, v] of Object.entries(params)) expect(cut.query.get(k), k).toBe(v);
      const place = placeForTab(route);
      expect(place.tab).toBe(route); // development is My child, practice is Together: the mode opens in the place itself
      expect(backTargetFor(route)).toBeNull();
    });
  }

  it("the kept-reader move does not capture the area or program modes", () => {
    expect(splitHash("#/development?view=area&area=language").key).toBe("development");
    expect(splitHash("#/development?view=program").key).toBe("development");
    expect(splitHash("#/development?view=kept").key).toBe("timeline");
  });

  it("source: the owners read these parameters (Shell dispatches area/program; My child reads leaf/from; Together reads routine)", () => {
    const shell = read("components/layout/Shell.tsx");
    expect(shell).toMatch(/activeTab === "development" \? \(query\.get\("view"\) === "program" \? <ProgramPage\/> : query\.get\("view"\) === "area" \? <AreaPage/);
    const portrait = read("components/companion/ChildPortrait.tsx");
    expect(portrait).toContain('query.get("leaf")');
    expect(portrait).toContain('query.get("from") === "area"');
    // V15 B1: the record's Back keeps the area page's selection through `ret`; with none it is the plain area route.
    expect(portrait).toContain('areaReturnHash(query.get("ret"), shownDomain)');
    expect(read("components/records/recordsModel.ts")).toContain('if (!ret) return routeHash("development", { view: "area", area: fallback });');
    expect(read("components/areas/AreaRecord.tsx")).toContain('routeHash("development", { area: leaf.domain, leaf: leaf.id, from: "area", ret: ret || undefined })');
    expect(read("components/companion/TogetherRoutines.tsx")).toContain('useHashQuery().get("routine")');
  });
});
