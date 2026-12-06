/** KS-08 Cozy World: the decorating choices, the guide's lines (EN/HE), the kept creations the room
 *  shows and the device-local per-child room. Synthetic data only. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { isChildScopedKey } from "../../../../lib/childLocalState";
import {
  COZY_START, cozyKept, cozyLine, cozyRoomCopy, cozyRoomKey, cozyTimeLabel, decodeCozyRoom, encodeCozyRoom, readCozyRoom, toggleCozy, writeCozyRoom,
  type CozyChange,
} from "./cozyRoomModel";
import { studio3Copy } from "./studio3Copy";

const HEBREW = /[֐-׿]/;
const CHANGES: CozyChange[] = ["lamp", "lights", "evening"];
/** Kid register: no grade, score or verdict word, and no parent copy. */
const NO_VERDICT = /\b(score|points?|stars?|correct|wrong|good job|perfect|level|percent|%)\b/i;

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, String(v)); }, removeItem: (k: string) => { m.delete(k); }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; }, clear: () => m.clear() };
}
afterEach(() => { vi.unstubAllGlobals(); });

describe("KS-08 Cozy World: decorating", () => {
  it("opens as the board's room: lamp on, little lights off, daytime", () => {
    expect(COZY_START).toEqual({ lamp: true, lights: false, evening: false });
  });
  it("each choice flips alone and flips back", () => {
    for (const c of CHANGES) {
      const once = toggleCozy(COZY_START, c);
      expect(once[c]).toBe(!COZY_START[c]);
      for (const other of CHANGES.filter((o) => o !== c)) expect(once[other]).toBe(COZY_START[other]);
      expect(toggleCozy(once, c)).toEqual(COZY_START);
    }
  });
  it("the guide answers every change with its own line, EN and HE; the board's 'So cozy in here.' for the lights", () => {
    for (const lang of ["en", "he"] as const) {
      const copy = cozyRoomCopy(lang);
      const lines = new Set<string>();
      for (const c of CHANGES) for (const from of [COZY_START, toggleCozy(COZY_START, c)]) {
        const next = toggleCozy(from, c);
        const line = cozyLine(copy, c, next);
        expect(line).toBe(next[c] ? copy.said[c].on : copy.said[c].off);
        expect(line).not.toMatch(NO_VERDICT);
        if (lang === "he") expect(line).toMatch(HEBREW);
        lines.add(line);
      }
      expect(lines.size, lang).toBe(6);
    }
    expect(cozyLine(cozyRoomCopy("en"), "lights", toggleCozy(COZY_START, "lights"))).toBe("So cozy in here.");
    expect(cozyLine(cozyRoomCopy("he"), "lights", toggleCozy(COZY_START, "lights"))).toBe("איזה נעים כאן.");
  });
  it("the tray's words are the board's (KS-Prototype), and the time chip names where it goes", () => {
    const en = cozyRoomCopy("en"), he = cozyRoomCopy("he");
    expect([en.lamp, en.lights, en.day, en.evening]).toEqual(["Lamp", "Little lights", "Daytime", "Evening"]);
    expect([he.lamp, he.lights, he.day, he.evening]).toEqual(["מנורה", "אורות קטנים", "יום", "ערב"]);
    expect(cozyTimeLabel(en, COZY_START)).toBe("Evening");
    expect(cozyTimeLabel(en, toggleCozy(COZY_START, "evening"))).toBe("Daytime");
    expect(cozyTimeLabel(he, COZY_START)).toBe("ערב");
    expect(he.bowl).toBe("קערה מתוקנת בזהב");
    // Gender-free toward the child: never a singular "you" (the Studio's plural address instead).
    const he6 = [he.lamp, he.lights, he.day, he.evening, he.tray, he.rug, he.bowl, ...Object.values(he.said).flatMap((l) => [l.on, l.off])];
    for (const v of [he.rug, he.bowl, he.tray]) expect(v).toMatch(HEBREW);
    for (const v of he6) expect(v).not.toMatch(/(?:^|\s)(?:שלך|לך|אותך|בשבילך|אתה)(?=$|[\s,.!?])/);
  });
  it("the host line means the board's: the room is the child's (EN and HE agree; 'ours' is gone)", () => {
    // The board's HE is "בואו נעשה את החדר שלך"; kid Hebrew never uses a singular "you" (שלך genders
    // the child: missionCopyParity, studio3Rooms Stream F), so the board's words take the plural
    // address the Studio uses ("הבקבוק שלכם"): the child's room, not "ours".
    expect(studio3Copy("he").rooms.cozy.host).toBe("בואו נעשה את החדר שלכם.");
    expect(studio3Copy("he").rooms.cozy.host).not.toContain("לשלנו");
    expect(studio3Copy("en").rooms.cozy.host).toBe("Let’s make this your room.");
  });
});

describe("KS-08 Cozy World: kept creations in the room", () => {
  const textile = { kind: "textile", cloth: "indigo", motifs: [{ flower: "daisy", cell: 0, thread: 1 }] };
  const bowl = { kind: "bowl", glaze: "celadon", pattern: 0, seams: [0, 1, 2, 3] };
  it("a kept cloth is the rug, a kept bowl sits on the shelf", () => {
    expect(cozyKept([textile, bowl])).toEqual({ rug: textile, bowl });
  });
  it("nothing kept (or something else kept): the plain room", () => {
    expect(cozyKept([])).toEqual({ rug: null, bowl: null });
    expect(cozyKept([{ kind: "bottle" }, { kind: "corner" }, { kind: "melody" }])).toEqual({ rug: null, bowl: null });
  });
  it("a broken creation is never drawn", () => {
    const brokenRug = { ...textile, motifs: [] }, brokenBowl = { ...bowl, seams: [0] };
    const broken: { kind: string }[] = [brokenRug, brokenBowl];
    expect(cozyKept(broken)).toEqual({ rug: null, bowl: null });
  });
});

describe("KS-08 Cozy World: the room the child left (device-local, per child)", () => {
  it("round-trips, and an old or broken value gives the opening room", () => {
    const s = { lamp: false, lights: true, evening: true };
    expect(decodeCozyRoom(encodeCozyRoom(s))).toEqual(s);
    expect(decodeCozyRoom(null)).toEqual(COZY_START);
    expect(decodeCozyRoom("{")).toEqual(COZY_START);
    expect(decodeCozyRoom(JSON.stringify({ lamp: "yes", lights: true, evening: true }))).toEqual(COZY_START);
    expect(JSON.parse(encodeCozyRoom({ ...s, extra: 1 } as typeof s))).toEqual(s);
  });
  it("is kept per child on this device, and deleting the child sweeps it", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    writeCozyRoom("kid-a", { lamp: false, lights: true, evening: true });
    expect(readCozyRoom("kid-a")).toEqual({ lamp: false, lights: true, evening: true });
    expect(readCozyRoom("kid-b")).toEqual(COZY_START);
    expect(cozyRoomKey("kid-a")).toBe("arbor.kids.cozyRoom.kid-a");
    expect(isChildScopedKey(cozyRoomKey("kid-a"), "kid-a")).toBe(true);
    expect(isChildScopedKey(cozyRoomKey("kid-a"), "kid")).toBe(false);
  });
  it("no storage: the room lives for this visit, never an error", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    expect(readCozyRoom("kid")).toEqual(COZY_START);
    expect(() => writeCozyRoom("kid", COZY_START)).not.toThrow();
  });
});
