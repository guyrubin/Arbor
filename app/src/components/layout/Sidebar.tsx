import React, { useEffect, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import AccountMenu from "./AccountMenu";
import { ArborMark } from "../ui/ArborMark";
import { Icon } from "../ui/Icon";
import { requestOpenSettings } from "./settingsBus";
import { type NavBadge } from "../../lib/navigation";
import { COMPANION_PLACES, COMPANION_DOORS, MENU_DOOR_IDS, homeForTab, chromeLitHome, type CompanionHome } from "../../lib/companionPlaces";
import { requestCompanionConversation } from "../../lib/companionConversation";
import { useArborPause } from "../../lib/pauseArborStore";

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

const rowStyle = (active: boolean): React.CSSProperties => ({
  background: active ? "var(--arbor-clay-dim)" : "transparent",
  color: active ? "var(--arbor-clay-deep)" : "var(--arbor-ink)",
});

/** B-SHELL-35 — the Menu's rows in the sidebar: the doors with no place of their own (For you,
 *  the parent; Care, together), then Pause Arbor — the phone Menu sheet's rows. Exported so the
 *  open state renders in a static test. */
export function SidebarMenuRows({ lit }: { lit: CompanionHome }) {
  const { setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const he = uiLang === "he";
  const arborPause = useArborPause();
  return (
    <div id="sidebar-menu-rows" data-testid="sidebar-menu-rows" className="flex flex-col gap-0.5 ps-4">
      {MENU_DOOR_IDS.map((id) => {
        const door = COMPANION_DOORS.find((d) => d.id === id)!;
        const active = lit.kind === "door" && lit.door.id === door.id;
        return <button key={door.id} type="button" data-home={door.id} onClick={() => setActiveTab(door.tab)} aria-current={active ? "page" : undefined}
          className="w-full min-h-11 flex items-center gap-3 px-3 py-2 rounded-xl text-start text-[15px] font-semibold transition-colors"
          style={rowStyle(active)}>
          <Icon name={door.icon} size={21} chrome active={active} />{he ? door.he : door.en}
        </button>;
      })}
      <button type="button" data-testid="sidebar-pause" onClick={() => requestOpenSettings({ focus: "pause-arbor" })}
        className="w-full min-h-11 flex items-center gap-3 px-3 py-2 rounded-xl text-start text-[15px] font-semibold transition-colors"
        style={rowStyle(false)}>
        <Icon name="pause" size={21} chrome />{t(arborPause.paused ? "companion.pause.moreOn" : "companion.pause.more")}
      </button>
    </div>
  );
}

/**
 * B-SHELL-35 — the desktop sidebar, top to bottom:
 *   1. the brand mark (wordmark display 24/600);
 *   2. the ONE identity chip (picture · name · age), which opens the avatar menu
 *      (AccountMenu: the children, Add a child, Edit details, Reminders, Your plan,
 *      Your data, Settings, Sign out);
 *   3. the same four places as the phone bar (B-DESIGN-05): Now · My child · Together ·
 *      Menu. Menu opens, in place, the rows the phone's Menu sheet holds: For you, the
 *      parent · Care, together · Pause Arbor;
 *   4. "Tell Arbor or ask": an outlined ink button that opens the conversation over the
 *      current page (the Talk door; the route does not change).
 * The parent's account row, the plan line and the Kid Mode door are gone from the chrome:
 * Kid Mode opens only from Together's hand-over (Together › Play).
 */
export default function Sidebar() {
  const { activeTab, setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const he = uiLang === "he";
  // v3 IA-01: ONE active entry. A place lights itself; a door the Menu holds (For you,
  // the parent; Care, together) lights Menu, exactly as the phone bar does.
  const lit = chromeLitHome(homeForTab(activeTab));
  const [menuOpen, setMenuOpen] = useState(false);
  const menuLit = lit.kind === "door";
  // Moving to another page closes the Menu rows (they are a way somewhere, not a panel).
  useEffect(() => { setMenuOpen(false); }, [activeTab]);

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
      className="hidden lg:flex flex-col gap-5 px-4 py-6 h-full min-h-0 sticky top-0 overflow-y-auto bg-white"
      style={{ borderInlineEnd: "1px solid var(--arbor-rule)" }}
    >
      {/* 1 · the brand mark. CR-21: a <p>, never a second <h1>. Display 24/600. */}
      <div className="flex items-center gap-2.5 px-1">
        <ArborMark size={38} />
        <p className="text-[24px] font-semibold leading-none" style={{ fontFamily: "var(--font-display)", color: "var(--arbor-ink)" }}>Arbor</p>
      </div>

      {/* 2 · the identity line: the one chip, which opens the avatar menu. */}
      <div className="pb-5 -mb-1" data-testid="sidebar-identity" style={{ borderBottom: "1px solid var(--arbor-rule)" }}>
        <AccountMenu placement="sidebar" />
      </div>

      {/* 3 · the four places. */}
      <nav aria-label={t("elev.sidebar.nav.aria")} className="flex flex-col gap-1">
        {COMPANION_PLACES.map(place => {
          const active = lit.kind === "place" && lit.place.id === place.id;
          return <button key={place.id} type="button" data-home={place.id} onClick={() => setActiveTab(place.tab)} aria-current={active ? "page" : undefined}
            className="flex items-start gap-3 rounded-2xl px-3 py-3 text-start min-h-11 transition-colors"
            style={rowStyle(active)}>
            <Icon name={place.icon} size={24} chrome active={active} />
            <span><span className="block text-[15px] font-bold">{he ? place.he : place.en}</span>
              <span className="block mt-1 text-xs leading-snug" style={{ color: "var(--arbor-muted)" }}>{he ? place.detailHe : place.detailEn}</span></span>
          </button>;
        })}
        <button
          type="button"
          data-home="menu"
          data-testid="sidebar-menu"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          aria-controls="sidebar-menu-rows"
          aria-current={menuLit ? "page" : undefined}
          className="flex items-center gap-3 rounded-2xl px-3 py-3 text-start min-h-11 transition-colors"
          style={rowStyle(menuLit)}
        >
          <Icon name="menu" size={24} chrome active={menuLit} />
          <span className="text-[15px] font-bold flex-1">{t("nav.short.menu")}</span>
          <Icon name="expand_more" size={18} chrome style={{ transition: "transform 150ms ease", transform: menuOpen ? "rotate(180deg)" : "rotate(0deg)" }} />
        </button>
        {/* The phone Menu sheet's rows (MENU_DOOR_IDS, then Pause Arbor), in place under Menu.
            Talk is not here: it is the ask button below. */}
        {menuOpen && <SidebarMenuRows lit={lit} />}
      </nav>

      {/* 4 · "Tell Arbor or ask": outlined ink. It opens the conversation over the current
          page through the shared seam; the route does not change (critic ruling 10). */}
      <div className="mt-auto pt-2">
        <button
          type="button"
          data-testid="sidebar-ask"
          onClick={() => requestCompanionConversation({ source: "sidebar" })}
          aria-haspopup="dialog"
          className="w-full min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl text-[15px] font-semibold transition-colors"
          style={{ color: "var(--arbor-ink)", border: "1.5px solid var(--arbor-ink)", background: "transparent" }}
        >
          <Icon name="forum" size={21} chrome />
          {t("nav.tellOrAsk")}
        </button>
      </div>
    </aside>
  );
}
