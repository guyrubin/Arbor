import React from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { ArborMark } from "../ui/ArborMark";
import { PlaceIcon } from "../ui/PlaceIcon";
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
 *   1. the brand mark (the 40 px mark; polish 2 Dec);
 *   2. the FIVE places in the one order every screen draws them: Now · Family · My child ·
 *      Together · For you (lib/companionPlaces). The current one is the white tile;
 *   3. a divider, then Care — its own entry, smaller, scoped to one child, never mixed into
 *      a place;
 *   4. Safety, pinned to the foot of the rail on every screen, in its warning ink.
 * The identity chip left the rail for the band (the scope chip, above every title); the
 * Menu toggle and its rows are gone (For you is a place; Care is the row below the divider;
 * Pause Arbor sits in the scope chip's menu). Talk is the Arbor Line at the foot (H03), so the
 * rail carries no ask button. Kids Studio is the band's button, top right.
 *
 * SHELL-09: every entry draws the Arbor line set (PlaceIcon, 1.9 stroke): rings for My child,
 * one leaf for For you, the held leaf for Care, the shield for Safety.
 * SHELL-11 (DS-Spec §4, 768 px): from md the rail shows as icons only (the name is visually
 * hidden and appears beside the icon on hover and keyboard focus); from lg the names show
 * under the icons. Below md the phone's five tabs take its place.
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
    /* OBJ-SHELL-03 / R16 — the seam between the rail and the content column is the logical
       inline-end side, never a physical right one (it follows dir="rtl" for free);
       `data-arbor-seam` stamps the node the rendered acceptance measures.
       Polish 2 Dec (AB-Now-D, A-System §2): the rail is 100 px of icon tiles — the mark, then
       each place as its glyph over its name (11/600), the current one the white tile; Care
       smaller below a 32 px divider; Safety at the foot in its warning ink. The detail lines
       left the rail (each place's name carries it; its title attribute keeps the words). */
    <aside
      data-chrome="sidebar"
      data-testid="app-sidebar"
      data-arbor-seam="inline-end"
      className="shell-rail hidden md:flex flex-col items-center gap-1.5 h-full min-h-0 sticky top-0 overflow-y-auto"
      style={{ borderInlineEnd: "1px solid var(--arbor-rule)" }}
    >
      {/* 1 · the brand mark. CR-21: never a second <h1>; the name is the mark's label. */}
      <p className="rail-mark"><ArborMark size={40} /></p>

      {/* 2 · the five places; 3 · Care below the divider. */}
      <nav aria-label={t("elev.sidebar.nav.aria")} className="flex flex-col items-center gap-1.5">
        {COMPANION_PLACES.map(place => {
          const active = !onSafety && lit.kind === "place" && lit.place.id === place.id;
          return <button key={place.id} type="button" data-home={place.id} onClick={() => go(place.tab)} aria-current={active ? "page" : undefined}
            title={he ? place.detailHe : place.detailEn}
            className={`rail-place min-h-11${active ? " is-on" : ""}`}>
            <PlaceIcon name={place.glyph} size={20} />
            <span className="rail-name">{he ? place.he : place.en}</span>
          </button>;
        })}
        <span role="separator" aria-orientation="horizontal" data-testid="rail-divider" className="rail-divider" />
        <button type="button" data-home="care" data-testid="sidebar-care" onClick={() => go(CARE_DOOR.tab)} aria-current={careLit ? "page" : undefined}
          aria-label={he ? CARE_DOOR.he : CARE_DOOR.en} title={he ? CARE_DOOR.he : CARE_DOOR.en}
          className={`rail-place rail-care min-h-11${careLit ? " is-on" : ""}`}>
          <PlaceIcon name={CARE_DOOR.glyph} size={20} />
          <span className="rail-name">{he ? CARE_SHORT.he : CARE_SHORT.en}</span>
        </button>
      </nav>

      {/* 4 · Safety, pinned to the foot of the rail on every screen (IA-01: one tap reaches
          a human). Its warning ink is the rail's, never a verdict about a child. */}
      <button
        type="button"
        data-testid="sidebar-safety"
        onClick={() => go("safety")}
        aria-current={onSafety ? "page" : undefined}
        aria-label={t("nav.tab.safety")}
        className={`rail-place rail-safety min-h-11${onSafety ? " is-on" : ""}`}
      >
        <PlaceIcon name="safety" size={20} />
        <span className="rail-name">{t("companion.rail.safety")}</span>
      </button>
    </aside>
  );
}
