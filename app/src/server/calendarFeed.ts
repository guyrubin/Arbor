/**
 * H32 — the family's read-only calendar subscription (Settings › On your
 * phone › Calendar; CAP-Device 3: "One read-only .ics subscription per
 * family").
 *
 *  GET    /api/calendar/feed   (signed in) → { active } (the link itself is never stored)
 *  POST   /api/calendar/feed   (signed in) → a new private link; replaces any earlier one
 *  PATCH  /api/calendar/feed   (signed in) → the kinds / names / language follow Settings
 *  DELETE /api/calendar/feed   (signed in) → the link stops working
 *  GET    /api/calendar/ics/<token>.ics (no sign-in; the token is the secret;
 *         mounted before the auth chain) → the calendar
 *
 * Storage: users/{uid}/calendarFeed/current = { tokenHash, kinds, showChildName,
 * lang, createdAt }. Only the SHA-256 of the secret is kept. The token carries
 * the uid (base64url) so a request reads one document, no index; the secret
 * half is compared in constant time. Account deletion's recursive delete of
 * users/{uid} removes it; a child's erase removes the child's dates, so the
 * subscription drops them at its next refresh (the calendar file cannot).
 *
 * What the calendar holds is lib/calendarFeed.buildFamilyCalendar: the kinds
 * the parent chose, no child's name unless chosen, never notes or messages.
 */
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import express from "express";
import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { ArborConfig } from "../config/env.js";
import { buildFamilyCalendar, type CalendarChild, type CalendarChoice } from "../lib/calendarFeed.js";
import { dayKey, type FamilyPlanDate } from "../lib/familyPlan/model.js";
import { listHouseholdPlan } from "./householdPlan.js";
import { logger } from "./logger.js";

export const CALENDAR_FEED_COLLECTION = "calendarFeed";
const DOC_ID = "current";

export interface CalendarFeedRecord extends CalendarChoice {
  tokenHash: string;
  lang: "en" | "he";
  createdAt: string;
}

export interface CalendarFeedStore {
  put(uid: string, record: CalendarFeedRecord): Promise<void>;
  get(uid: string): Promise<CalendarFeedRecord | null>;
  remove(uid: string): Promise<void>;
  /** The family's children with their plan dates (owned children only). */
  children(uid: string): Promise<CalendarChild[]>;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const b64u = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const unb64u = (s: string) => {
  try {
    return Buffer.from(s, "base64url").toString("utf8");
  } catch {
    return "";
  }
};

/** A new token: `<uid, base64url>.<32 random bytes, base64url>`. */
export function mintCalendarToken(uid: string): { token: string; tokenHash: string } {
  const secret = randomBytes(32).toString("base64url");
  const token = `${b64u(uid)}.${secret}`;
  return { token, tokenHash: sha256(token) };
}

/** The uid a token names, or null when it is not shaped like one. */
export function uidOfToken(token: string): string | null {
  const m = /^([A-Za-z0-9_-]{1,200})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const uid = unb64u(m[1]);
  return /^[A-Za-z0-9_-]{1,128}$/.test(uid) ? uid : null;
}

export function tokenMatches(token: string, tokenHash: unknown): boolean {
  if (typeof tokenHash !== "string" || !/^[0-9a-f]{64}$/.test(tokenHash)) return false;
  return timingSafeEqual(Buffer.from(sha256(token), "hex"), Buffer.from(tokenHash, "hex"));
}

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
/** The parent's choice from a request body, with the phone-settings defaults. */
export function choiceFromBody(body: unknown): CalendarChoice & { lang: "en" | "he" } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const k = (b.kinds && typeof b.kinds === "object" ? b.kinds : {}) as Record<string, unknown>;
  return {
    kinds: { familyPlan: bool(k.familyPlan, true), care: bool(k.care, true), routines: bool(k.routines, false) },
    showChildName: bool(b.showChildName, false),
    lang: b.lang === "he" ? "he" : "en",
  };
}

/* ── Stores ─────────────────────────────────────────────────────────────── */

export class LocalCalendarFeedStore implements CalendarFeedStore {
  private records = new Map<string, CalendarFeedRecord>();
  constructor(private readonly childSource: (uid: string) => Promise<CalendarChild[]> = async () => []) {}
  async put(uid: string, record: CalendarFeedRecord) { this.records.set(uid, record); }
  async get(uid: string) { return this.records.get(uid) ?? null; }
  async remove(uid: string) { this.records.delete(uid); }
  async children(uid: string) { return this.childSource(uid); }
}

