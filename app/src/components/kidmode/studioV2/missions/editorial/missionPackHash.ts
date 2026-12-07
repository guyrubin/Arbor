/** The content hash a reviewer signs (the plan-review-packet pattern: sign what you read). It
 *  covers every field of the pack EXCEPT the editorial bookkeeping (`status`, `releaseReady`,
 *  `review`), over canonical JSON (keys sorted), so adding a sign-off does not change it but any
 *  edit to a mission, line, age profile or book beat does, and voids an approval. Tooling only. */
import { createHash } from "node:crypto";

const BOOKKEEPING = new Set(["status", "releaseReady", "review"]);

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(obj).sort().map((k) => [k, canonical(obj[k])]));
  }
  return value;
}

/** sha256 (first 16 hex) of the pack's content, editorial bookkeeping excluded. */
export function missionPackHash(pack: unknown): string {
  const content = pack && typeof pack === "object" && !Array.isArray(pack)
    ? Object.fromEntries(Object.entries(pack as Record<string, unknown>).filter(([k]) => !BOOKKEEPING.has(k)))
    : pack;
  return createHash("sha256").update(JSON.stringify(canonical(content)), "utf8").digest("hex").slice(0, 16);
}
