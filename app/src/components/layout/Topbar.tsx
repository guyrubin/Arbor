import React from "react";
import OfflineChip from "../ui/OfflineChip"; // W0.6: renders only while offline
import AccountMenu from "./AccountMenu"; // H07: the scope chip, above every title
import KidsStudioButton from "./KidsStudioButton"; // H13: Kids Studio, top right of every adult screen
import { useLanguage } from "../../context/LanguageContext";

/**
 * Desktop topbar — the lean control band (lg+). Hidden below lg, where the
 * phone header row (scope chip · Safety · Kids Studio) and the five tabs cover
 * the same jobs.
 *
 * H07 / H13 (Arbor 2.0, A-System §2), inline start to end:
 *   - the scope chip (AccountMenu): the screen's one marker, above every title —
 *     the child in view (the dark chip that switches the child), the family, or
 *     you. It is the one identity chip at lg (the rail no longer carries one);
 *   - the offline chip (self-hiding). Search left the band (H03): it is the
 *     Arbor Line's, at the foot of every adult screen (Ctrl/Cmd-K focuses it);
 *   - the Kids Studio button, the band's last control: top right in English,
 *     mirrored to the top left in Hebrew.
 * Safety left the band for the foot of the rail (pinned on every screen). The
 * home's title stays the page's own H1; the language switch lives in Settings.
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
         later scrolling main, so the scope menu remains visible and
         clickable; keep it below modal sheets (50) and the skip link (80). */
      className="arbor-chrome-glass relative z-30 hidden lg:flex items-center justify-between gap-4 px-5 xl:px-7 flex-none min-w-0"
      style={{
        // v3 F-SHELL-2: the 64 px band (index.css --shell-topbar-h mirrors it).
        height: "64px",
        borderBottom: "1px solid var(--arbor-rule)",
      }}
      aria-label={t("aria.applicationTopbar")}
    >
      {/* H07: the scope chip at the inline start — never the control that gives up width first. */}
      <div className="flex min-w-0 items-center" style={{ flex: "0 1 auto" }}>
        <AccountMenu placement="topbar" />
      </div>
      {/* The control band: offline → Kids Studio, at the inline end. */}
      <div className="flex min-w-0 shrink items-center gap-2.5">
        {/* W0.6: subtle offline chip — self-hides while online, RTL-safe. It
            is the control that gives up width. */}
        <div className="min-w-0 overflow-hidden" style={{ flex: "0 1 auto" }}>
          <OfflineChip />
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
