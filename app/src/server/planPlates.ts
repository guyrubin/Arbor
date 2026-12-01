/**
 * server/planPlates — B-BOOK-75 (plates painted in-product): the SHARED plan
 * plates — child-free, text-free pattern art every family reads — painted
 * once through the server's image provider and served from the child-assets
 * bucket under a NON-child prefix.
 *
 *   POST /api/admin/plan-plates   { pattern?, plate?, repaint? }
 *        Allowed only for a verified uid whose email is in ARBOR_ADMIN_EMAILS
 *        or ARBOR_FAMILY_EMAILS (isPlatePainter); 403 for everyone else.
 *        Paints every brief in scope (one pattern, one plate, or all) through
 *        the same provider path as /generate-scene (modelProvider.generateImage,
 *        the approved model and region pins), the brief plus the standard
 *        rules (PLAN_PLATE_RULES: the style, light and rule blocks of the
 *        closed PR #170's painting script and the hero sheet's TAIL, so the
 *        in-product paint is the offline paint's prompt). Idempotent: a painted plate is skipped
 *        unless `repaint`. Per run: at most PLAN_PLATES_MAX_IMAGES images or
 *        PLAN_PLATES_MAX_USD estimated (429 plan_plates_cap before a call is
 *        made). Every provider call goes through the image routes' global
 *        breaker (imageQuota IMAGE_COUNTERS.global) and a per-painter daily
 *        ledger (PLAN_PLATES_COUNTER); the provider's own ai.usage record
 *        is written by the router. A run stops at the request deadline and
 *        answers what it did; calling again continues (skip = idempotent).
 *   GET  /api/admin/plan-plates
 *        The per-plate state (painted / failed / unpainted) per pattern, for
 *        the admin control (components/plans/PlanPlatePainter), and (B-BOOK-27)
 *        each painted plate's review from its provenance record (the reviews field:
 *        unreviewed / reviewed / child-painted / has-text, with who and when).
 *        Same gate.
 *   POST /api/admin/plan-plates/review   { pattern, plate, childFree, textFree }
 *        B-BOOK-27: the painter records that they viewed ONE painted plate
 *        full size (lane B §4.9): both flags as seen (literal booleans), the
 *        reviewer's email and the time, written into the plate's provenance
 *        record. Same gate as the paint route; 404 for an unpainted plate.
 *        A repaint writes a fresh, unreviewed record.
 *   GET  /api/admin/plan-plates/:pattern/:plate/image
 *        The painted master for the reviewer to view full size, reviewed or
 *        not (same gate, no-store). Families never reach it.
 *   GET  /api/plans/plates/:pattern/:plate
 *        Read-only, any signed-in user (shared, child-free content: no
 *        per-child ownership check; auth kept, the sandbox lets the
 *        unauthenticated local caller through like server/bookAssets.ts).
 *        Streams the stored webp (or png), revalidated on each read; 404 when
 *        unpainted (the renderer advances on image error). B-BOOK-27: also
 *        404 unless the provenance record beside it says the plate was
 *        REVIEWED — recorded child-free and text-free with a reviewer named
 *        (lib/library/platePolicy.plateReviewed). A missing, unreadable or
 *        mismatched record, an unreviewed plate and a child-painted one
 *        (childFree false) are never served: fail closed.
 *
 * Storage: shared/plans/<pattern>/<plate>.webp|.png, a provenance JSON
 * beside it (<plate>.json: childFree / textFree flags — false until a person
 * has viewed the plate full size, lane B §4.9 — model, location, prompt
 * sha256, painter uid, time, cost estimate, qc) and, after a failed paint,
 * <plate>.failed.json (removed by the next success). The provider returns no
 * text / figure attribute signal, so every paint records `qc: "unverified"`.
 * Never a child path: the erase sweep (children/<cid>/books/) and the export
 * inventory never see these objects.
 */
