import { describe, expect, it, vi } from "vitest";
import { LEARN_CARDS, liveLearnCards } from "../../../learn/learnCards";
import { isLearnPilotCard, LEARN_PILOT } from "../../../learn/learnPilotRelease";
import { ATLAS_COPY } from "./atlasCopy";
import { buildAtlasIndex, connectionsFor, domainNeighbours, ruleMatches } from "./atlasIndex";
import { atlasHref, atlasStateOf, depthOf, upOf } from "./atlasRoute";
import { searchAtlas } from "./atlasSearch";
import { AUTHORED_DOMAINS, FIGURE_LINKS } from "./atlasTaxonomy";

// Load the catalogue while batch 4 is still eligible, then check expiry at call time.
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 1) }); });
vi.useRealTimers();

/* V15 Lane A — the Knowledge map's live index: eligible reads only, nothing
   invented, every eligible read reachable, the mapping stable. */

const NOW = new Date("2026-12-01T12:00:00Z");
const live = liveLearnCards(NOW);
const index = buildAtlasIndex(live);
const allFamilies = index.layers.flatMap((l) => l.domains.flatMap((d) => d.families));

describe("atlas index — eligible only", () => {
  it("every read in the map is a live, eligible read", () => {
    const liveIds = new Set(live.map((c) => c.id));
    for (const f of allFamilies) for (const c of f.cards) expect(liveIds.has(c.id), c.id).toBe(true);
  });

  it("no orphan: every eligible read has at least one home (KN-01)", () => {
    const orphans = live.filter((c) => index.homes(c.id).length === 0).map((c) => c.id);
    expect(orphans).toEqual([]);
  });

  it("a read withdrawn or past its pilot window is not in the map, its connections or its search", () => {
    const pilotIds = LEARN_CARDS.filter((c) => isLearnPilotCard(c.id)).map((c) => c.id);
    expect(pilotIds.length).toBeGreaterThan(0);
    // After the pilot window closes, the same gate (liveLearnCards) drops every pilot read.
    const after = new Date(Date.parse(LEARN_PILOT.expiresAt) + 86_400_000);
    const closed = buildAtlasIndex(liveLearnCards(after));
    for (const id of pilotIds) {
      expect(closed.card(id), id).toBeUndefined();
      expect(closed.homes(id)).toEqual([]);
    }
    // A single withdrawn read (simulated by the gate leaving it out) leaves no trace.
    const gone = "frustration-tolerance";
    const without = buildAtlasIndex(live.filter((c) => c.id !== gone));
    expect(without.homes(gone)).toEqual([]);
    for (const c of without.cards) expect(connectionsFor(without, c.id, {}).map((x) => x.card.id)).not.toContain(gone);
    expect(searchAtlas(without, "frustration tolerance").reads.map((r) => r.card.id)).not.toContain(gone);
  });

  it("an empty family is never shown; an area with no read is kept only as an unavailable My child area", () => {
    for (const f of allFamilies) expect(f.cards.length, f.id).toBeGreaterThan(0);
    for (const d of index.layers.flatMap((l) => l.domains)) {
      if (!d.available) { expect(d.area, d.id).toBeTruthy(); expect(d.families).toEqual([]); }
    }
    // V15 Hands shelf: Hands now holds the published hand-skill reads that also serve it.
    const hands = index.domain("area-hands");
    expect(hands?.available).toBe(true);
    expect(hands?.families.map((f) => f.id)).toEqual(["area-hands.also"]);
    expect(hands?.families[0].cards.map((c) => c.id)).toEqual(expect.arrayContaining(["fine-motor-writing", "handedness", "crossing-midline"]));
    const none = buildAtlasIndex([]);
    expect(none.layers.find((l) => l.id === "self")!.domains).toEqual([]);
    expect(none.layers.find((l) => l.id === "child")!.domains.every((d) => !d.available)).toBe(true);
  });
});

describe("atlas index — mapping stable", () => {
  it("the same input builds the same map", () => {
    const shape = (ix: typeof index) => ix.layers.map((l) => [l.id, l.domains.map((d) => [d.id, d.families.map((f) => [f.id, f.cards.map((c) => c.id)])])]);
    expect(shape(buildAtlasIndex(live))).toEqual(shape(index));
  });

  it("three layers in order; the person's five links open the five Human psychology domains", () => {
    expect(index.layers.map((l) => l.id)).toEqual(["self", "family", "child"]);
    expect(index.layers[0].domains.map((d) => d.id)).toEqual([...FIGURE_LINKS]);
    expect(index.layers[2].domains.map((d) => d.area)).toEqual(["talking", "moving", "hands", "thinking", "playing", "feelings", "body", "family"]);
  });

  it("pins the placement of known reads", () => {
    const fam = (cardId: string, domainId: string) => index.homes(cardId).find((h) => h.domainId === domainId)?.familyId;
    expect(fam("early-waking", "state")).toBe("state.sleep");
    expect(fam("tantrums-development", "emotion")).toBe("emotion.regulation");
    expect(fam("separation-anxiety", "emotion")).toBe("emotion.fears");
    expect(fam("calm-contagious", "emotion")).toBe("emotion.calm");
    expect(fam("executive-function", "cognition")).toBe("cognition.thinking");
    expect(fam("risky-play", "identity")).toBe("identity.autonomy");
    expect(fam("serve-and-return", "responsive")).toBe("responsive.serve");
    expect(fam("bedtime-routine", "daily")).toBe("daily.nights");
    expect(fam("tantrums-development", "area-feelings")).toBe("area-feelings.feelings");
  });

  it("a read sits once per domain", () => {
    for (const d of index.layers.flatMap((l) => l.domains)) {
      const ids = d.families.flatMap((f) => f.cards.map((c) => c.id));
      expect(new Set(ids).size, d.id).toBe(ids.length);
    }
  });

  it("named placements only name real catalogue reads", () => {
    const known = new Set(LEARN_CARDS.map((c) => c.id));
    for (const d of AUTHORED_DOMAINS) for (const f of d.families) for (const id of f.rule.ids ?? []) expect(known.has(id), `${f.id}: ${id}`).toBe(true);
  });

  it("an empty rule matches nothing", () => {
    expect(live.some((c) => ruleMatches({}, c))).toBe(false);
  });
});

