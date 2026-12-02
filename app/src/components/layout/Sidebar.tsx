import React from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { ArborMark } from "../ui/ArborMark";
import { Icon } from "../ui/Icon";
import { type NavBadge } from "../../lib/navigation";
import { CARE_DOOR, CARE_SHORT, COMPANION_PLACES, homeForTab, chromeLitHome } from "../../lib/companionPlaces";
import { selectionHaptic } from "../../lib/native";
import "./shellChrome.css";

/** Resolve the generalized sidebar badge to its display string from app state.
 *  Returns "" when the badge should not render.
 *
 *  B-SHELL-26: NO badges in parent mode. "Ask Arbor 103" read as 103 unread
 *  messages (it was a queue of notes to review — parent-written facts are now
 *  kept on creation and inferences are asked inline, B-AI-07), and "Growth 6"
 *  was a count with nothing new behind it. The plumbing (NavBadge, the state
 *  the callers pass) stays so a visit-due marker (Care, within 48 h) can use
 *  it; no data is deleted. */
export function badgeText(
  badge: NavBadge | undefined,
  state: { milestonesNoticed: number; plansCount: number; pendingReviewCount: number }
): string {
  void badge;
  void state;
  return "";
}

/**
 * H07 (Arbor 2.0, A-System §2) — the desktop rail, top to bottom:
 *   1. the brand mark (wordmark display 24/600);
 *   2. the FIVE places in the one order every screen draws them: Now · Family · My child ·
 *      Together · For you (lib/companionPlaces). The current one is the white tile;
 *   3. a divider, then Care — its own entry, smaller, scoped to one child, never mixed into
 *      a place;
 *   4. Safety, pinned to the foot of the rail on every screen, in its warning ink.
 * The identity chip left the rail for the band (the scope chip, above every title); the
 * Menu toggle and its rows are gone (For you is a place; Care is the row below the divider;
 * Pause Arbor sits in the scope chip's menu). Talk is the Arbor Line at the foot (H03), so the
 * rail carries no ask button. Kids Studio is the band's button, top right.
 */
export default function Sidebar() {
  const { activeTab, setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const he = uiLang === "he";
  // v3 IA-01: ONE active entry. A place lights itself; Care lights its row; Safety lights
  // its own row (never Care's, though its page sits under Care); Talk lights Now.
  const lit = chromeLitHome(homeForTab(activeTab));
  const onSafety = activeTab === "safety";
  const careLit = !onSafety && lit.kind === "door" && lit.door.id === CARE_DOOR.id;
  const go = (tab: typeof activeTab) => { void selectionHaptic(); setActiveTab(tab); };

  return (
    /* OBJ-SHELL-03 / R16 — the seam between the sidebar and the content column
       is the logical inline-end border, never a physical right one: under
       `dir="rtl"` the sidebar moves to the right of the viewport, so a physical
       right border draws against the window edge and the seam the parent
       actually reads — the one against the content — disappears. The logical
       property follows the direction for free. `data-arbor-seam` stamps the
       node the rendered acceptance measures. */
    <aside
      data-chrome="sidebar"
      data-testid="app-sidebar"
      data-arbor-seam="inline-end"
      className="shell-rail hidden lg:flex flex-col gap-5 px-4 py-6 h-full min-h-0 sticky top-0 overflow-y-auto"
      style={{ borderInlineEnd: "1px solid var(--arbor-rule)" }}
    >
      {/* 1 · the brand mark. CR-21: a <p>, never a second <h1>. Display 24/600. */}
      <div className="flex items-center gap-2.5 px-1">
        <ArborMark size={38} />
        <p className="text-[24px] font-semibold leading-none" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>Arbor</p>
      </div>

      {/* 2 · the five places; 3 · Care below the divider. */}
      <nav aria-label={t("elev.sidebar.nav.aria")} className="flex flex-col gap-1">
        {COMPANION_PLACES.map(place => {
          const active = !onSafety && lit.kind === "place" && lit.place.id === place.id;
          return <button key={place.id} type="button" data-home={place.id} onClick={() => go(place.tab)} aria-current={active ? "page" : undefined}
            className={`rail-place flex items-start gap-3 rounded-2xl px-3 py-2.5 text-start min-h-11${active ? " is-on" : ""}`}>
            <Icon name={place.icon} size={24} chrome active={active} />
            <span><span className="block text-[15px] font-bold">{he ? place.he : place.en}</span>
              <span className="rail-detail block mt-0.5 text-xs leading-snug">{he ? place.detailHe : place.detailEn}</span></span>
          </button>;
        })}
        <span role="separator" aria-orientation="horizontal" data-testid="rail-divider" className="rail-divider" />
        <button type="button" data-home="care" data-testid="sidebar-care" onClick={() => go(CARE_DOOR.tab)} aria-current={careLit ? "page" : undefined}
          aria-label={he ? CARE_DOOR.he : CARE_DOOR.en}
          className={`rail-care flex items-center gap-3 rounded-2xl px-3 py-2 text-start text-[14px] font-semibold min-h-11${careLit ? " is-on" : ""}`}>
          <Icon name={CARE_DOOR.icon} size={20} chrome active={careLit} />
          {he ? CARE_SHORT.he : CARE_SHORT.en}
        </button>
      </nav>

      {/* 4 · Safety, pinned to the foot of the rail on every screen (IA-01: one tap reaches
          a human). Its warning ink is the rail's, never a verdict about a child. */}
      <div className="mt-auto pt-2">
        <button
          type="button"
          data-testid="sidebar-safety"
          onClick={() => go("safety")}
          aria-current={onSafety ? "page" : undefined}
          className={`rail-safety w-full min-h-11 flex items-center gap-3 px-3 py-2.5 rounded-2xl text-start text-[15px] font-bold${onSafety ? " is-on" : ""}`}
        >
          <Icon name="support" size={21} chrome active={onSafety} />
          {t("nav.tab.safety")}
        </button>
      </div>
    </aside>
  );
}