import express, { type RequestHandler, type Response } from "express";
import { createHash } from "node:crypto";
import type { ArborConfig } from "../config/env.js";
import type { GeneratedImage, GenerateImageOptions } from "../ai/modelRouter.js";
import { isAbortError } from "../ai/modelRetry.js";
import type { LightRig } from "../lib/library/bookPlates.js";
import { PLAN_PLATE_BRIEFS, planPlateTable } from "../lib/library/plans/planPlates.js";
import { plateReviewed } from "../lib/library/platePolicy.js";
import { TAIL } from "./heroPosePrompts.js";
import { isPatternId, PATTERN_IDS } from "../lib/library/plans/planVisibility.js";
import type { PatternId } from "../lib/library/types.js";
import type { BookAssetBucket, BookAssetFile } from "./bookAssets.js";
import { IMAGE_COUNTERS, IMAGE_GLOBAL_DAILY } from "./imageQuota.js";
import { isQuotaStoreUnavailable, type UsageCounterStore } from "./quotaStore.js";
import { bookAssetLimiter } from "./apiRateLimits.js";
import { logger, requestIdOf } from "./logger.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The shared, non-child prefix of the painted plates in the child-assets bucket. */
export const PLAN_PLATE_PREFIX = "shared/plans/";
/** Rough list price of one Gemini image (the figure imageQuota budgets with). */
export const PLAN_PLATE_IMAGE_USD = 0.039;
/** Per-run caps: refuse a run that would paint more than this before any call. */
export const PLAN_PLATES_MAX_IMAGES = 80;
export const PLAN_PLATES_MAX_USD = 10;
/** The per-painter daily ledger (beside the image routes' global breaker). */
export const PLAN_PLATES_COUNTER = "img_plan_plates_daily";
/** One run's wall-clock budget (under Cloud Run's request timeout) and one image's. */
export const PLAN_PLATES_RUN_MS = 240_000;
export const PLAN_PLATE_IMAGE_MS = 60_000;

const PLATE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/* ── The prompt (reused verbatim from the plan-plates painting script of the
 *    closed PR #170, so the in-product paint and the offline paint are the same
 *    prompt; TAIL is the hero sheet's own no-text / no-weapon block). ── */

/** The style every plate shares (standard §4: the game-tile look). */
export const PLATE_STYLE = "A painted picture-book BACKGROUND PLATE in the Arbor game-tile look: soft rounded shapes, clean edges, "
  + "calm saturated colours, gentle paper texture, a storybook watercolour-and-gouache finish; never photorealistic, never 3D render.";

export const PLATE_LIGHT: Record<LightRig, string> = {
  morning: "soft clear morning light from a low sun, cool-white with a gentle warm edge, long soft shadows",
  day: "even bright daylight, white key light from high on one side, soft short shadows",
  golden: "warm golden-hour light from low on one side, long warm shadows, amber highlights",
  dusk: "soft dusk light, lavender-blue sky light with a last warm glow at the horizon, gentle shadows",
  night: "calm night light: one warm low lamp or moonlight through a window, deep soft blue shadows, nothing scary",
};

/** The rules every plate obeys (child-free, text-free, hero slot empty, one key light). */
export const PLATE_RULES = "ABSOLUTELY NO PEOPLE and NO CHILD anywhere: no figure, no silhouette, no shadow of a person, no face, no hands, "
  + "no reflection of a person, no doll or toy figure with a face; the hero slot named in the scene stays EMPTY — the character is "
  + "composited later. ONE key light only, as the light description says, consistent across the scene. Landscape 3:2 picture, the "
  + "whole scene inside the frame, calm composition with an open area where the hero slot is.";

/** The plate contract's two rules the script's block leaves implicit. */
export const PLATE_EXTRA = "The one key light comes from the UPPER LEFT of the picture. No religious symbols, flags or emblems of any kind; "
  + "no weapon of any kind, and nothing pointed toward the viewer.";

/** The standard rules every plate brief is painted under (the plate contract), in prompt order. */
export const PLAN_PLATE_RULES = [PLATE_RULES, PLATE_EXTRA, TAIL].join(" ");

/** The one prompt of a plate: the style, its brief, its light rig, the hero slot, the rules. */
export function planPlatePrompt(patternId: PatternId, plateId: string): string | null {
  const spec = PLAN_PLATE_BRIEFS[patternId]?.[plateId];
  if (!spec) return null;
  const slot = spec.cx == null ? "centre" : spec.cx < 0.45 ? "left of centre" : spec.cx > 0.55 ? "right of centre" : "centre";
  const textZone = spec.textZone ? ` Keep the ${spec.textZone === "bottom" ? "bottom" : spec.textZone === "inline-start" ? "left" : "right"} part of the picture calm and plain, with no detail (a text panel sits there).` : "";
  return [
    PLATE_STYLE,
    `SCENE (${patternId} / ${plateId}): ${spec.brief}.`,
    `LIGHT: ${PLATE_LIGHT[spec.light]}.`,
    `The hero slot is ${slot}, on the ground plane, empty.${textZone}`,
    PLAN_PLATE_RULES,
  ].join(" ").replace(/ {2,}/g, " ");
}

