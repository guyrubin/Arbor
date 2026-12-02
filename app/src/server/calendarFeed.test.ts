import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CALENDAR_ICS_PATH,
  LocalCalendarFeedStore,
  choiceFromBody,
  createCalendarFeedPublicRouter,
  mintCalendarToken,
  mountCalendarFeedRoutes,
  tokenMatches,
  uidOfToken,
} from "./calendarFeed";
import type { FamilyPlanDate } from "../lib/familyPlan/model";

const date = (over: Partial<FamilyPlanDate>): FamilyPlanDate => ({
  id: "d1", kind: "event", title: "Kindergarten form due", date: "2026-12-10", origin: "message", version: 1,
  status: "open", history: [], createdBy: "u", createdAt: "", updatedAt: "", ...over,
} as FamilyPlanDate);

describe("H32 calendar subscription", () => {
  const store = new LocalCalendarFeedStore(async () => [
    { id: "c1", name: "Dylan", bedtimeFrom: "19:30", dates: [date({}), date({ id: "v1", title: "Speech therapist", origin: "visit", time: "10:00" })] },
  ]);
  let base = "";
  let server: ReturnType<express.Express["listen"]>;
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(createCalendarFeedPublicRouter(store, () => Date.UTC(2026, 11, 2, 12)));
    const r = express.Router();
    mountCalendarFeedRoutes(r, store, () => "parent-1", "https://example.test/");
    app.use("/api", r);
    server = app.listen(0);
    await new Promise((ok) => server.once("listening", ok));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server.close());

  it("tokens name the uid and match only their own hash", () => {
    const { token, tokenHash } = mintCalendarToken("parent-1");
    expect(uidOfToken(token)).toBe("parent-1");
    expect(tokenMatches(token, tokenHash)).toBe(true);
    expect(tokenMatches(token + "x", tokenHash)).toBe(false);
    expect(tokenMatches(token, "nope")).toBe(false);
    expect(uidOfToken("../../etc")).toBeNull();
  });

  it("defaults: family plan and Care on, routines off, no names", () => {
    expect(choiceFromBody({})).toEqual({ kinds: { familyPlan: true, care: true, routines: false }, showChildName: false, lang: "en" });
  });

  it("makes a link, serves the chosen kinds without the child's name, follows Settings, and stops", async () => {
    const made = await (await fetch(`${base}/api/calendar/feed`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kinds: { care: false } }) })).json();
    expect(made.url).toMatch(new RegExp(`^https://example\\.test${CALENDAR_ICS_PATH}/[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]{43}\\.ics$`));
    const path = new URL(made.url).pathname;
    let res = await fetch(`${base}${path}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/calendar/);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    let ics = await res.text();
    expect(ics).toContain("SUMMARY:Kindergarten form due");
    expect(ics).not.toContain("Speech therapist");
    expect(ics).not.toContain("Dylan");
    expect(ics).not.toContain("RRULE");

    await fetch(`${base}/api/calendar/feed`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ kinds: { care: true, routines: true }, showChildName: true }) });
    ics = await (await fetch(`${base}${path}`)).text();
    expect(ics).toContain("SUMMARY:Dylan: Speech therapist");
    expect(ics).toContain("DTSTART:20261210T100000");
    expect(ics).toContain("RRULE:FREQ=DAILY");

    expect(await (await fetch(`${base}/api/calendar/feed`)).json()).toEqual({ active: true });
    await fetch(`${base}/api/calendar/feed`, { method: "DELETE" });
    res = await fetch(`${base}${path}`);
    expect(res.status).toBe(404);
  });

  it("a guessed or malformed token is a plain 404", async () => {
    expect((await fetch(`${base}${CALENDAR_ICS_PATH}/abc.ics`)).status).toBe(404);
    const { token } = mintCalendarToken("parent-1");
    expect((await fetch(`${base}${CALENDAR_ICS_PATH}/${token}.ics`)).status).toBe(404);
  });
});

describe("H32 the token never reaches a request log", () => {
  it("the request logger writes the ICS path as a template", async () => {
    const { loggableUrl } = await import("./logger");
    const { token } = mintCalendarToken("u1");
    const logged = loggableUrl(`${CALENDAR_ICS_PATH}/${token}.ics`);
    expect(logged).toBe(`${CALENDAR_ICS_PATH}/:token`);
    expect(logged).not.toContain(token.split(".")[1]);
    expect(loggableUrl("/api/children/c1")).toBe("/api/children/c1");
  });
});
