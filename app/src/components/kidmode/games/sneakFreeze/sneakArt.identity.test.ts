import { afterEach, describe, expect, it, vi } from "vitest";
import { devPlaceholderArt } from "./devPlaceholderArt";
import { loadProofArt, readSneakArt } from "./sneakArt";

const build = vi.hoisted(() => ({ firebaseEnabled: true }));
vi.mock("../../../../lib/firebase", () => build);
afterEach(() => { build.firebaseEnabled = true; vi.unstubAllGlobals(); });

describe("shared scene identity", () => {
  const synthetic = { plate: { landscape: "/synthetic-a.webp" } };
  it("never looks up the device-wide override from a previous profile in a connected build", () => {
    const getItem = vi.fn(() => JSON.stringify(synthetic));
    vi.stubGlobal("localStorage", { getItem });
    expect(readSneakArt().plate.landscape).not.toBe(synthetic.plate.landscape);
    expect(getItem).not.toHaveBeenCalled();
  });

  it("does not request the unowned proof scene when playing with family profiles", async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => synthetic }));
    vi.stubGlobal("fetch", fetch);
    const base = devPlaceholderArt();
    expect(await loadProofArt(base)).toBe(base);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("retains both scene sources in the local sandbox", async () => {
    build.firebaseEnabled = false;
    const getItem = vi.fn(() => JSON.stringify(synthetic));
    expect(readSneakArt({ getItem }).plate.landscape).toBe(synthetic.plate.landscape);
    const art = await loadProofArt(devPlaceholderArt(), async () => ({ ok: true, json: async () => synthetic }));
    expect(art.plate.landscape).toBe(synthetic.plate.landscape);
  });
});
