/**
 * H21 (Arbor 2.0, AB-Care-D "Your circle · next touchpoint") — the care
 * circle: the family's own professionals, each with a role and the next time
 * the family sees them.
 *
 * A circle person is either a STORED CONTACT (a role, and optionally a name
 * and a number the parent typed, kept on this phone only — the board: "A
 * stored contact is a name and number on Maya's phone. No one here has an
 * Arbor account or access unless you invite them.") or a role the family
 * already has a visit with (an appointment's profession). Nothing here is a
 * grant: access stays with the share grants (People and sharing).
 *
 * Device storage: `arbor.careCircle.<childId>` — the child id is a dot segment,
 * so the child's erase sweeps it (lib/childData purgeChildDeviceState).
 *
 * PURE apart from the two storage helpers at the bottom; every rule is unit
 * tested in care.test.ts.
 */
import { appointmentStartMs, appointmentStatus, isAppointmentProfession, type Appointment, type AppointmentProfession } from "../careTrack";

export interface CircleContact {
  id: string;
  role: AppointmentProfession;
  /** What the family calls them ("Hila"), at most 60 characters. */
  name?: string;
  /** A number to call, as the parent typed it. Never sent anywhere. */
  phone?: string;
  addedAt: string;
}

export interface CirclePerson {
  /** `c:<contact id>` for a stored contact, `r:<profession>` for a role known only from visits. */
  key: string;
  role: AppointmentProfession;
  contact: CircleContact | null;
  /** The next dated, not-done visit with this role (soonest first). */
  next: Appointment | null;
  /** The latest visit with this role that has started. */
  last: Appointment | null;
}

export const CIRCLE_NAME_MAX = 60;
export const CIRCLE_PHONE_MAX = 32;
export const CIRCLE_MAX = 12;

const roleOf = (a: Appointment): AppointmentProfession => (a.profession && isAppointmentProfession(a.profession) ? a.profession : "other");

/** The next and the last visit with one role. */
export function visitsForRole(appts: readonly Appointment[], role: AppointmentProfession, nowMs: number): { next: Appointment | null; last: Appointment | null } {
  let next: Appointment | null = null;
  let last: Appointment | null = null;
  for (const a of appts) {
    if (roleOf(a) !== role) continue;
    const start = appointmentStartMs(a);
    if (start == null) continue;
    if (start >= nowMs && appointmentStatus(a) !== "done") {
      if (!next || start < (appointmentStartMs(next) ?? Infinity)) next = a;
    } else if (start < nowMs) {
      if (!last || start > (appointmentStartMs(last) ?? -Infinity)) last = a;
    }
  }
  return { next, last };
}

/**
 * Everyone in the circle: each stored contact, then each role the family has
 * a visit with and no contact for. Ordered by the next visit (soonest first),
 * then the rest in the order they were added.
 */
export function circlePeople(contacts: readonly CircleContact[], appts: readonly Appointment[], nowMs: number): CirclePerson[] {
  const people: CirclePerson[] = [];
  const roles = new Set<AppointmentProfession>();
  for (const c of contacts) {
    if (!isAppointmentProfession(c.role)) continue;
    roles.add(c.role);
    people.push({ key: `c:${c.id}`, role: c.role, contact: c, ...visitsForRole(appts, c.role, nowMs) });
  }
  const seen = new Set<AppointmentProfession>();
  for (const a of appts) {
    const role = roleOf(a);
    if (roles.has(role) || seen.has(role)) continue;
    seen.add(role);
    people.push({ key: `r:${role}`, role, contact: null, ...visitsForRole(appts, role, nowMs) });
  }
  const at = (p: CirclePerson) => (p.next ? appointmentStartMs(p.next) ?? Infinity : Infinity);
  return people
    .map((p, i) => ({ p, i }))
    .sort((a, b) => at(a.p) - at(b.p) || a.i - b.i)
    .map(({ p }) => p);
}

const clean = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** A new contact from the parent's entry; null when the role is unknown. */
export function makeContact(input: { role: unknown; name?: unknown; phone?: unknown }, id: string, nowIso: string): CircleContact | null {
  if (!isAppointmentProfession(input.role)) return null;
  const name = clean(input.name, CIRCLE_NAME_MAX);
  const phone = clean(input.phone, CIRCLE_PHONE_MAX).replace(/[^\d+\-() ]/g, "");
  return { id, role: input.role, ...(name ? { name } : {}), ...(phone ? { phone } : {}), addedAt: nowIso };
}

/** The circle after an edit: same id and date, the new role, name and number. */
export function editContact(list: readonly CircleContact[], id: string, input: { role: unknown; name?: unknown; phone?: unknown }): CircleContact[] {
  return list.map((c) => {
    if (c.id !== id) return c;
    const next = makeContact(input, c.id, c.addedAt);
    return next ?? c;
  });
}

export const removeContact = (list: readonly CircleContact[], id: string): CircleContact[] => list.filter((c) => c.id !== id);

/** Only well-formed contacts survive a read (corrupt storage reads as an empty circle). */
export function parseCircle(raw: unknown): CircleContact[] {
  if (!Array.isArray(raw)) return [];
  const out: CircleContact[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const c = r as Partial<CircleContact>;
    if (typeof c.id !== "string" || !c.id || typeof c.addedAt !== "string") continue;
    const made = makeContact({ role: c.role, name: c.name, phone: c.phone }, c.id, c.addedAt);
    if (made) out.push(made);
    if (out.length >= CIRCLE_MAX) break;
  }
  return out;
}

/* ── Device storage ─────────────────────────────────────────────────────── */

export const CIRCLE_EVENT = "arbor:care-circle-changed";
const keyFor = (childId: string) => `arbor.careCircle.${childId}`;

const store = (): Storage | null => {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
};

export function readCircle(childId: string): CircleContact[] {
  const s = store();
  if (!s || !childId) return [];
  try { return parseCircle(JSON.parse(s.getItem(keyFor(childId)) ?? "[]")); } catch { return []; }
}

/** Write the circle; false when this device could not keep it. */
export function writeCircle(childId: string, list: readonly CircleContact[]): boolean {
  const s = store();
  if (!s || !childId) return false;
  try {
    s.setItem(keyFor(childId), JSON.stringify(list.slice(0, CIRCLE_MAX)));
  } catch {
    return false;
  }
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(CIRCLE_EVENT, { detail: { childId } }));
  } catch { /* no listener is load-bearing */ }
  return true;
}
