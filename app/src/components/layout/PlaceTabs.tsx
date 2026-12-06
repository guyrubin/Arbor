import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { useArbor, type ActiveTab } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useComposition } from "../../design/useComposition";
import { litPillFor, pillRowFor, sectionForTab, type NavItem } from "../../lib/navigation";
import { chromeLitHome, homeForTab, placeForTab } from "../../lib/companionPlaces";
import { selectionHaptic } from "../../lib/native";
import WeekPillBadge from "../week/WeekPillBadge";
import "./shellChrome.css";

/**
 * The home's ONE tablist and the two slots a place fills around it.
 *
 * DESIGN.md "In-page tabs" (TOGETHER-03 / CHILD-05): a place's tabs belong to the page head,
 * with the title they read (B-Portrait-D: under the title; AB-Child-D: at the end of the
 * title row; AB-Together-D: under the band). Until a place draws <PlaceTabs/> in its own head,
 * the shell keeps drawing the same tablist in the desktop band. A place that adopts it mounts
 * <PlaceTabs/> where the board puts it; while it is mounted the shell draws none (one copy of
 * the tablist in the DOM, never two).
 *
 * Counts (AB-Together-D ".tab .c"): a place may give each tab a count of family actions in it
 * (routines to run, plays and stories ready, program steps), never anything about the child:
 * no score, no percent, no verdict. A count is a whole number of things; zero and unknown draw
 * nothing.
 */

type TabsState = { inHead: number; counts: Readonly<Partial<Record<ActiveTab, number>>> };
let state: TabsState = { inHead: 0, counts: {} };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
const read = () => state;

const countsKey = (c: Readonly<Partial<Record<string, number>>>): string =>
  JSON.stringify(Object.keys(c).sort().map((k) => [k, c[k]]));

/** The count a tab may show: a positive whole number of things, else nothing. */
export function tabCountText(n: number | undefined): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return String(Math.floor(n));
}

/** The shell's read of both slots. */
export function usePlaceTabsState(): TabsState {
  return useSyncExternalStore(subscribe, read, read);
}

/** A place sets the counts on its tabs while it is mounted (null: none). */
export function useShellTabCounts(counts: Partial<Record<ActiveTab, number>> | null | undefined): void {
  const key = countsKey(counts ?? {});
  const latest = useRef(counts ?? {});
  latest.current = counts ?? {};
  useEffect(() => {
    const clean: Partial<Record<ActiveTab, number>> = {};
    for (const [tab, n] of Object.entries(latest.current)) if (tabCountText(n as number)) clean[tab as ActiveTab] = Math.floor(n as number);
    state = { ...state, counts: clean };
    emit();
    return () => { state = { ...state, counts: {} }; emit(); };
  }, [key]);
}

/** Tests only. */
export function resetPlaceTabsForTest(): void {
  state = { inHead: 0, counts: {} };
  emit();
}

/** Tests only (the node test environment runs no effects): set the slots directly. */
export function setPlaceTabsForTest(next: Partial<TabsState>): void {
  state = { ...state, ...next };
  emit();
}

/** The place's name the tablist announces ("Views of Together"). */
export function pillRowHomeName(tab: ActiveTab, lang: string, t?: (key: string) => string): string {
  // H07: Safety names itself (its page sits under Care, but it is its own entry).
  if (tab === "safety" && t) return t("nav.tab.safety");
  const home = chromeLitHome(homeForTab(tab));
  const named = home.kind === "place" ? home.place : home.door;
  return lang === "he" ? named.he : named.en;
}

/** One tab's words, the same in the band, the page head and the phone's view switch. */
export function pillLabel(it: NavItem, t: (key: string, vars?: Record<string, string | number>) => string, uiLang: string, childFirstName: string): string {
  if (it.tab === "overview" && !it.labelKey) return uiLang === "he" ? placeForTab(it.tab).he : placeForTab(it.tab).en;
  if (it.tab === "profile" && childFirstName) return t("nav.pill.profile.named", { name: childFirstName });
  return t(it.labelKey ?? "nav.tab." + it.tab);
}

/**
 * The tablist itself. `where` says who draws it: the shell's band, or the page head (a place
 * that adopted it). Rendering it in the head tells the shell to draw none.
 */
export function PillTabs({ where, activePillRef, style }: { where: "band" | "head" | "menu"; activePillRef?: React.Ref<HTMLButtonElement>; style?: React.CSSProperties }) {
  const { activeTab, setActiveTab, childProfile } = useArbor();
  const { t, uiLang } = useLanguage();
  const { counts } = usePlaceTabsState();
  const row = pillRowFor(sectionForTab(activeTab), activeTab);
  const childFirstName = childProfile.name?.trim().split(/\s+/)[0] ?? "";
  if (row.length < 2) return null;
  return (
    <div
      role="tablist"
      data-testid="secondary-sibling-nav"
      data-where={where}
      aria-label={t("nav.pills.aria", { place: pillRowHomeName(activeTab, uiLang) })}
      className="pills ds-pillrow no-scrollbar"
      style={style}
    >
      {row.map((it) => {
        // B-ASKJB-36: the Kept reader is a mode of My child, not its Milestones reading.
        const on = it.tab === litPillFor(activeTab);
        const count = tabCountText(counts[it.tab]);
        return (
          <button
            key={it.tab}
            type="button"
            role="tab"
            aria-selected={on}
            ref={on ? activePillRef : undefined}
            onClick={() => { void selectionHaptic(); setActiveTab(it.tab); }}
            className={on ? "pill on" : "pill"}
          >
            {pillLabel(it, t, uiLang, childFirstName)}
            {/* TOGETHER-03: a count of family actions in the tab (AB-Together-D .tab .c). */}
            {count && <span className="pill-count" data-testid={`pill-count-${it.tab}`}>{count}</span>}
            {/* H14: the needs-you count, the one badge DS-Objects draws (the Week tab). */}
            {it.tab === "weekly" && <WeekPillBadge />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * CHILD-05: a place draws its tabs in its own head (under or beside its title). While this is
 * mounted the shell's band draws no tablist. On the phone the place's views are named in the
 * header (PLACE › VIEW) and switched there, so the head draws the tabs only on the desk.
 */
export default function PlaceTabs({ className }: { className?: string }) {
  const composition = useComposition();
  useEffect(() => {
    state = { ...state, inHead: state.inHead + 1 };
    emit();
    return () => { state = { ...state, inHead: Math.max(0, state.inHead - 1) }; emit(); };
  }, []);
  if (composition !== "desk") return null;
  return (
    <div className={className ? `ds place-tabs ${className}` : "ds place-tabs"} data-testid="place-tabs-head">
      <PillTabs where="head" />
    </div>
  );
}