const envList = (env: NodeJS.ProcessEnv, name: string): string[] =>
  (env[name] || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

/** May this verified caller paint the shared plates? A uid from the token and
 *  an email on ARBOR_ADMIN_EMAILS or ARBOR_FAMILY_EMAILS (the founder / admin /
 *  comped accounts); the sandbox caller and every other family: no. */
export function isPlatePainter(actor: { uid: string | null; email: string | null }, env: NodeJS.ProcessEnv = process.env): boolean {
  const uid = (actor.uid || "").trim();
  const email = (actor.email || "").trim().toLowerCase();
  if (!uid || uid === "local-sandbox" || !email) return false;
  return envList(env, "ARBOR_ADMIN_EMAILS").includes(email) || envList(env, "ARBOR_FAMILY_EMAILS").includes(email);
}

export type PlateExt = "webp" | "png";
/** The object name of a plate's master, its provenance or its failure record. */
export function planPlateObject(patternId: string, plateId: string, ext: PlateExt | "json" | "failed.json"): string {
  if (!isPatternId(patternId) || !PLATE_ID.test(plateId)) throw new Error("bad plan plate id");
  return `${PLAN_PLATE_PREFIX}${patternId}/${plateId}.${ext}`;
}

export const estimatePaintUsd = (images: number): number => Math.round(images * PLAN_PLATE_IMAGE_USD * 1000) / 1000;

export type PlateState = "painted" | "failed" | "unpainted";

/** The per-plate state from one listing of the shared prefix. */
export function plateStatesFrom(names: readonly string[]): Record<PatternId, Record<string, PlateState>> {
  const set = new Set(names);
  const out = {} as Record<PatternId, Record<string, PlateState>>;
  for (const p of PATTERN_IDS) {
    out[p] = {};
    for (const id of Object.keys(planPlateTable(p))) {
      const painted = set.has(planPlateObject(p, id, "webp")) || set.has(planPlateObject(p, id, "png"));
      out[p][id] = painted ? "painted" : set.has(planPlateObject(p, id, "failed.json")) ? "failed" : "unpainted";
    }
  }
  return out;
}

/** Width and height from a PNG or WebP header (null when unreadable). */
export function imageDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length >= 24 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && buf.subarray(12, 16).toString("ascii") === "IHDR") {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 30 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    const chunk = buf.subarray(12, 16).toString("ascii");
    if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const b = buf.readUInt32LE(21);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  }
  return null;
}

export interface PlanPlateProvenance {
  pattern: PatternId;
  plate: string;
  file: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  /** "3:2" when the master is within 1% of the plate contract. */
  aspect: "3:2" | "other" | "unknown";
  /** False at paint; set only by the review route, as a person saw the plate full size (lane B §4.9). */
  childFree: boolean;
  textFree: boolean;
  /** B-BOOK-27: who viewed the plate full size; null at paint (never served until set). */
  reviewedBy: string | null;
  reviewedAt?: string;
  /** The provider offers no text / figure attribute signal: never verified here. */
  qc: "unverified";
  model: string;
  location: string;
  promptSha256: string;
  painterUid: string;
  paintedAt: string;
  costUsd: number;
}

/**
 * B-BOOK-27: may this provenance record's plate be served to families? Only a
 * record of THIS plate that says it was reviewed: child-free and text-free
 * recorded, a reviewer named. Anything else (no record, unreadable JSON,
 * another plate's record, unreviewed, child-painted) = no. Fail closed.
 */
export function sharedPlateServable(raw: unknown, patternId: string, plateId: string): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  if (r.pattern !== patternId || r.plate !== plateId) return false;
  return plateReviewed({ provenance: { childFree: r.childFree === true, textFree: r.textFree === true, reviewedBy: typeof r.reviewedBy === "string" ? r.reviewedBy : null } });
}

