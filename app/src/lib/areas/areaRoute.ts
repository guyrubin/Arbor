/**
 * H17 (Arbor 2.0) — the home of an Area (DS-Objects: "My child › an area"):
 * `#/development?view=area&area=<domain>`, a mode of the development leaf like
 * `?view=program`. `?area=<domain>` without the view keeps opening that area's
 * row on the milestone map (every current address keeps its home).
 */
import { isDomainId, type DomainId } from "../domains/registry";

export const AREA_VIEW = "area";

/** The area a development query opens as its page, or null. */
export function areaPageFromQuery(query: Pick<URLSearchParams, "get">): DomainId | null {
  if (query.get("view") !== AREA_VIEW) return null;
  const area = query.get("area");
  return isDomainId(area) ? area : null;
}

/** The hash of an area page (without the leading #). */
export const areaPageHash = (domain: DomainId): string => `/development?view=${AREA_VIEW}&area=${domain}`;

/** Open an area's page (a new history entry, so Back returns). */
export function openAreaPage(domain: DomainId): void {
  try { window.location.hash = `#${areaPageHash(domain)}`; } catch { /* SSR / tests */ }
}
