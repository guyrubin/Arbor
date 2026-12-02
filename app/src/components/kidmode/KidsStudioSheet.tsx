import React, { useEffect, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { kidModeOpenFor } from "../../lib/age/playGate";
import { formatChildAge } from "../../lib/age/format";
import { genderedKey } from "../../lib/today/fromRecord";
import { KIDS_STUDIO_OPEN_EVENT, type KidsStudioRequest } from "../../lib/kidsStudioBus";
import { isKidModeActive } from "../../lib/kidModeGate";
import { trackPracticeStudioOpen } from "../../lib/kpiEvents";
import { requestOpenSettings } from "../layout/settingsBus";
import { TOGETHER_COPY } from "../together/togetherCopy";
import { useKidModeEntry } from "./useKidModeEntry";
import { readParentPin } from "./parentGate";
// The child's own hero (Sprout until there is one): a kid surface never shows an initials disc.
import { HeroAvatar } from "../ui/HeroAvatar";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import type { ChildProfile } from "../../types";
import "./kidsStudioSheet.css";

type T = (key: string, vars?: Record<string, string | number>) => string;

/**
 * H13 (Arbor 2.0, KS-Studio §1) — the ONE Kids Studio sheet. Both doors open it: the
 * Kids Studio button at the top right of every adult screen, and Together › Play's
 * "Start playing" (the second door). Until H24 lands (who plays, which worlds, how
 * long — G-CLIN/G-PRIV/D7) it holds exactly the existing hand-over for the ACTIVE
 * child: her picture and age, one filled "Start playing", "Set a PIN" when none is set,
 * and the grown-up gate line. Under three there is no Start button: the gendered
 * "From 3, {name} can play on her own" line (B-PLAY-24) stands in its place.
 *
 * No time picker, worlds list or "microphone off" line here: those are H24's and are
 * not claimed before D7 is verified across the worlds. Exported so the body renders in
 * a static test.
 */
export function KidsStudioSheetBody({
  child,
  t,
  lang,
  pinSet,
  onStart,
  onSetPin,
  step,
}: {
  child: ChildProfile;
  t: T;
  lang: "en" | "he";
  pinSet: boolean;
  onStart: () => void;
  onSetPin: () => void;
  step?: React.ReactNode;
}) {
  const copy = TOGETHER_COPY[lang];
  const name = child.name?.trim().split(/\s+/)[0] || t("companion.together-view.your-child");
  const age = formatChildAge(child, t);
  const available = kidModeOpenFor(child);
  return (
    <div className="ks-sheet" data-testid="kids-studio-sheet" dir={lang === "he" ? "rtl" : "ltr"}>
      <div className="ks-who" data-testid="kids-studio-who">
        <HeroAvatar size={48} decorative animate={false} badge={false} />
        <div className="ks-who-text">
          <span className="ks-who-label">{t("kidsStudio.sheet.who")}</span>
          <bdi dir="auto" className="ks-who-name">{age ? `${name}, ${age}` : name}</bdi>
        </div>
      </div>
      {available ? (
        <>
          <p className="ks-line">{pinSet ? t("companion.together-view.you-choose-when-to-enter-play-your-pin-pro") : t("companion.together-view.play-opens-in-the-child-area-set-a-pin-to")}</p>
          <div className="ks-actions">
            <button type="button" className="ks-start" data-testid="kids-studio-start" onClick={onStart}>
              <Icon name="play_arrow" size={20} />{t("companion.together-view.start-playing")}
            </button>
            {!pinSet && (
              <button type="button" className="ks-pin" data-testid="kids-studio-pin" onClick={onSetPin}>
                <Icon name="lock" size={18} />{t("companion.together-view.set-a-pin")}
              </button>
            )}
          </div>
          {step}
          <div className="ks-gate" data-testid="kids-studio-gate">
            <span className="ks-gate-icon" aria-hidden="true"><Icon name="lock" size={18} /></span>
            <span className="ks-gate-text"><b>{copy.gateTitle}</b><span>{copy.gateSub}</span></span>
          </div>
        </>
      ) : (
        <p className="ks-line" data-testid="kids-studio-from-three" dir="auto">{t(genderedKey("elev.ages.practice.fromThree", child.gender), { name })}</p>
      )}
    </div>
  );
}

/** The sheet for the active child. Keyed on the child by its host, so a child switch closes it. */
export function KidsStudioSheet({ open, onClose, source }: { open: boolean; onClose: () => void; source: KidsStudioRequest["source"] }) {
  const { childProfile } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  // The hand-over closes the sheet just before Kid Mode opens (never before the
  // hero-first step, which renders inside it: useKidModeEntry's contract).
  const { request, step } = useKidModeEntry(onClose);
  const Surface = useCompactSurface() ? Sheet : Modal;
  return (
    <Surface open={open} onClose={onClose} title={t("kidsStudio.sheet.title")}>
      <KidsStudioSheetBody
        child={childProfile}
        t={t}
        lang={lang}
        pinSet={Boolean(readParentPin())}
        onStart={() => { trackPracticeStudioOpen("kidmode", source === "together" ? "hero" : "kids-studio"); request(); }}
        onSetPin={() => { onClose(); requestOpenSettings({ focus: "pin" }); }}
        step={step}
      />
    </Surface>
  );
}

/**
 * The sheet's only host: Shell mounts it once (never while Kid Mode is open) and it
 * listens on the Kids Studio bus. A child switch or Kid Mode engaging closes it.
 */
export default function KidsStudioSheetHost() {
  const { childProfile } = useArbor();
  const [state, setState] = useState<{ childId: string; source: KidsStudioRequest["source"] } | null>(null);
  useEffect(() => {
    const open = (event: Event) => {
      if (isKidModeActive()) return;
      const source = (event as CustomEvent<KidsStudioRequest>).detail?.source ?? "topbar";
      setState({ childId: childProfile.id, source });
    };
    window.addEventListener(KIDS_STUDIO_OPEN_EVENT, open);
    return () => window.removeEventListener(KIDS_STUDIO_OPEN_EVENT, open);
  }, [childProfile.id]);
  const shown = state !== null && state.childId === childProfile.id;
  if (!shown) return null;
  return <KidsStudioSheet key={childProfile.id} open onClose={() => setState(null)} source={state.source} />;
}
