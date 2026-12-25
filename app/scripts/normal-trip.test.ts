import { expect, it } from "vitest";
import { normalTrip } from "./normal-trip.mjs";

it("counts three visits to each authenticated route within one minute, ignoring prior responses", async () => {
  const api = [{ status: 429 }];
  const seen: string[] = [];
  const visit = async (route: string) => { seen.push(route); api.push({ status: 200 }); };
  const receipt = await normalTrip({ visit, api });
  expect(seen).toEqual(Array(3).fill(["sharing", "care-team", "overview"]).flat());
  expect(receipt).toMatchObject({ loads: { sharing: 3, "care-team": 3, overview: 3 }, http429: 0, apiResponses: 9 });
});
it("rejects missing, failed, rate-limited or out-of-window evidence", async () => {
  for (const status of [429, 500, 200, 0]) {
    const api: { status: number }[] = [];
    const visit = async () => { if (status) api.push({ status }); };
    await expect(normalTrip({ visit, api, now: () => api.length * 7000 })).rejects.toThrow(
      status === 429 ? /429/ : status === 500 ? /Incomplete/ : status === 200 ? /minute/ : /No API/);
  }
});
