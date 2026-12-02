import React from "react";
import TopbarSearch from "../search/TopbarSearch";
import SafetyRing from "./SafetyRing"; // IA-01: canon Safety life-ring — first control in the band
import OfflineChip from "../ui/OfflineChip"; // W0.6: renders only while offline
import { useLanguage } from "../../context/LanguageContext";
import KidsStudioButton from "./KidsStudioButton"; // H13: Kids Studio, top right of every adult screen

/**
 * Desktop topbar — the lean control band (lg+). Hidden below lg, where the
 * phone strip (identity chip · Safety · Search) and the bottom bar cover the
 * same jobs.
 *
 * B-SHELL-35: the band holds only the Safety ring, the offline chip and the
 * search field. The home's title and its breadcrumb left: the page's own H1
 * says where you are, and the sidebar lights the place. The child chip lives
 * once, in the sidebar (B-SHELL-38), and Kid Mode opens only from Together's
 * hand-over — the band carries no Kid Mode pill. Talk with Arbor is the
 * sidebar's "Tell Arbor or ask"; the language switch lives in Settings only.
 * All tokens are sourced from index.css; no raw hex.
 */
export default function Topbar() {
  const { t } = useLanguage();
  return (
    <header
      data-chrome="topbar"
      /* B-DESIGN-03 (chrome): the sticky band takes the chrome glass — paper
         80 % + blur 14 px (index.css .arbor-chrome-glass); content stays opaque. */
      /* The glass establishes a stacking context. Lift that context above the
         later scrolling main, so search results remain visible and clickable;
         keep it below modal sheets (50) and the skip link (80). */
      className="arbor-chrome-glass relative z-30 hidden lg:flex items-center justify-end gap-4 px-5 xl:px-7 flex-none min-w-0"
      style={{
        // v3 F-SHELL-2: the 64 px band (index.css --shell-topbar-h mirrors it).
        height: "64px",
        borderBottom: "1px solid var(--arbor-rule)",
      }}
      aria-label={t("aria.applicationTopbar")}
    >
      {/* The control band: Safety → offline → search, at the inline end. */}
      <div className="flex min-w-0 shrink items-center gap-2.5">
        {/* IA-01: Safety life-ring — FIRST in the band, always reachable in one
            tap (surfaceContract `safety`: "one tap reaches a human"). Fixed
            size; never the control that gives up width. */}
        <div className="flex-shrink-0">
          <SafetyRing />
        </div>
        {/* W0.6: subtle offline chip — self-hides while online, RTL-safe. It
            clips rather than shoving the search field. */}
        <div className="min-w-0 overflow-hidden" style={{ flex: "0 1 auto" }}>
          <OfflineChip />
        </div>
        {/* Search gives up width first, down to a floor that is still a 44px
            tap target (Ctrl/Cmd+K remains the full-modal path). No
            `overflow: hidden` here, or it would clip the results overlay. */}
        <div
          className="hidden lg:block"
          style={{ flex: "0 1 360px", minInlineSize: "2.75rem" }}
        >
          <TopbarSearch />
        </div>
        {/* H13: the Kids Studio button, the band's last control — top right in
            English, mirrored to the top left in Hebrew. It opens the one sheet. */}
        <div className="flex-shrink-0">
          <KidsStudioButton variant="label" source="topbar" />
        </div>
      </div>
    </header>
  );
}
