/** H11 (Arbor 2.0) step 3 on the tap path: the portrait's first day. Three
 * things to notice this week, each a pencil leaf from the milestone catalogue
 * for this age (lib/onboardingFirstAnswer firstNoticePicks → the shared
 * NoticeNext selector). Pencil until the parent sees it; nothing is written
 * here, nothing is tested and nothing is scored. The receipt names what the
 * first answer kept, with Undo. "Done for today" completes the first run.
 *
 * JOURNEY-03 (AB-Onboard step 3, "Never an empty picture"): "{name}'s portrait
 * · day 1" heads a read-only portrait drawn with My child's ring geometry
 * (portrait/portraitRings: the same ring, the same areas clockwise from the top,
 * never mirrored), the child's name in the hub and the three things as dashed
 * pencil leaves in their own areas. Nothing on it is a button, a count or a
 * verdict: it is the picture the leaves will fill. */
import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import { domainName } from "../../lib/domains/registry";
import { milestoneText } from "../../lib/milestoneData";
import type { FirstNoticePick } from "../../lib/onboardingFirstAnswer";
import type { FirstRunState } from "../../lib/onboardingFirstRun";
import { PencilChip } from "../../design/primitives";
import { Icon } from "../ui/Icon";
import { LEAF_PATH, RING, areaAngle, ringPoint } from "../companion/portrait/portraitRings";

/** The day-one portrait: the ring, the name in its hub, one pencil leaf per pick in its area. */
export function PortraitDayOne({ name, picks, label }: { name: string; picks: readonly FirstNoticePick[]; label: string }) {
  const mid = (RING.inner + RING.outer) / 2 + 20;
  // The name fits the hub: the display face shrinks for a long name.
  const size = Math.max(26, Math.min(54, Math.floor(300 / Math.max(4, name.length))));
  return <figure className="first-run-portrait" data-testid="onboarding-portrait" dir="ltr">
    <svg viewBox="0 0 600 600" role="img" aria-label={label} focusable="false">
      <circle cx={RING.cx} cy={RING.cy} r={RING.outer + 4} fill="var(--arbor-paper-elevated)" stroke="var(--arbor-outline)" strokeWidth={3} />
      <circle cx={RING.cx} cy={RING.cy} r={RING.outer - 86} fill="none" stroke="var(--arbor-rule)" strokeWidth={2} />
      <g fill="var(--arbor-paper-elevated)" stroke="var(--arbor-pencil)" strokeWidth={2} strokeDasharray="4 3" data-testid="onboarding-portrait-leaves">
        {picks.map(({ milestone, domain }) => {
          const deg = areaAngle(domain);
          const [x, y] = ringPoint(mid, deg);
          return <path key={milestone.id} d={LEAF_PATH} data-domain={domain}
            transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(deg + 90).toFixed(1)}) scale(2.6)`} />;
        })}
      </g>
      <circle cx={RING.cx} cy={RING.cy} r={RING.inner - 8} fill="var(--arbor-k-moment-w)" />
      <text x={RING.cx} y={RING.cy + size * 0.34} textAnchor="middle" className="first-run-portrait-name" style={{ fontSize: size }}
        direction={/[֐-׿]/.test(name) ? "rtl" : "ltr"}>{name}</text>
    </svg>
  </figure>;
}

export function StepNotice({ state, picks, receipt, onUndo, onDone, ready, extra }: {
  state: FirstRunState; picks: readonly FirstNoticePick[];
  /** What the first answer kept, said plainly ("Kept · Calm morning, ready on Now"). */
  receipt: string;
  /** Present while the keep can still be undone. */
  onUndo?: () => void;
  onDone: () => void;
  ready: boolean;
  /** JOURNEY-12: what the first screen deferred (languages at home), above the button. */
  extra?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const name = state.name.trim();
  return <section className="first-run-step" data-testid="onboarding-notice">
    <p className="first-run-receipt" role="status" data-testid="onboarding-kept-receipt">
      <Icon name={state.worry.kept === "none" ? "bookmark" : "check_circle"} size={18} /><span>{receipt}</span>
      {onUndo && <button type="button" className="first-run-link" onClick={onUndo} disabled={state.busy} data-testid="onboarding-kept-undo">{t("ob.kept.undo")}</button>}
    </p>
    <p className="first-run-kicker" data-testid="onboarding-portrait-eyebrow">{t("ob.notice.portrait", { name })}</p>
    <PortraitDayOne name={name} picks={picks} label={t("ob.notice.portraitAria", { name, n: picks.length })} />
    <h1 className="first-run-hd first-run-notice-title" data-tone="going">{t("ob.notice.title")}</h1>
    <p className="first-run-hint">{t("ob.notice.sub", { name })}</p>
    {picks.length > 0 ? <ul className="first-run-leaves" data-testid="onboarding-notice-leaves">
      {picks.map(({ milestone, domain }) => <li key={milestone.id} data-milestone={milestone.id} data-domain={domain}>
        <span className="first-run-leaf-glyph" aria-hidden="true"><svg viewBox="-13 -13 26 26" width="24" height="24"><path d={LEAF_PATH} /></svg></span>
        <span className="first-run-leaf-body">
          <span className="first-run-leaf-title" dir="auto">{milestoneText(milestone, "title", t)}</span>
          <PencilChip>{t("ob.notice.pencil", { area: domainName(domain, t) })}</PencilChip>
        </span>
      </li>)}
    </ul> : <p className="first-run-hint">{t("ob.notice.none", { name })}</p>}
    {extra}
    <div className="first-run-footer"><button type="button" className="first-run-primary" onClick={onDone} disabled={state.busy || !ready} aria-busy={state.busy}>
      {state.busy ? t("ob.settingUp") : t("ob.notice.done")}
    </button></div>
  </section>;
}
