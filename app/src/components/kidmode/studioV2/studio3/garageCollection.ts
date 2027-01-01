import { childScopedKey } from "../../../../lib/childLocalState";
import { GARAGE_ADDONS, GARAGE_ADDONS_YOUNG, GARAGE_WHEELS, type GarageBuild } from "./garageRules";

/** Device-only, opt-in toy box. Only the three physical parts are kept.
 * The newest selected rover is first. The account and child erasers clear it. */
export const GARAGE_CAPACITY = 3;
export const sameRover = (a: GarageBuild, b: GarageBuild) =>
  a.wheels === b.wheels && a.addon === b.addon && a.winds === b.winds;

const keyFor = (id: string) => typeof id === "string" && /^[a-z0-9_-]{1,160}$/i.test(id)
  && !/^(?:guest|unknown|default|anonymous|anon|generic|demo|local|none|null|undefined|child|kid|placeholder)$/i.test(id)
  ? childScopedKey("kids.garageCollection", id) : null;

function asParts(raw: unknown, young: boolean): GarageBuild | null {
  if (!raw || typeof raw !== "object") return null;
  const { wheels, winds, addon } = raw as GarageBuild;
  return GARAGE_WHEELS.includes(wheels) && (young ? GARAGE_ADDONS_YOUNG : GARAGE_ADDONS).includes(addon)
    && (winds === 1 || winds === 2 || winds === 3) ? { wheels, winds, addon } : null;
}

function readParts(key: string): GarageBuild[] {
  const raw = localStorage.getItem(key);
  if (!raw || raw.length > 1024) return [];
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length > GARAGE_CAPACITY) return [];
  const clean: GarageBuild[] = [];
  for (const row of rows) {
    const build = asParts(row, false);
    if (build && !clean.some(b => sameRover(b, build))) clean.push(build);
  }
  return clean;
}

export function readGarageCollection(id: string, young = false): GarageBuild[] {
  const key = keyFor(id);
  if (!key) return [];
  try { return readParts(key).filter(b => asParts(b, young)); }
  catch { return []; }
}

export function readGarageFavorite(id: string, young = false): GarageBuild | null {
  return readGarageCollection(id, young)[0] ?? null;
}

/** Never evict another build silently. null means "could not save", [] is a successful erase. */
export function updateGarageCollection(id: string, build: GarageBuild, action: "keep" | "remove", young = false): GarageBuild[] | null {
  const key = keyFor(id);
  const parts = asParts(build, young);
  if (!key || !parts) return null;
  try {
    const existing = readParts(key);
    const rest = existing.filter(b => !sameRover(b, parts));
    const next = action === "keep" ? [parts, ...rest] : rest;
    if (next.length > GARAGE_CAPACITY) return null;
    if (next.length) localStorage.setItem(key, JSON.stringify(next));
    else localStorage.removeItem(key);
    const actual = readParts(key);
    if (actual.length !== next.length || actual.some((b, i) => !sameRover(b, next[i]))) return null;
    return actual.filter(b => asParts(b, young));
  } catch { return null; }
}
