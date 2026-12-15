import { afterEach, describe, expect, it, vi } from "vitest";
import { api, setAuthTokenProvider } from "../api";

describe("H05/H26 · the family-plan client at token refresh", () => {
  afterEach(() => { setAuthTokenProvider(async () => null); vi.unstubAllGlobals(); });
  const payload = { text: "Synthetic class trip", language: "en" as const, today: "2030-05-06" };
  it.each(["discard", "owner changed"])("does not dispatch a draft after %s", async reason => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const life = new AbortController();
    let current = true;
    setAuthTokenProvider(async () => {
      if (reason === "discard") life.abort();
      else current = false;
      return "fixture";
    });
    await expect(api.extractFamilyPlan(payload, life.signal, () => {
      if (!current) throw new Error("scope");
    })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
});
