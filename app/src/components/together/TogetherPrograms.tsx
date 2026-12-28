import React, { useMemo, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { programPageModel } from "../../lib/programPage";
import type { ProgramEnrolment } from "../../lib/programs/enrolment";
import { ForYouPrograms, openProgramPage, useForYouProgram } from "../foryou/ForYouPrograms";
import { forYouCopy } from "../foryou/forYouCopy";
import "../moments/mychild.css";
import "../foryou/foryou.css";
import TogetherFrame, { type TogetherCard } from "./TogetherFrame";
import { TOGETHER_FRAME_COPY } from "./togetherFrameCopy";
import { shelfArea } from "./togetherFrameModel";
import { SHELF_ART } from "../../lib/parentArt";

/* ════════════════════════════════════════════════════════════════════════════
   H19 (Arbor 2.0, AB-Together-D) — Together › Programs (#/programs).

   The fourth Together tab. Tonight first (the shared frame), then one card per
   program the family runs: its area, the week it is on as stepping stones, the
   practice days THIS WEEK (the parent's own taps, never how the child is
   doing) and one action that opens the week on the program page. With no
   program running, the programs a family can start, each opening its page.
   Enrolling, pausing and finishing stay on the program page
   (#/development?view=program).
   ════════════════════════════════════════════════════════════════════════════ */

/** The route's declared move (surfaceContract "open-program-week"): the first card's action. */
const OPEN_PROGRAM_WEEK_MOVE = { "data-primary-move": "open-program-week" } as const;

export default function TogetherPrograms() {
  const { childProfile } = useArbor();
  const { user, firebaseEnabled, loading } = useAuth();
  if (!childProfile.id || (firebaseEnabled && (loading || !user))) return null;
  return <ScopedPrograms key={childProfile.id} />;
}

function ScopedPrograms() {
  const { childProfile, actionLoop, setActiveTab } = useArbor();
  const { uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const composition = useComposition();
  const card = TOGETHER_FRAME_COPY[lang].card;
  const state = useForYouProgram(lang);
  const rows = useChildCollection<ProgramEnrolment>(childProfile.id, "programs").items;
  const [now] = useState(() => new Date());
  const open = (program?: string) => openProgramPage(setActiveTab as never, { program, from: "programs" });

  // The program page's own model, fed the action loop, so practice days count.
  const counted = useMemo(() => state.models.map((m) => programPageModel(
    rows.filter((r) => (r as Partial<ProgramEnrolment>)?.programId === m.programId),
    { childId: childProfile.id, actionLoops: actionLoop },
    now, lang, childProfile.gender ?? null,
  ) ?? m), [state.models, rows, childProfile.id, actionLoop, now, lang, childProfile.gender]);

  const cards: TogetherCard[] = counted.length > 0
    ? counted.slice(0, 3).map((m, i) => {
      const days = m.counts.find((x) => x.id === "dose")?.value ?? 0;
      return {
        key: m.programId,
        areas: [shelfArea(m.shelf)],
        form: SHELF_ART[m.shelf],
        meta: card.weekOf(m.week, m.weeks),
        title: m.name,
        desc: m.skill,
        stones: { total: m.weeks, at: m.week, label: card.weekOf(m.week, m.weeks) },
        count: m.status === "paused" ? card.paused : card.practiceDays(days),
        action: { label: m.programId === "steady-nights" ? card.tonightsStep : card.todaysFive, onClick: () => open(m.programId), testId: "together-card-program", moveProps: i === 0 ? OPEN_PROGRAM_WEEK_MOVE : undefined },
      };
    })
    : state.startable.slice(0, 3).map((p, i) => ({
      key: p.id,
      areas: [shelfArea(p.shelf)],
      form: SHELF_ART[p.shelf],
      meta: card.weeks(p.weeks),
      title: p.name,
      desc: p.describedAs,
      count: card.notStarted,
      note: card.notStarted,
      action: { label: card.seeProgram, onClick: () => open(p.id), testId: "together-card-program", moveProps: i === 0 ? OPEN_PROGRAM_WEEK_MOVE : undefined },
    }));

  return (
    <DsRoot composition={composition} className="ds-mychild together-programs" data-testid="together-programs-screen" dir={lang === "he" ? "rtl" : "ltr"}>
      <div className="tg-stack" style={{ gap: composition === "phone" ? 12 : 16 }}>
        <TogetherFrame tab="programs" cards={cards}>
        {state.models.length > 0 && <section data-module="together-programs" aria-labelledby="tgp-all" className="stack fy-col" style={{ gap: 12 }}>
          {/* The running programs' weeks in full; with none running the cards above already offer them. */}
          <h2 className="h3" id="tgp-all">{TOGETHER_FRAME_COPY[lang].programsT}</h2>
          <ForYouPrograms state={state} copy={forYouCopy(uiLang)} composition={composition} onOpen={open} />
        </section>}
        </TogetherFrame>
      </div>
    </DsRoot>
  );
}
