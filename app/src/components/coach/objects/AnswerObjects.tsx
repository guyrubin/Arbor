import React, { useMemo } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useObservations } from "../../../hooks/useObservations";
import { learnCardById } from "../../../learn/learnCards";
import { routinesForAge } from "../../../lib/routines";
import { programName } from "../../../content/programs/index";
import { AREA_DEFINITION } from "../../../content/areaContent";
import { isDomainId, type DomainId } from "../../../lib/domains/registry";
import { en as DOMAIN_EN, he as DOMAIN_HE } from "../../../lib/i18nElevation/domains";
import { ageMonthsOf } from "../../../lib/age/forChild";
import { MAX_SELECTIONS, normalizeAnswerObjects, type AnswerObjectKind, type AnswerObjectRef } from "../../../ai/approvedSelector";
import { areaRecord } from "../../areas/AreaPage";
import { markReadEntry } from "../../companion/routineWhy";
import Icon from "../../ui/Icon";
import { askAboutHref } from "./askAbout";
import { answerObjectsCopy, type ObjectLang } from "./answerObjectsCopy";
import "./answerObjects.css";

/* ════════════════════════════════════════════════════════════════════════════
   V15 AI-02 — native typed objects in a coach answer.

   The server returns bare { kind, id } refs it selected from the turn's
   approved catalog (ai/approvedSelector). This renderer trusts none of it:
   each ref is normalized again and resolved against the app's OWN registries
   (live Learn read, age-offered routine, program catalogue, domain registry);
   a miss renders nothing. Title, one-line "what it is", state and link are
   all app-built. Read-only: opening is navigation, so no approval is asked —
   a write (start a routine, add to today) stays with its owner page and the
   proposal tray.
   ════════════════════════════════════════════════════════════════════════════ */

const KIND_ICON: Record<AnswerObjectKind, string> = { learn: "menu_book", routine: "checklist", program: "flag", area: "interests" };

export interface ResolvedObject {
  key: string;
  kind: AnswerObjectKind;
  id: string;
  icon: string;
  kindLabel: string;
  title: string;
  what: string;
  /** null = the state is resolved later (an area's count). */
  state: string | null;
  href: string;
  area?: DomainId;
}

export interface ResolveContext {
  lang: ObjectLang;
  now?: Date;
  ageMonths: number | null;
  savedLearnIds?: readonly string[];
  learnReadIds?: readonly string[];
  activeProgram?: { id: string; week: number } | null;
}

/** One ref → the app's own object, or null (unknown, withdrawn, not offered at this age, not the active program). */
export function resolveAnswerObject(ref: AnswerObjectRef, ctx: ResolveContext): ResolvedObject | null {
  const c = answerObjectsCopy(ctx.lang);
  const base = { key: `${ref.kind}.${ref.id}`, kind: ref.kind, id: ref.id, icon: KIND_ICON[ref.kind], kindLabel: c.kind[ref.kind] };
  const href = askAboutHref(ref);
  if (!href) return null;
  switch (ref.kind) {
    case "learn": {
      const card = learnCardById(ref.id, ctx.now);
      if (!card) return null;
      const state = ctx.savedLearnIds?.includes(card.id) ? c.learnState.saved : ctx.learnReadIds?.includes(card.id) ? c.learnState.read : c.learnState.unread;
      return { ...base, title: card.title[ctx.lang], what: `${c.learnMinutes(card.minutes)} · ${card.hook[ctx.lang]}`, state, href };
    }
    case "routine": {
      const routine = routinesForAge(ctx.ageMonths).find((r) => r.id === ref.id);
      if (!routine) return null;
      return { ...base, title: routine.title[ctx.lang], what: c.routineWhat(routine.steps.length, routine.time[ctx.lang]), state: c.routineState, href };
    }
    case "program": {
      const name = programName(ref.id);
      // Only the family's active program is ever offered; anything else is dropped.
      if (!name || ctx.activeProgram?.id !== ref.id) return null;
      return { ...base, title: name[ctx.lang], what: c.programWhat, state: c.programWeek(ctx.activeProgram.week), href };
    }
    case "area": {
      if (!isDomainId(ref.id)) return null;
      const title = (ctx.lang === "he" ? DOMAIN_HE : DOMAIN_EN)[`elev.domains.${ref.id}`] ?? ref.id;
      return { ...base, title, what: AREA_DEFINITION[ref.id][ctx.lang], state: null, href, area: ref.id };
    }
  }
}

/** Resolve a stored/received list: normalized again, unknown ids dropped. */
export function resolveAnswerObjects(raw: unknown, ctx: ResolveContext): ResolvedObject[] {
  return normalizeAnswerObjects(raw).flatMap((ref) => {
    const r = resolveAnswerObject(ref, ctx);
    return r ? [r] : [];
  }).slice(0, MAX_SELECTIONS);
}

function AreaState({ area, lang }: { area: DomainId; lang: ObjectLang }) {
  const { milestones, behaviorLogs } = useArbor();
  const observations = useObservations();
  const n = useMemo(() => areaRecord(observations, milestones, behaviorLogs ?? [], new Date())[area]?.length ?? 0, [observations, milestones, behaviorLogs, area]);
  const c = answerObjectsCopy(lang);
  return <span className="aobj-state" data-testid="answer-object-state">{n > 0 ? c.areaKept(n) : c.areaNone}</span>;
}

export default function AnswerObjects({ refs, activeProgram }: { refs: unknown; activeProgram?: { id: string; week: number } | null }) {
  const { childProfile, savedLearnIds, learnReadIds, requestLearnRead } = useArbor();
  const { uiLang } = useLanguage();
  const lang: ObjectLang = uiLang === "he" ? "he" : "en";
  const c = answerObjectsCopy(lang);
  const months = ageMonthsOf(childProfile);
  const items = useMemo(
    () => resolveAnswerObjects(refs, { lang, ageMonths: Number.isFinite(months) && months > 0 ? months : null, savedLearnIds, learnReadIds, activeProgram }),
    [refs, lang, months, savedLearnIds, learnReadIds, activeProgram],
  );
  if (!items.length) return null;
  return (
    <section className="aobj" aria-label={c.heading} data-testid="answer-objects" dir={lang === "he" ? "rtl" : "ltr"}>
      <p className="aobj-h"><Icon name="category" size={14} />{c.heading}</p>
      <ul className="aobj-list" role="list">
        {items.map((item) => (
          <li key={item.key}>
            <a className="aobj-card" href={item.href} data-testid="answer-object" data-kind={item.kind} data-object={item.key} data-area={item.area}
              aria-label={c.open(item.kindLabel, item.title)}
              onClick={item.kind === "learn" ? (e) => {
                e.preventDefault();
                requestLearnRead?.({ cardId: item.id, source: "answer-object" });
                markReadEntry(item.id);
              } : undefined}>
              <span className="aobj-tile" aria-hidden><Icon name={item.icon} size={20} /></span>
              <span className="aobj-body">
                <span className="aobj-top">
                  <span className="aobj-kind">{item.kindLabel}</span>
                  {item.state !== null ? <span className="aobj-state" data-testid="answer-object-state">{item.state}</span> : item.area ? <AreaState area={item.area} lang={lang} /> : null}
                </span>
                <span className="aobj-title" dir="auto">{item.title}</span>
                <span className="aobj-what" dir="auto">{item.what}</span>
              </span>
              <Icon name="chevron_right" size={18} className="aobj-go rtl:-scale-x-100" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Kept for lanes that want the type icon of an object kind. */
export const answerObjectIcon = (kind: AnswerObjectKind): string => KIND_ICON[kind];
