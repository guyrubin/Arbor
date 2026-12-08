import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { learnCardById } from "../../../learn/learnCards";
import { ROUTINES } from "../../../lib/routines";
import { programName } from "../../../content/programs/index";
import { SUB_AREA_NAME } from "../../../content/areaContent";
import { isDomainId, type DomainId } from "../../../lib/domains/registry";
import { en as DOMAIN_EN, he as DOMAIN_HE } from "../../../lib/i18nElevation/domains";
import { areaPageHash } from "../../../lib/areas/areaRoute";
import { routeHash } from "../../../lib/routes";
import { ROUTINE_WHY_CARD } from "../../companion/routineWhy";
import { answerObjectsCopy, type ObjectLang } from "./answerObjectsCopy";

/* ════════════════════════════════════════════════════════════════════════════
   V15 context-in — ONE shared helper for "Ask Arbor about this object".

   Usage (any lane):  const askAbout = useAskAbout();  askAbout({ kind: "routine", id: "bedtime", step: 2 });
   → opens Ask Arbor with a removable "About: Calm bedtime · step 2" chip and a
     prefilled, editable draft. Never sends; the parent edits and sends.

   The chip is display + grounding only: on send, the object's {kind, id}
   (never a record's words or id) rides to /api/chat as a candidate that the
   server re-validates into the turn's object catalog. A kept record stays on
   this device: its chip text is the draft's own words, nothing more.
   ════════════════════════════════════════════════════════════════════════════ */

export type AskAboutRef =
  | { kind: "learn"; id: string }
  | { kind: "routine"; id: string; /** 1-based current step */ step?: number }
  | { kind: "program"; id: string; week?: number }
  | { kind: "area"; id: DomainId; /** registry sub-area id, e.g. "expressive" */ sub?: string }
  | { kind: "record"; /** observation id (`<origin>:<record id>`) */ id: string; area: DomainId; /** the record's own day + words */ label: string };

/** A context the composer shows: the ref plus its resolved, localized label. */
export type AskAbout = AskAboutRef & { label: string };

const SEP = " › ";
const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/** The localized chip label, or null when the object is not a live, known one (no chip then). */
export function askAboutLabel(ref: AskAboutRef, lang: ObjectLang): string | null {
  const c = answerObjectsCopy(lang);
  switch (ref.kind) {
    case "learn": {
      const card = learnCardById(ref.id);
      return card ? card.title[lang] : null;
    }
    case "routine": {
      const r = ROUTINES.find((x) => x.id === ref.id);
      if (!r) return null;
      const step = typeof ref.step === "number" && Number.isInteger(ref.step) && ref.step > 0 && ref.step <= r.steps.length ? ` · ${c.step(ref.step)}` : "";
      return `${r.title[lang]}${step}`;
    }
    case "program": {
      const name = programName(ref.id);
      if (!name) return null;
      return typeof ref.week === "number" && ref.week > 0 ? `${name[lang]} · ${c.programWeek(ref.week)}` : name[lang];
    }
    case "area": {
      if (!isDomainId(ref.id)) return null;
      const area = (lang === "he" ? DOMAIN_HE : DOMAIN_EN)[`elev.domains.${ref.id}.short`] ?? ref.id;
      const sub = ref.sub ? SUB_AREA_NAME[ref.sub]?.[lang] : undefined;
      return sub ? `${area}${SEP}${sub}` : area;
    }
    case "record": {
      const text = typeof ref.label === "string" ? ref.label.trim() : "";
      return isDomainId(ref.area) && text ? clip(text) : null;
    }
  }
}

/** The object's canonical place (same id/context wherever it opens). A Learn read opens through requestLearnRead. */
export function askAboutHref(ref: Pick<AskAboutRef, "kind" | "id"> & { area?: string }): string | null {
  switch (ref.kind) {
    case "learn": return `#${routeHash("learn")}`;
    case "routine": return ROUTINES.some((r) => r.id === ref.id) ? `#${routeHash("practice", { routine: ref.id })}` : null;
    case "program": return programName(ref.id) ? `#${routeHash("development", { view: "program" })}` : null;
    case "area": return isDomainId(ref.id) ? `#${areaPageHash(ref.id)}` : null;
    // Mirrors AreaRecord's recordHref: the record source view.
    case "record": return isDomainId(ref.area) ? `#${routeHash("development", { area: ref.area, leaf: ref.id, from: "area" })}` : null;
  }
}

/** What the request may offer the server as object candidates (re-validated there). A record is never sent. */
export function askAboutCandidates(ref: AskAboutRef | null | undefined): { kind: "learn" | "routine" | "program" | "area"; id: string }[] {
  if (!ref) return [];
  switch (ref.kind) {
    case "learn": {
      const routine = Object.keys(ROUTINE_WHY_CARD).find((r) => ROUTINE_WHY_CARD[r] === ref.id);
      return [{ kind: "learn", id: ref.id }, ...(routine ? [{ kind: "routine" as const, id: routine }] : [])];
    }
    case "routine": {
      const why = ROUTINE_WHY_CARD[ref.id];
      return [{ kind: "routine", id: ref.id }, ...(why ? [{ kind: "learn" as const, id: why }] : [])];
    }
    case "program": return [{ kind: "program", id: ref.id }];
    case "area": return [{ kind: "area", id: ref.id }];
    case "record": return [{ kind: "area", id: ref.area }];
  }
}

/** Objects connected to the Learn read a question was grounded on (the routine it is the "why" of). */
export function learnConnectedCandidates(learnId: string | null | undefined): { kind: "routine"; id: string }[] {
  if (!learnId) return [];
  return Object.keys(ROUTINE_WHY_CARD).filter((r) => ROUTINE_WHY_CARD[r] === learnId).slice(0, 2).map((id) => ({ kind: "routine" as const, id }));
}

/** The neutral default draft for an object (no child claims, no verdict). */
export function askAboutDraft(ref: AskAboutRef, label: string, lang: ObjectLang): string {
  const c = answerObjectsCopy(lang);
  return ref.kind === "learn" ? c.learnDraft(label) : c.draft(label);
}

/** useAskAbout()(ref, draft?) — open Ask Arbor about an object: removable "About" chip + prefilled draft, never sent. */
export function useAskAbout(): (ref: AskAboutRef, draft?: string, source?: string) => boolean {
  const { seedCoach } = useArbor();
  const { uiLang } = useLanguage();
  const lang: ObjectLang = uiLang === "he" ? "he" : "en";
  // A plain closure (no memo hook): hosts call RoutineWhy-style components as functions in tests.
  return (ref: AskAboutRef, draft?: string, source?: string) => {
    const label = askAboutLabel(ref, lang);
    if (!label) {
      if (!draft) return false;
      seedCoach?.({ prompt: draft, source: source ?? `about-${ref.kind}` });
      return true;
    }
    seedCoach?.({ prompt: draft ?? askAboutDraft(ref, label, lang), source: source ?? `about-${ref.kind}`, about: { ...ref, label } });
    return true;
  };
}
