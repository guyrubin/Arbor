/** H11 (Arbor 2.0) step 3 on the tap path: the portrait's first day. Three
 * things to notice this week, each a pencil leaf from the milestone catalogue
 * for this age (lib/onboardingFirstAnswer firstNoticePicks → the shared
 * NoticeNext selector). Pencil until the parent sees it; nothing is written
 * here, nothing is tested and nothing is scored. The receipt names what the
 * first answer kept, with Undo. "Done for today" completes the first run. */
import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import { domainName } from "../../lib/domains/registry";
import { DOMAIN_ICONS } from "../../lib/domains/icons";
import { milestoneText } from "../../lib/milestoneData";
import type { FirstNoticePick } from "../../lib/onboardingFirstAnswer";
import type { FirstRunState } from "../../lib/onboardingFirstRun";
import { PencilChip } from "../../design/primitives";
import { Icon } from "../ui/Icon";

export function StepNotice({ state, picks, receipt, onUndo, onDone, ready }: {
  state: FirstRunState; picks: readonly FirstNoticePick[];
  /** What the first answer kept, said plainly ("Kept · Calm morning, ready on Now"). */
  receipt: string;
  /** Present while the keep can still be undone. */
  onUndo?: () => void;
  onDone: () => void;
  ready: boolean;
}) {
  const { t } = useLanguage();
  const name = state.name.trim();
  return <section className="first-run-step" data-testid="onboarding-notice">
    <p className="first-run-receipt" role="status" data-testid="onboarding-kept-receipt">
      <Icon name={state.worry.kept === "none" ? "bookmark" : "check_circle"} size={18} /><span>{receipt}</span>
      {onUndo && <button type="button" className="first-run-link" onClick={onUndo} disabled={state.busy} data-testid="onboarding-kept-undo">{t("ob.kept.undo")}</button>}
    </p>
    <h1>{t("ob.notice.title")}</h1>
    <p className="first-run-hint">{t("ob.notice.sub", { name })}</p>
    {picks.length > 0 ? <ul className="first-run-leaves" data-testid="onboarding-notice-leaves">
      {picks.map(({ milestone, domain }) => <li key={milestone.id} data-milestone={milestone.id} data-domain={domain}>
        <span className="first-run-leaf-glyph" aria-hidden="true"><Icon name={DOMAIN_ICONS[domain]} size={18} /></span>
        <span className="first-run-leaf-body">
          <span className="first-run-leaf-title" dir="auto">{milestoneText(milestone, "title", t)}</span>
          <PencilChip>{t("ob.notice.pencil", { area: domainName(domain, t) })}</PencilChip>
        </span>
      </li>)}
    </ul> : <p className="first-run-hint">{t("ob.notice.none", { name })}</p>}
    <div className="first-run-footer"><button type="button" className="first-run-primary" onClick={onDone} disabled={state.busy || !ready} aria-busy={state.busy}>
      {state.busy ? t("ob.settingUp") : t("ob.notice.done")}
    </button></div>
  </section>;
}