async function readJson(file: BookAssetFile): Promise<unknown> {
  const [exists] = await file.exists();
  if (!exists) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of file.createReadStream() as AsyncIterable<Buffer | string>) {
    const b = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += b.length;
    if (size > 64 * 1024) return null; // a provenance record is a few hundred bytes
    chunks.push(b);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

export type PlateReviewState = "unreviewed" | "reviewed" | "child-painted" | "has-text";
export interface PlateReview {
  state: PlateReviewState;
  reviewedBy?: string;
  reviewedAt?: string;
}

/** B-BOOK-27: a painted plate's review as the owner's control shows it, from its provenance record. */
export function plateReviewOf(raw: unknown, patternId: string, plateId: string): PlateReview {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { state: "unreviewed" };
  const r = raw as Record<string, unknown>;
  const by = typeof r.reviewedBy === "string" && r.reviewedBy.trim() ? r.reviewedBy : null;
  if (r.pattern !== patternId || r.plate !== plateId || !by) return { state: "unreviewed" };
  const who = { reviewedBy: by, ...(typeof r.reviewedAt === "string" ? { reviewedAt: r.reviewedAt } : {}) };
  if (r.childFree !== true) return { state: "child-painted", ...who };
  if (r.textFree !== true) return { state: "has-text", ...who };
  return { state: sharedPlateServable(raw, patternId, plateId) ? "reviewed" : "unreviewed", ...who };
}

export interface PlanPlatesDeps {
  config: Pick<ArborConfig, "modelProvider" | "memoryAdapter" | "arborEnv" | "vertexModelImage" | "vertexImageRegions" | "gcpRegion" | "geminiImageModel">;
  getBucket: () => Promise<BookAssetBucket | null>;
  /** The same provider path as /generate-scene (modelProvider.generateImage). */
  generate: (options: GenerateImageOptions) => Promise<GeneratedImage>;
  counters: UsageCounterStore;
  /** K2 sandbox: the unauthenticated local caller may READ (never paint). */
  allowLocal?: boolean;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  runMs?: number;
  readsPerMin?: number;
  /** Test seams for the per-run caps (production: the constants above). */
  maxImagesPerRun?: number;
  maxUsdPerRun?: number;
}

const refuse = (res: Response, status: number, code: string, message: string, extra: Record<string, unknown> = {}) => res.status(status).json({ error: message, code, ...extra });

const userOf = (req: express.Request) => (req as { user?: { uid?: string; email?: string | null } }).user;

export function createPlanPlatesRouter(deps: PlanPlatesDeps): express.Router {
  const router = express.Router();
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => Date.now());
  const runMs = deps.runMs ?? PLAN_PLATES_RUN_MS;
  const maxImages = deps.maxImagesPerRun ?? PLAN_PLATES_MAX_IMAGES;
  const maxUsd = deps.maxUsdPerRun ?? PLAN_PLATES_MAX_USD;
  const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
  const vertex = deps.config.modelProvider === "vertex";
  const mock = deps.config.modelProvider === "mock";
  const pin = {
    model: mock ? "mock" : vertex ? deps.config.vertexModelImage : deps.config.geminiImageModel,
    location: mock ? "mock" : vertex ? (deps.config.vertexImageRegions?.[0] ?? deps.config.gcpRegion) : "gemini_dev",
  };

  const painterOnly: RequestHandler = (req, res, next) => {
    const user = userOf(req);
    if (!isPlatePainter({ uid: user?.uid ?? null, email: user?.email ?? null }, env)) { refuse(res, 403, "plan_plates_forbidden", "Not authorized"); return; }
    res.setHeader("Cache-Control", "no-store");
    next();
  };

  const listShared = async (bucket: BookAssetBucket): Promise<string[]> => {
    const [files] = await bucket.getFiles({ prefix: PLAN_PLATE_PREFIX });
    return files.map((f) => f.name);
  };

  router.get("/admin/plan-plates", painterOnly, async (req, res) => {
    try {
      const bucket = await deps.getBucket();
      const names = bucket ? await listShared(bucket) : [];
      const patterns = plateStatesFrom(names);
      const reviews = {} as Record<PatternId, Record<string, PlateReview>>;
      for (const p of PATTERN_IDS) {
        reviews[p] = {};
        for (const [id, st] of Object.entries(patterns[p])) {
          if (st !== "painted" || !bucket) continue;
          reviews[p][id] = plateReviewOf(await readJson(bucket.file(planPlateObject(p, id, "json"))), p, id);
        }
      }
      res.json({ storage: !!bucket, patterns, reviews, costPerImageUsd: PLAN_PLATE_IMAGE_USD, maxImagesPerRun: maxImages, maxUsdPerRun: maxUsd });
    } catch (error: unknown) {
      logger.error("Plan plates status error", error instanceof Error ? error : new Error(String(error)), { requestId: requestIdOf(req) });
      refuse(res, 503, "plan_plates_unavailable", "Plate storage is not available");
    }
  });

  router.post("/admin/plan-plates", painterOnly, express.json({ limit: "4kb" }), async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    if (b.pattern !== undefined && !isPatternId(b.pattern)) { refuse(res, 404, "plan_unknown_pattern", "Unknown pattern"); return; }
    const patterns: PatternId[] = isPatternId(b.pattern) ? [b.pattern] : [...PATTERN_IDS];
    const onlyPlate = typeof b.plate === "string" ? b.plate : null;
    if (onlyPlate !== null && (!PLATE_ID.test(onlyPlate) || !patterns.some((p) => planPlateTable(p)[onlyPlate]))) { refuse(res, 404, "plan_unknown_plate", "Unknown plate"); return; }
    const repaint = b.repaint === true;
    const uid = userOf(req)!.uid!;

    const bucket = await deps.getBucket();
    if (!bucket) { refuse(res, 503, "plan_plates_unavailable", "Plate storage is not available"); return; }
    let existing: Set<string>;
    try {
      existing = new Set(await listShared(bucket));
    } catch (error: unknown) {
      logger.error("Plan plates listing error", error instanceof Error ? error : new Error(String(error)), { requestId: requestIdOf(req) });
      refuse(res, 503, "plan_plates_unavailable", "Plate storage is not available");
      return;
    }
    const isPainted = (p: PatternId, id: string) => existing.has(planPlateObject(p, id, "webp")) || existing.has(planPlateObject(p, id, "png"));

    const todo: { pattern: PatternId; plate: string }[] = [];
    const results: { pattern: PatternId; plate: string; state: PlateState | "skipped"; reason?: string }[] = [];
    for (const p of patterns) {
      for (const id of Object.keys(planPlateTable(p))) {
        if (onlyPlate !== null && id !== onlyPlate) continue;
        if (!repaint && isPainted(p, id)) results.push({ pattern: p, plate: id, state: "skipped" });
        else todo.push({ pattern: p, plate: id });
      }
    }
    const estimatedUsd = estimatePaintUsd(todo.length);
    if (todo.length > maxImages || estimatedUsd > maxUsd) {
      refuse(res, 429, "plan_plates_cap", "This run is over the per-run cap", { planned: todo.length, estimatedUsd, maxImagesPerRun: maxImages, maxUsdPerRun: maxUsd });
      return;
    }

    const started = now();
    let painted = 0;
    let failed = 0;
    let stopped: "deadline" | "breaker" | "client" | "quota_unavailable" | null = null;
    let clientGone = false;
    res.on("close", () => { if (!res.writableEnded) clientGone = true; });
    for (const job of todo) {
      if (clientGone) { stopped = "client"; break; }
      if (now() - started > runMs) { stopped = "deadline"; break; }
      // The image routes' global breaker bounds provider attempts, i.e. cost, for everyone.
      // B-AIOPS-01: a counter-store error stops the run (fails closed); never paint uncounted.
      try {
        const global = await deps.counters.increment(IMAGE_COUNTERS.global, "all", DAY_MS);
        if (global.count > IMAGE_GLOBAL_DAILY) { stopped = "breaker"; break; }
        await deps.counters.increment(PLAN_PLATES_COUNTER, uid, DAY_MS);
      } catch (error: unknown) {
        if (!isQuotaStoreUnavailable(error)) throw error;
        logger.warn("Plan plates quota store unavailable", { requestId: requestIdOf(req) });
        stopped = "quota_unavailable";
        break;
      }
      const prompt = planPlatePrompt(job.pattern, job.plate)!;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PLAN_PLATE_IMAGE_MS);
      try {
        const image = await deps.generate({ prompt, budget: { signal: controller.signal, deadlineAt: now() + PLAN_PLATE_IMAGE_MS, totalMs: PLAN_PLATE_IMAGE_MS }, eligibility: { capability: "image_generation", audience: "internal", dataClasses: ["public"] } });
        const data = Buffer.from(image.data, "base64");
        if (!data.length) throw new Error("empty image");
        const ext: PlateExt = /webp/i.test(image.mimeType) ? "webp" : "png";
        const dims = imageDimensions(data);
        const aspect: PlanPlateProvenance["aspect"] = dims ? (Math.abs(dims.width / dims.height - 1.5) < 0.015 ? "3:2" : "other") : "unknown";
        const file = bucket.file(planPlateObject(job.pattern, job.plate, ext));
        if (!file.save) throw new Error("storage has no write path");
        const provenance: PlanPlateProvenance = {
          pattern: job.pattern, plate: job.plate, file: file.name, mimeType: ext === "webp" ? "image/webp" : "image/png",
          width: dims?.width ?? null, height: dims?.height ?? null, aspect,
          childFree: false, textFree: false, reviewedBy: null, qc: "unverified",
          model: pin.model, location: pin.location, promptSha256: sha256(prompt), painterUid: uid,
          paintedAt: new Date(now()).toISOString(), costUsd: PLAN_PLATE_IMAGE_USD,
        };
        await file.save(data, { contentType: provenance.mimeType, resumable: false, metadata: { cacheControl: "private, max-age=604800", metadata: { pattern: job.pattern, plate: job.plate, qc: "unverified" } } });
        await bucket.file(planPlateObject(job.pattern, job.plate, "json")).save!(Buffer.from(JSON.stringify(provenance)), { contentType: "application/json", resumable: false });
        // A repaint of a .png over an old .webp (or the reverse) leaves one master only.
        const other = bucket.file(planPlateObject(job.pattern, job.plate, ext === "webp" ? "png" : "webp"));
        if (existing.has(other.name)) await other.delete().catch(() => undefined);
        const failedRecord = bucket.file(planPlateObject(job.pattern, job.plate, "failed.json"));
        if (existing.has(failedRecord.name)) await failedRecord.delete().catch(() => undefined);
        painted += 1;
        results.push({ pattern: job.pattern, plate: job.plate, state: "painted" });
      } catch (error: unknown) {
        failed += 1;
        const reason = isAbortError(error) ? "deadline" : (error instanceof Error ? error.message : String(error)).slice(0, 160);
        results.push({ pattern: job.pattern, plate: job.plate, state: "failed", reason });
        logger.warn("Plan plate paint failed", { requestId: requestIdOf(req), pattern: job.pattern, plate: job.plate, reason });
        try {
          await bucket.file(planPlateObject(job.pattern, job.plate, "failed.json")).save!(Buffer.from(JSON.stringify({ pattern: job.pattern, plate: job.plate, reason, at: new Date(now()).toISOString(), painterUid: uid })), { contentType: "application/json", resumable: false });
        } catch { /* the response carries the failure */ }
      } finally {
        clearTimeout(timer);
      }
    }
    const attempted = painted + failed;
    for (const job of todo.slice(attempted)) results.push({ pattern: job.pattern, plate: job.plate, state: isPainted(job.pattern, job.plate) ? "painted" : "unpainted", reason: stopped ?? undefined });
    if (clientGone) return;
    res.json({
      run: { planned: todo.length, painted, failed, skipped: results.filter((r) => r.state === "skipped").length, left: todo.length - attempted, stopped, estimatedUsd, spentUsd: estimatePaintUsd(attempted), costPerImageUsd: PLAN_PLATE_IMAGE_USD, model: pin.model, location: pin.location },
      results,
    });
  });

  // B-BOOK-27: the painter records the full-size review of one painted plate.
  router.post("/admin/plan-plates/review", painterOnly, express.json({ limit: "1kb" }), async (req, res) => {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const { pattern, plate } = b;
    if (!isPatternId(pattern) || typeof plate !== "string" || !PLATE_ID.test(plate) || !planPlateTable(pattern)[plate]) { refuse(res, 404, "plan_unknown_plate", "Unknown plate"); return; }
    if (typeof b.childFree !== "boolean" || typeof b.textFree !== "boolean") { refuse(res, 400, "plan_plate_review_bad_request", "childFree and textFree are required"); return; }
    const reviewer = (userOf(req)!.email || "").trim().toLowerCase();
    try {
      const bucket = await deps.getBucket();
      if (!bucket) { refuse(res, 503, "plan_plates_unavailable", "Plate storage is not available"); return; }
      const record = bucket.file(planPlateObject(pattern, plate, "json"));
      const prov = await readJson(record);
      if (!prov || typeof prov !== "object" || (prov as Record<string, unknown>).pattern !== pattern || (prov as Record<string, unknown>).plate !== plate) { refuse(res, 404, "plan_plate_unpainted", "This plate is not painted"); return; }
      const next = { ...(prov as Record<string, unknown>), childFree: b.childFree, textFree: b.textFree, reviewedBy: reviewer, reviewedAt: new Date(now()).toISOString() };
      if (!record.save) throw new Error("storage has no write path");
      await record.save(Buffer.from(JSON.stringify(next)), { contentType: "application/json", resumable: false });
      res.json({ pattern, plate, childFree: b.childFree, textFree: b.textFree, reviewedBy: reviewer, servable: sharedPlateServable(next, pattern, plate) });
    } catch (error: unknown) {
      logger.error("Plan plate review error", error instanceof Error ? error : new Error(String(error)), { requestId: requestIdOf(req) });
      refuse(res, 503, "plan_plates_unavailable", "Plate storage is not available");
    }
  });

  const findMaster = async (bucket: BookAssetBucket, pattern: PatternId, plate: string): Promise<{ file: BookAssetFile; type: string } | null> => {
    for (const ext of ["webp", "png"] as const) {
      const f = bucket.file(planPlateObject(pattern, plate, ext));
      const [exists] = await f.exists();
      if (exists) return { file: f, type: ext === "webp" ? "image/webp" : "image/png" };
    }
    return null;
  };
  const streamTo = (req: express.Request, res: Response, file: BookAssetFile) => {
    const stream = file.createReadStream();
    stream.on("error", (err: Error) => {
      logger.error("Plan plate stream error", err, { requestId: requestIdOf(req) });
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    res.on("close", () => { if ("destroy" in stream) (stream as import("node:stream").Readable).destroy(); });
    stream.pipe(res);
  };

  // B-BOOK-27: the reviewer views the painted master full size before recording the review.
  router.get("/admin/plan-plates/:pattern/:plate/image", painterOnly, async (req, res) => {
    const { pattern, plate } = req.params;
    if (!isPatternId(pattern) || !PLATE_ID.test(plate) || !planPlateTable(pattern)[plate]) { res.status(404).json({ error: "Not found" }); return; }
    try {
      const bucket = await deps.getBucket();
      const master = bucket ? await findMaster(bucket, pattern, plate) : null;
      if (!master) { res.status(404).json({ error: "Not found" }); return; }
      res.setHeader("Content-Type", master.type);
      res.setHeader("X-Content-Type-Options", "nosniff");
      streamTo(req, res, master.file);
    } catch (error: unknown) {
      logger.error("Plan plate admin read error", error instanceof Error ? error : new Error(String(error)), { requestId: requestIdOf(req) });
      res.status(500).json({ error: "Failed to read the plate" });
    }
  });

  // The read route: any signed-in user (the sandbox's local caller where allowed).
  const verified: RequestHandler = (req, res, next) => {
    const uid = userOf(req)?.uid;
    if (deps.allowLocal && (!uid || uid === "local-sandbox")) return next();
    if (!uid || uid === "local-sandbox") { res.status(401).json({ error: "Unauthorized" }); return; }
    next();
  };
  const limit = bookAssetLimiter("read", deps.readsPerMin);
  router.get("/plans/plates/:pattern/:plate", verified, limit, async (req, res) => {
    const { pattern, plate } = req.params;
    if (!isPatternId(pattern) || !PLATE_ID.test(plate) || !planPlateTable(pattern)[plate]) { res.status(404).json({ error: "Not found" }); return; }
    try {
      const bucket = await deps.getBucket();
      if (!bucket) { res.status(404).json({ error: "Not found" }); return; }
      const master = await findMaster(bucket, pattern, plate);
      if (!master) { res.status(404).json({ error: "Not found" }); return; }
      // B-BOOK-27: an unreviewed or child-painted shared plate never reaches a family (fail closed).
      if (!sharedPlateServable(await readJson(bucket.file(planPlateObject(pattern, plate, "json"))), pattern, plate)) { res.status(404).json({ error: "Not found" }); return; }
      res.setHeader("Content-Type", master.type);
      // B-BOOK-27: a review can be withdrawn (a repaint, a later child-painted verdict), so the
      // device revalidates on every read instead of keeping the plate for a week.
      res.setHeader("Cache-Control", "private, no-cache");
      res.setHeader("X-Content-Type-Options", "nosniff");
      streamTo(req, res, master.file);
    } catch (error: unknown) {
      logger.error("Plan plate read error", error instanceof Error ? error : new Error(String(error)), { requestId: requestIdOf(req) });
      res.status(500).json({ error: "Failed to read the plate" });
    }
  });

  return router;
}
