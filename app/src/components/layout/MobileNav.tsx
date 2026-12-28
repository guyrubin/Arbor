import React from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { COMPANION_PLACES, homeForTab, chromeLitHome, type CompanionPlace } from "../../lib/companionPlaces";
import { PlaceIcon } from "../ui/PlaceIcon";
import { selectionHaptic } from "../../lib/native";
import AskButton from "../line/AskButton";
import "./shellChrome.css";

/**
 * H07 (Arbor 2.0, A-System §3) — the phone's five tabs: the same five places as the desktop
 * rail, in the same order (Now · Family · My child · Together · For you), icons with labels;
 * the current one is the dark pill. Never more than five.
 *
 * Gone from the bar: Talk (H03 — the Arbor Line above the tabs opens the conversation; old
 * Talk links open it too) and Menu (For you is a tab; Care, Pause Arbor and settings are in the
 * scope chip's menu, one tap from the header row; Safety is a row of that menu too and is
 * first in any urgent answer). Care and Safety routes light no tab: their Back returns to the
 * place (lib/companionPlaces backTargetFor). No tab ever carries a count (B-SHELL-26).
 *
 * SHELL-09: the tabs draw the Arbor line set (PlaceIcon). SHELL-11 (DS-Spec §4): the bar is
 * the phone's alone; from md (768 px) the icon rail takes its place and there is no bar.
 */
export default function MobileNav() {
  const { activeTab, setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const he = uiLang === "he";
  // v3 IA-03: the bar lights the route's ONE home, through the resolver the desktop rail
  // reads (chromeLitHome(homeForTab)). Talk is a panel over a page, so on #/coach the page
  // under it (Now) is lit; a door (Care) and Safety light none.
  const lit = chromeLitHome(homeForTab(activeTab));
  const go = (place: CompanionPlace) => {
    void selectionHaptic();
    setActiveTab(place.tab);
  };

  return (
    <nav aria-label={t("elev.sidebar.nav.aria")} data-chrome="phone-dock"
      /* B-DESIGN-03 (chrome): the bar is chrome glass (paper 80 % + blur 14 px);
         the content scrolling under it stays opaque. */
      className="arbor-chrome-glass phone-tabs-bar md:hidden fixed bottom-0 inset-x-0 z-40 flex"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="phone-tabs" data-testid="phone-tabs">
        {COMPANION_PLACES.map((place) => {
          // One glyph per place, from lib/companionPlaces (the rail's own source;
          // iconFamily.guard.test.ts holds both).
          const on = activeTab !== "safety" && lit.kind === "place" && lit.place.id === place.id;
          const label = he ? place.he : place.en;
          return (
            <button
              key={place.id}
              type="button"
              data-home={place.id}
              onClick={() => go(place)}
              aria-current={on ? "page" : undefined}
              className={`phone-tab min-h-[48px] min-w-0 flex-1 flex flex-col items-center justify-center gap-0.5 py-1 font-semibold text-[12px]${on ? " is-on" : ""}`}
            >
              <PlaceIcon name={place.glyph} size={20} />
              <span className="phone-tab-label">{label}</span>
            </button>
          );
        })}
      </div>
      {/* Painted home (28 Dec 2026): the Arbor Line folds into this one round button. */}
      <AskButton where="tab-bar" />
    </nav>
  );
}
