/**
 * Cross-surface search requests (W1.9 mobile entry points), lifted out of SearchModal.
 *
 * H03 (Arbor 2.0, D1): the Arbor Line is the one search surface. Every old door still
 * dispatches this event (and searchSections' SEARCH_FIELD_FOCUS_EVENT); Shell's one listener
 * re-checks the Kid Mode gate (LEAK 5) and focuses the Line (requestLineFocus). The event
 * lives here so nothing mounted imports the retired SearchModal component.
 */
export type SearchOpenSurface = "mobile" | "desktop" | "more";
export const SEARCH_OPEN_EVENT = "arbor:search:open";
export function requestOpenSearch(surface: SearchOpenSurface): void {
  window.dispatchEvent(new CustomEvent(SEARCH_OPEN_EVENT, { detail: { surface } }));
}