export class FirestoreCalendarFeedStore implements CalendarFeedStore {
  private readonly db;
  constructor(config: ArborConfig) {
    if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: config.firebaseProjectId });
    this.db = getFirestore(config.firestoreDatabaseId);
  }
  private ref(uid: string) {
    return this.db.collection("users").doc(uid).collection(CALENDAR_FEED_COLLECTION).doc(DOC_ID);
  }
  async put(uid: string, record: CalendarFeedRecord) { await this.ref(uid).set(record); }
  async get(uid: string) {
    const snap = await this.ref(uid).get();
    return snap.exists ? (snap.data() as CalendarFeedRecord) : null;
  }
  async remove(uid: string) { await this.ref(uid).delete(); }
  async children(uid: string): Promise<CalendarChild[]> {
    const kids = await this.db.collection("users").doc(uid).collection("children").get();
    // A2-03: the household's plan (server/householdPlan.ts). A date naming one child sits under
    // that child (its name may lead the title); a date naming none or several is the family's.
    const plan = (await listHouseholdPlan(this.db, uid, kids.docs.map((k) => k.id)))
      .filter((d) => d && typeof d.date === "string" && typeof d.title === "string" && typeof d.id === "string");
    const ids = new Set(kids.docs.map((k) => k.id));
    const onlyChild = (d: FamilyPlanDate) => {
      const named = Array.isArray(d.childIds) ? d.childIds.filter((c) => ids.has(c)) : [];
      return named.length === 1 ? named[0] : null;
    };
    const out: CalendarChild[] = [];
    for (const kid of kids.docs) {
      const p = kid.data() as { name?: unknown; bedtimeFrom?: unknown };
      out.push({
        id: kid.id,
        name: typeof p.name === "string" ? p.name.split(" ")[0] : "",
        ...(typeof p.bedtimeFrom === "string" ? { bedtimeFrom: p.bedtimeFrom } : {}),
        dates: plan.filter((d) => onlyChild(d) === kid.id),
      });
    }
    const family = plan.filter((d) => onlyChild(d) === null);
    if (family.length) out.push({ id: "household", name: "", dates: family });
    return out;
  }
}

export const createCalendarFeedStore = (config: ArborConfig): CalendarFeedStore =>
  config.memoryAdapter === "firestore" ? new FirestoreCalendarFeedStore(config) : new LocalCalendarFeedStore();

/* ── Routes ─────────────────────────────────────────────────────────────── */

/** The family's local day for "today" in the feed: Israel and the
 *  Netherlands share the date for every hour but 23:00–01:00, and a day early
 *  or late only widens the two-week look-back window, so UTC is safe here. */
const todayFor = (nowMs: number) => dayKey(new Date(nowMs));

/** Public: GET /api/calendar/ics/:file — mounted BEFORE the /api auth chain. */
export const CALENDAR_ICS_PATH = "/api/calendar/ics";
export function createCalendarFeedPublicRouter(store: CalendarFeedStore, now: () => number = Date.now): express.Router {
  const router = express.Router();
  router.get(`${CALENDAR_ICS_PATH}/:file`, async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    const file = String(req.params.file ?? "");
    const token = file.endsWith(".ics") ? file.slice(0, -4) : file;
    const uid = uidOfToken(token);
    if (!uid) { res.status(404).end(); return; }
    try {
      const rec = await store.get(uid);
      if (!rec || !tokenMatches(token, rec.tokenHash)) { res.status(404).end(); return; }
      const nowMs = now();
      const body = buildFamilyCalendar(await store.children(uid), rec, { nowMs, today: todayFor(nowMs), lang: rec.lang });
      res.setHeader("Content-Type", "text/calendar; charset=utf-8");
      res.setHeader("Content-Disposition", 'inline; filename="family-calendar.ics"');
      res.send(body);
    } catch (err) {
      logger.error("Calendar feed error", err as Error);
      res.status(503).end();
    }
  });
  return router;
}

/** Signed in: POST/DELETE /calendar/feed on the /api router. */
export function mountCalendarFeedRoutes(router: express.Router, store: CalendarFeedStore, uidOf: (req: express.Request) => string, origin: string): void {
  router.get("/calendar/feed", async (req, res) => {
    try {
      res.json({ active: !!(await store.get(uidOf(req))) });
    } catch (err) {
      logger.error("Calendar feed read error", err as Error);
      res.status(500).json({ error: "Could not read the calendar link" });
    }
  });
  router.patch("/calendar/feed", async (req, res) => {
    const uid = uidOf(req);
    try {
      const rec = await store.get(uid);
      if (!rec) { res.json({ active: false }); return; }
      await store.put(uid, { ...rec, ...choiceFromBody(req.body) });
      res.json({ active: true });
    } catch (err) {
      logger.error("Calendar feed update error", err as Error);
      res.status(500).json({ error: "Could not update the calendar link" });
    }
  });
  router.post("/calendar/feed", async (req, res) => {
    const uid = uidOf(req);
    const choice = choiceFromBody(req.body);
    const { token, tokenHash } = mintCalendarToken(uid);
    try {
      await store.put(uid, { ...choice, tokenHash, createdAt: new Date().toISOString() });
      res.json({ url: `${origin.replace(/\/$/, "")}${CALENDAR_ICS_PATH}/${token}.ics` });
    } catch (err) {
      logger.error("Calendar feed create error", err as Error);
      res.status(500).json({ error: "Could not make the calendar link" });
    }
  });
  router.delete("/calendar/feed", async (req, res) => {
    try {
      await store.remove(uidOf(req));
      res.json({ ok: true });
    } catch (err) {
      logger.error("Calendar feed delete error", err as Error);
      res.status(500).json({ error: "Could not stop the calendar link" });
    }
  });
}
