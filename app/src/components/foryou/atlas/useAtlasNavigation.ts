import { useLayoutEffect, useRef, type MouseEvent } from "react";
import { atlasHref, childKeyAt, depthOf, upOf, type AtlasState } from "./atlasRoute";

/** The shell scrolls <main>, not window. A catalogue link may open the same
 * topic as a result or a figure label, so keep its exact opener and offset. */
type ReturnPoint = { key: string; top: number };
type Opener = ReturnPoint & { from: string; to: string };
type Handoff = ReturnPoint & { child: string; route: string; path: Opener[] };

// Single use across an external reader / practice / Ask round trip. Only
// catalogue routes and focus keys live here, never a search or note.
let handoff: Handoff | undefined;

export function useAtlasNavigation(s: AtlasState, child: string, active: boolean) {
  const rootRef = useRef<HTMLDivElement>(null);
  const previous = useRef<AtlasState | null>(null);
  const pending = useRef<Handoff | undefined>(undefined);
  const route = atlasHref({ ...s, q: null });
  const path = useRef<Opener[]>([]);
  const origin = path.current.slice().reverse().find((p) => p.to === route);
  const parent = origin?.from ?? atlasHref(upOf(s));
  const point = (key: string) => ({ key, top: rootRef.current?.closest("main")?.scrollTop ?? 0 });
  const remember = (key: string) => {
    handoff = { ...point(key), route, child, path: path.current };
  };

  const capture = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a[data-atlas-key]");
    const key = link?.dataset.atlasKey;
    if (!link || !key || link.hash === route || !link.hash.startsWith("#/masterclasses?view=atlas")) return;
    // Keep only the chain of open panels. The hash still owns navigation.
    path.current = [...path.current.slice(-9), { ...point(key), from: route, to: link.hash }];
  };

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !active) return;
    const prior = previous.current;
    previous.current = s;
    const main = root.closest("main");
    const focus = (p: ReturnPoint) => {
      const el = Array.from(root.querySelectorAll<HTMLElement>("[data-atlas-key]")).find((e) => e.dataset.atlasKey === p.key);
      if (!el || el.matches(":disabled")) return false;
      const catalogue = el.closest("details");
      if (catalogue) catalogue.open = true;
      if (main) main.scrollTop = p.top;
      el.focus({ preventScroll: true });
      // If the viewport changed, move only as far as necessary for visibility.
      const bounds = main?.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      if (!bounds || rect.top < bounds.top || rect.bottom > bounds.bottom) {
        el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
      return true;
    };
    const heading = root.querySelector<HTMLElement>("#atl-level-h");
    if (!prior) {
      // Preserve the request through StrictMode's setup / teardown replay
      // until the asynchronously eligible practice button has mounted.
      pending.current = handoff;
      handoff = undefined;
    }
    const back = pending.current;
    if (back?.child === child && back.route === route) {
      path.current = back.path;
      const restore = () => {
        if (!focus(back)) return false;
        pending.current = undefined;
        return true;
      };
      if (restore()) return;
      if (back.key === "search:ask") root.querySelector<HTMLInputElement>("#atl-find-in")?.focus();
      if (back.key === "act:practice") {
        heading?.focus({ preventScroll: true });
        const finish = () => { observer.disconnect(); pending.current = undefined; };
        const observer = new MutationObserver(() => {
          // A parent who has moved elsewhere keeps control of focus.
          if ((document.activeElement !== heading && document.activeElement !== document.body) || restore()) finish();
        });
        observer.observe(root, { subtree: true, childList: true, attributeFilter: ["disabled"] });
        const timer = setTimeout(finish, 1500);
        return () => { observer.disconnect(); clearTimeout(timer); };
      }
    }
    pending.current = undefined;
    if (!prior) {
      if (depthOf(s) > 1) heading?.focus({ preventScroll: true });
      return;
    }
    const last = path.current.map((p) => p.from).lastIndexOf(route);
    if (last !== -1) {
      const [opener] = path.current.splice(last);
      if (focus(opener)) return;
    }
    if (depthOf(s) < depthOf(prior)) {
      const key = childKeyAt(prior, depthOf(s));
      if (key && focus({ key, top: 0 })) return;
    }
    if (prior.c === s.c && prior.d === s.d && prior.f === s.f && prior.step === s.step) return;
    heading?.focus({ preventScroll: true });
    if (depthOf(s) === 3) heading?.scrollIntoView?.({ block: "start" });
    else if (main) main.scrollTop = 0;
    // Query edits, locale changes and container resizing must not steal focus.
  }, [route, child, active]);

  return { rootRef, parent, remember, capture };
}
