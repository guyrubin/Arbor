import { beforeAll, describe, expect, it } from "vitest";
import { areaGuess, areaOfferKey, momentOfferFor, readDismissedOffers, shelfForArea, writeDismissedOffers } from "./momentOffer";
import type { BehaviorLog } from "../../types";

/* H17 — a moment in the parent's own words, not yet filed, offered to the
   area it sounds like (Keep here · Another area · Not this). Synthetic. */

beforeAll(() => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
  };
});

const NOW = new Date(2026, 11, 2, 10, 0);
const log = (id: string, trigger: string, extra: Partial<BehaviorLog> = {}): BehaviorLog => ({
  id, timestamp: new Date(NOW.getTime() - 86_400_000).toISOString(), behaviorType: "Moment", durationMinutes: 0, trigger, ...extra,
});

describe("H17 · Arbor heard, from your words", () => {
  it("guesses the area in English and Hebrew, null without a cue", () => {
    expect(areaGuess("He told Savta the train went into the tunnel and came out again.")).toBe("talking");
    expect(areaGuess("He climbed the slide ladder all by himself today.")).toBe("moving");
    expect(areaGuess("Asleep ten minutes after the light went off.")).toBe("body");
    expect(areaGuess("היא טיפסה על המגלשה לבד")).toBe("moving");
    expect(areaGuess("סבתא רות מגיעה אלינו בשבוע הבא")).toBe("family");
    expect(areaGuess("A lovely sunny afternoon.")).toBeNull();
  });
  it("Body files on Sleep for sleep words, else on Body, food & growth", () => {
    expect(shelfForArea("body", "asleep by eight")).toBe("sleep");
    expect(shelfForArea("body", "ate all the peas")).toBe("food");
    expect(shelfForArea("talking", "")).toBe("words");
  });
  it("offers only an unfiled parent-written moment of the last two weeks, newest first", () => {
    const logs = [
      log("a", "He said tunnel for the first time"),
      log("b", "She said bye-bye", { shelf: "words" }),
      log("c", "Said a new word", { contentSource: "ai_draft" }),
      log("d", "Said cat", { timestamp: new Date(NOW.getTime() - 20 * 86_400_000).toISOString() }),
      log("e", "Said a long sentence", { behaviorType: "Transition Refusal" }),
    ];
    expect(momentOfferFor("talking", logs, new Set(), NOW)?.log.id).toBe("a");
    expect(momentOfferFor("talking", logs, new Set(["a"]), NOW)).toBeNull();
    expect(momentOfferFor("moving", logs, new Set(), NOW)).toBeNull();
  });
  it("Not this is remembered on this device, per child, under a child-scoped key", () => {
    expect(areaOfferKey("child-a")).toBe("arbor.areaOffer.child-a");
    writeDismissedOffers("child-a", new Set(["x", "y"]));
    expect([...readDismissedOffers("child-a")]).toEqual(["x", "y"]);
    expect(readDismissedOffers("child-b").size).toBe(0);
    writeDismissedOffers("child-a", new Set());
    expect(localStorage.getItem(areaOfferKey("child-a"))).toBeNull();
  });
});
