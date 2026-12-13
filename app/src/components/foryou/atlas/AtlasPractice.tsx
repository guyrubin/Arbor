import React, { useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useChildCollection } from "../../../hooks/useChildCollection";
import { readTodayPin, writeTodayPin } from "../../../lib/practice/todayPin";
import { requestPracticeGuide } from "../../../lib/practice/guideRequest";
import { dayKey } from "../../../practice/signals";
import { Icon } from "../../ui/Icon";
import { handoffCopy } from "./atlasHandoffCopy";
import { relatedPractice } from "./atlasPractice";

type Props = {
  cardId: string;
  disabled: boolean;
  lang: "en" | "he";
  now: Date;
  slash: (text: string) => string;
  onOpen: () => void;
};

export function AtlasPractice({ cardId, disabled, lang, now, slash, onOpen }: Props) {
  const { childProfile, milestones, milestonesConfirmed, actionLoop, actionLoopConfirmed, practiceInputsCurrent } = useArbor();
  const programs = useChildCollection<{ id: string }>(childProfile.id, "programs", { trackConfirmation: true });
  const [failed, setFailed] = useState(false);
  const c = handoffCopy[lang];
  const eligible = (at: Date) => {
    if (!programs.confirmed || !actionLoopConfirmed || !milestonesConfirmed) return;
    const practice = relatedPractice(cardId, childProfile, milestones, actionLoop, programs.items, at);
    const pin = readTodayPin(childProfile.id, at);
    if (!pin || pin === practice?.id) return practice;
  };
  const practice = eligible(now);
  if (!practice) return null;
  const open = () => {
    const at = new Date();
    if (dayKey(at) !== dayKey(now) || !practiceInputsCurrent() || !programs.isCurrent() || eligible(at)?.id !== practice.id
      || !writeTodayPin(childProfile.id, practice.id, at)) {
      setFailed(true);
      return;
    }
    requestPracticeGuide(childProfile.id, practice.id, at);
    onOpen();
  };
  return (
    <div className="atl-linked-practice">
      <h3 className="atl-hd"><i />{c.practice}</h3>
      <p dir="auto" className="atl-p">{slash(practice.do[lang])}</p>
      <button type="button" className="atl-btn soft" data-atlas-key="act:practice" data-testid="atlas-open-practice"
        disabled={disabled} aria-describedby="atl-pin-hint" onClick={open}>
        <Icon name="play_arrow" size={18} />{c.pin}
      </button>
      <p className="atl-small" id="atl-pin-hint">{c.pinNote}</p>
      {failed && <p className="atl-note" role="status">{c.pinFailed}</p>}
    </div>
  );
}
