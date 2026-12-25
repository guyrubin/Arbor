import React, { useEffect, useId, useRef, useState } from "react";
import { useArbor, type ActiveTab } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useHashQuery } from "../../hooks/useHashQuery";
import { litPillFor, pillRowFor, sectionForTab, homeIdForTab } from "../../lib/navigation";
import { PillTabs, pillLabel, pillRowHomeName } from "./PlaceTabs";
import { Icon } from "../ui/Icon";
import "./shellChrome.css";

/** FAMILY-06: the Family place's views, named in the header (the page's own segmented control switches them). */
const FAMILY_VIEW_KEY: Record<string, string> = { inbox: "nav.view.family.inbox", weeks: "nav.view.family.weeks", board: "nav.view.family.board" };

/**
 * The words of the phone header's eyebrow: the place, then the view it shows (A-System §3,
 * AB-Phone: "NOW › TODAY", "MY CHILD › PORTRAIT"). Care reads its short name alone ("CARE",
 * AB-Care-Phone); a place with one view reads its name alone. Exported for the static test.
 */
export function placeEyebrowParts(
  tab: ActiveTab,
  query: URLSearchParams,
  t: (key: string, vars?: Record<string, string | number>) => string,
  uiLang: string,
  childFirstName: string,
): { place: string; view: string | null } {
  const home = homeIdForTab(tab);
  // C2-03 / C3-02: the place name in DS-Words ("Care" / "טיפול ומלווים"); bare "טיפול" reads as treatment.
  if (home === "care" && tab !== "safety") return { place: t("nav.eyebrow.care"), view: null };
  const place = pillRowHomeName(tab, uiLang, t);
  if (home === "family") {
    // The page opens on its Inbox when ?view= is absent or unknown (familyPlanViewOf), so the eyebrow names that view.
    const key = FAMILY_VIEW_KEY[query.get("view") ?? "inbox"] ?? FAMILY_VIEW_KEY.inbox;
    return { place, view: key ? t(key) : null };
  }
  const row = pillRowFor(sectionForTab(tab), tab);
  if (row.length < 2) return { place, view: null };
  const lit = litPillFor(tab);
  const item = row.find((it) => it.tab === lit);
  return { place, view: item ? pillLabel(item, t, uiLang, childFirstName) : null };
}

/**
 * SHELL-06 (A-System §3 callout 1, AB-Phone): the phone header row is the scope chip, the
 * place › view eyebrow and the round Kids Studio button. No pill row under it: the eyebrow
 * itself opens the place's views (a small popover holding the one tablist), so a view is one
 * tap from the header and the row costs no height.
 */
export default function PlaceEyebrow() {
  const { activeTab, childProfile } = useArbor();
  const { t, uiLang } = useLanguage();
  const query = useHashQuery();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const childFirstName = childProfile.name?.trim().split(/\s+/)[0] ?? "";
  const { place, view } = placeEyebrowParts(activeTab, query, t, uiLang, childFirstName);
  const switchable = pillRowFor(sectionForTab(activeTab), activeTab).length > 1;

  // A view change, or another place, closes the popover.
  useEffect(() => { setOpen(false); }, [activeTab]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); buttonRef.current?.focus(); } };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", key); };
  }, [open]);

  const words = (
    <>
      <span data-eyebrow-place>{place}</span>
      {view && <><span aria-hidden="true" className="place-eyebrow-sep">›</span><span data-eyebrow-view>{view}</span></>}
    </>
  );

  if (!switchable) {
    return <span className="eyebrow strip-place place-eyebrow" data-testid="strip-place" dir="auto">{words}</span>;
  }
  return (
    <div ref={wrapRef} className="place-eyebrow-wrap">
      <button
        ref={buttonRef}
        type="button"
        className="eyebrow strip-place place-eyebrow is-button"
        data-testid="strip-place"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t("nav.views.current", { place, view: view ?? "" })}
        onClick={() => setOpen((o) => !o)}
        dir="auto"
      >
        {words}
        <Icon name="expand_more" size={18} className="place-eyebrow-chev" />
      </button>
      {open && (
        <div id={menuId} role="group" aria-label={t("nav.views.aria", { place })} className="ds place-views-pop" data-testid="place-views">
          <PillTabs where="menu" />
        </div>
      )}
    </div>
  );
}