describe("atlas connections — editorial, labelled, eligible", () => {
  it("never links a read to itself, only to mapped reads, each with one label", () => {
    for (const c of live) {
      const homes = index.homes(c.id);
      const conns = connectionsFor(index, c.id, { familyId: homes[0].familyId, domainId: homes[0].domainId });
      expect(conns.length).toBeLessThanOrEqual(6);
      for (const x of conns) {
        expect(x.card.id).not.toBe(c.id);
        expect(index.card(x.card.id)).toBeDefined();
        expect(["family", "concern", "area"]).toContain(x.kind);
        if (x.kind === "concern") expect(x.topic).toBeTruthy();
        if (x.kind === "area") expect(x.area).toBeTruthy();
      }
    }
  });

  it("a same-family link really shares the family", () => {
    const conns = connectionsFor(index, "tantrums-development", { familyId: "emotion.regulation", domainId: "emotion" });
    const fam = index.family("emotion.regulation")!.cards.map((c) => c.id);
    for (const x of conns.filter((y) => y.kind === "family")) expect(fam).toContain(x.card.id);
    expect(conns.some((x) => x.kind === "concern")).toBe(true);
  });

  it("domain neighbours count shared reads only", () => {
    for (const n of domainNeighbours(index, "emotion")) expect(n.shared).toBeGreaterThan(0);
  });
});

describe("atlas route — resolution, selection, up path", () => {
  const q = (s: string) => new URLSearchParams(s);
  it("walks R1 → R5 and back up, one level at a time", () => {
    const r5 = atlasStateOf(q("view=atlas&lens=child&d=emotion&f=emotion.regulation&c=tantrums-development&step=do"), index);
    expect(depthOf(r5)).toBe(5);
    const r4 = atlasStateOf(q(atlasHref(upOf(r5)).split("?")[1]), index);
    expect([depthOf(r4), r4.c, r4.lens]).toEqual([4, "tantrums-development", "child"]);
    const r3 = atlasStateOf(q(atlasHref(upOf(r4)).split("?")[1]), index);
    expect([depthOf(r3), r3.f]).toEqual([3, "emotion.regulation"]);
    const r2 = atlasStateOf(q(atlasHref(upOf(r3)).split("?")[1]), index);
    expect([depthOf(r2), r2.d]).toEqual([2, "emotion"]);
    const r1 = atlasStateOf(q(atlasHref(upOf(r2)).split("?")[1]), index);
    expect([depthOf(r1), r1.lens]).toEqual([1, "child"]);
  });

  it("an unknown or withdrawn read falls back to its family and says so", () => {
    const s = atlasStateOf(q("view=atlas&d=emotion&f=emotion.regulation&c=not-a-read"), index);
    expect([depthOf(s), s.c, s.dropped]).toEqual([3, null, true]);
  });

  it("a read without a family param finds its home in the domain; a foreign family is ignored", () => {
    const s = atlasStateOf(q("view=atlas&d=emotion&c=tantrums-development"), index);
    expect(s.f).toBe("emotion.regulation");
    const t = atlasStateOf(q("view=atlas&d=emotion&f=state.sleep"), index);
    expect(t.f).toBeNull();
  });
});

describe("atlas search — the app's question-first scoring, live reads only", () => {
  it("a parent's question lands on the read in the map", () => {
    const r = searchAtlas(index, "why does my toddler wake so early");
    expect(r.reads[0]?.card.id).toBe("early-waking");
    expect(r.reads.every((x) => index.card(x.card.id))).toBe(true);
  });
  it("a family name matches in either language", () => {
    expect(searchAtlas(index, "Sleep & rest").families.map((f) => f.id)).toContain("state.sleep");
    expect(searchAtlas(index, "שינה ומנוחה").families.map((f) => f.id)).toContain("state.sleep");
  });
});

describe("atlas words — EN and HE together", () => {
  const shape = (o: unknown): unknown => (typeof o === "function" ? "fn" : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)])) : typeof o);
  it("copy shapes are equal", () => { expect(shape(ATLAS_COPY.he)).toEqual(shape(ATLAS_COPY.en)); });
  it("every label and blurb has Hebrew", () => {
    const heb = /[֐-׿]/;
    for (const l of index.layers) {
      expect(heb.test(l.label.he)).toBe(true);
      for (const d of l.domains) {
        expect(heb.test(d.label.he) && heb.test(d.blurb.he) && heb.test(d.question.he), d.id).toBe(true);
        for (const f of d.families) expect(heb.test(f.label.he) && heb.test(f.blurb.he), f.id).toBe(true);
      }
    }
  });
  it("no score, percent or verdict words", () => {
    const all = JSON.stringify([ATLAS_COPY, AUTHORED_DOMAINS]);
    expect(all).not.toMatch(/%|\bscore\b|\bbehind\b|\bdelay(ed)?\b|\bdiagnos/i);
  });
});
