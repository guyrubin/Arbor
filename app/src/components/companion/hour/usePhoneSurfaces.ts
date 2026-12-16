import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useAuth } from "../../../context/AuthContext";
import { useLanguage } from "../../../context/LanguageContext";
import { localized } from "../../../lib/routines";
import { milestoneText } from "../../../lib/milestoneData";
import { dayKey } from "../../../practice/signals";
import type { ObserveStatus } from "../../../lib/milestones/observe";
import type { PracticeAnswer } from "../../../lib/practice/choosePractice";
import type { ActivePlan } from "../../../lib/plans/planWeek";
import type { BehaviorLog, Milestone } from "../../../types";
import { getPhoneSettings, subscribePhoneSettings, type PhoneSettings } from "../../../lib/phoneSettingsRead";
import {
  applicableAnswers, buildPhoneSnapshot, phoneSnapshotKey, phoneSurfacesOn,
  type PhoneBedtimeInput, type PhoneQuestionInput, type QueuedPhoneAnswer,
} from "../../../lib/phoneSnapshot";
import { clearPhoneSurfaces, phoneSurfacesAvailable, requestPhoneSurfacePermission, takePhoneAnswers, writePhoneSnapshot } from "../../../lib/phoneSurfaces";
import { answerTonight, readTonightProgress, tonightQueue, writeTonightProgress } from "../rightNowTonight";
import { RIGHT_NOW_COPY } from "../nowV41Copy";
import { practiceText } from "../../loop/PracticeCard";
import { ownWords } from "./NowChildLines";
import { LOOK_BACK_COPY, lookBackWeekId, type LookBackFeel } from "./lookBackModel";
import type { RhythmCard } from "../togetherRhythm";
import type { SundayLookBackModel } from "./SundayLookBack";

/**
 * H27 Live bedtime card + H28 Widgets — Now hands the phone its evening.
 *
 * Now already holds everything the lock screen and the widgets show: tonight's
 * night of the plan book or the started bedtime routine, the family's bedtime,
 * tonight's one-tap question and the newest moment in the parent's words.
 * This hook turns them into the snapshot (lib/phoneSnapshot, pure) and hands
 * it to the native shells (lib/phoneSurfaces) whenever it changes, only when
 * a switch in Settings › On your phone is on (both off by default, D2); with
 * both off the native copy is cleared.
 *
 * Answers tapped on the lock screen or a widget wait on the phone (answering
 * does not open Arbor). When Now opens or the app returns to the foreground,
 * each is applied through the SAME seam the in-app tap uses (the look-back's
 * keep, the notice's onAnswer, the practice answer) and only when it still
 * answers the question Now holds; the tonight queue's device progress moves on
 * as if the tap had been made here. Nothing else is written.
 */

export interface PhoneTonight {
  /** Tonight's notice milestone (useNowLoop's tonight.notice), whatever leads Now. */
  notice: Milestone | null;
  onNotice: (status: ObserveStatus) => unknown;
  /** Today's practice the parent saw and has not answered, or null. */
  practice: Parameters<typeof practiceText>[0] | null;
  practiceId: string | null;
  onPractice: (answer: PracticeAnswer) => void | Promise<boolean | void>;
  gender?: Parameters<typeof practiceText>[3];
}

export interface PhoneSurfacesInput {
  now: Date;
  lang: "en" | "he";
  /** Arbor is paused: no question goes to the phone. */
  paused: boolean;
  plan: ActivePlan | null;
  routine: RhythmCard | null;
  lookBack: SundayLookBackModel;
  lookBackOn: boolean;
  tonight: PhoneTonight;
}

function useSettings(uid: string | null): PhoneSettings {
  const read = useCallback(() => JSON.stringify(getPhoneSettings(uid)), [uid]);
  const json = useSyncExternalStore(subscribePhoneSettings, read, read);
  return useMemo(() => JSON.parse(json) as PhoneSettings, [json]);
}

/** The bedtime routine's steps, in the reader's language when the template still lines up with the plan. */
export function routineBedtime(card: RhythmCard | null, lang: "en" | "he"): PhoneBedtimeInput | null {
  if (!card || (card.slot !== "evening" && card.slot !== "night") || card.total <= 0) return null;
  const planSteps = (card.plan.phases ?? []).flatMap((phase) => phase.steps ?? []).map((s) => s.text ?? "");
  const steps = card.routine.steps.length === card.total
    ? card.routine.steps.map((s) => localized(s.label, lang))
    : planSteps.slice(0, card.total);
  return { kind: "routine", title: localized(card.routine.title, lang), steps, done: [...card.done] };
}

/** The newest moment that carries the parent's own words, or null. */
export function newestOwnWords(logs: readonly BehaviorLog[]): { id: string; words: string; at: string } | null {
  let best: { id: string; words: string; at: string } | null = null;
  for (const log of logs) {
    if (!log.timestamp) continue;
    const words = ownWords(log);
    if (!words) continue;
    if (!best || log.timestamp > best.at) best = { id: log.id, words, at: log.timestamp };
  }
  return best;
}

export function usePhoneSurfaces(input: PhoneSurfacesInput): void {
  const { now, lang, paused, plan, routine, lookBack, lookBackOn, tonight } = input;
  const { childProfile, behaviorLogs = [] } = useArbor();
  const { user } = useAuth();
  const { t } = useLanguage();
  const settings = useSettings(user?.uid ?? null);
  const available = phoneSurfacesAvailable();
  const childId = childProfile.id;
  const minute = Math.floor(now.getTime() / 60_000);

  // ── Tonight's ONE question: the Sunday look-back, else the tonight queue's next (practice, then notice). ──
  const today = dayKey(now);
  const progress = readTonightProgress(childId, today);
  const queue = tonightQueue({ practice: !!tonight.practice, notice: !!tonight.notice, words: false }, progress);
  const lookBackCopy = LOOK_BACK_COPY[lang];
  const rn = RIGHT_NOW_COPY[lang];
  let question: PhoneQuestionInput | null = null;
  if (!paused) {
    if (lookBackOn && lookBack.available && !lookBack.answer) {
      question = {
        kind: "lookBack", id: `${childId}|${lookBackWeekId(now)}`,
        text: lookBack.routine ? lookBackCopy.title(lookBack.subject) : lookBackCopy.weekTitle,
        answers: (["easier", "same", "harder"] as const).map((feel) => ({ id: feel, label: lookBackCopy.feel[feel] })),
      };
    } else if (queue.next === "practice" && tonight.practice && tonight.practiceId) {
      const what = practiceText(tonight.practice, "do", lang, tonight.gender) || practiceText(tonight.practice, "say", lang, tonight.gender);
      question = {
        kind: "practice", id: `${childId}|${tonight.practiceId}`,
        text: [t("elev.loop.tonight.practice.q"), what].filter(Boolean).join(" "),
        answers: [{ id: "did", label: t("elev.loop.practice.didIt") }, { id: "not_today", label: t("elev.loop.practice.notToday") }],
      };
    } else if (queue.next === "notice" && tonight.notice) {
      question = {
        kind: "notice", id: `${childId}|${tonight.notice.id}`,
        text: `${rn.tonightNoticeQ} ${milestoneText(tonight.notice, "title", t, { gender: tonight.gender ?? null })}`,
        answers: [
          { id: "yes", label: t("elev.loop.notice.seen") },
          { id: "not_yet", label: t("ms.observe.notYet") },
          { id: "not_sure", label: t("ms.observe.notSure") },
        ],
      };
    }
  }

  const bedtime: PhoneBedtimeInput | null = plan && !plan.review
    ? { kind: "plan", title: plan.def.title[lang], night: Math.min(plan.day, plan.doc.durationDays), total: plan.doc.durationDays }
    : routineBedtime(routine, lang);
  const leaf = useMemo(() => newestOwnWords(behaviorLogs), [behaviorLogs]);
  const childName = (childProfile.name || "").split(" ")[0];

  const snapshot = useMemo(() => buildPhoneSnapshot({
    now: new Date(minute * 60_000), lang, settings, childName, bedtimeFrom: childProfile.bedtimeFrom ?? null, bedtime, question, leaf,
  }),
  // Rebuilt once a minute or when what it shows changes (the content key below decides the write).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [minute, lang, settings, childName, childProfile.bedtimeFrom, JSON.stringify(bedtime), JSON.stringify(question), leaf]);

  // ── Write when the content changes; clear when every switch is off. ──
  const written = useRef<string | null>(null);
  const on = phoneSurfacesOn(settings);
  useEffect(() => {
    if (!available) return;
    if (!on) {
      if (written.current !== "") { written.current = ""; void clearPhoneSurfaces(); }
      return;
    }
    const key = phoneSnapshotKey(snapshot);
    if (key === written.current) return;
    written.current = key;
    void writePhoneSnapshot(snapshot);
  }, [available, on, snapshot]);

  // The lock-screen card needs the notification permission: asked once, when the parent has turned it on.
  const asked = useRef(false);
  useEffect(() => {
    if (!available || !settings.lockScreen.on || asked.current) return;
    asked.current = true;
    void requestPhoneSurfacePermission();
  }, [available, settings.lockScreen.on]);

  // ── Apply the answers tapped outside the app. ──
  const current = useRef<{ question: PhoneQuestionInput | null; apply: (a: QueuedPhoneAnswer) => void }>({ question: null, apply: () => undefined });
  current.current = {
    question,
    apply: (a) => {
      if (a.kind === "lookBack") { void lookBack.keep(a.answer as LookBackFeel); return; }
      const fresh = readTonightProgress(childId, dayKey(new Date()));
      if (a.kind === "practice") {
        void Promise.resolve(tonight.onPractice(a.answer as PracticeAnswer)).then(saved => {
          if (saved === false || dayKey(new Date()) !== fresh.day) return;
          const progress = readTonightProgress(childId, fresh.day);
          writeTonightProgress(childId, answerTonight(progress, "practice", true));
        }).catch(() => undefined);
      } else {
        void Promise.resolve(tonight.onNotice(a.answer as ObserveStatus)).catch(() => undefined);
        writeTonightProgress(childId, answerTonight(fresh, "notice", true));
      }
    },
  };
  // Taken from the native queue but not applied yet: Now's record may still be loading when the
  // app opens, so a tap waits here (this session) until its question is the one Now holds.
  const pending = useRef<QueuedPhoneAnswer[]>([]);
  const settle = useCallback(() => {
    const { question: q, apply } = current.current;
    const answer = applicableAnswers(pending.current, q, new Date());
    if (!answer) return;
    pending.current = pending.current.filter((a) => !(a.kind === answer.kind && a.questionId === answer.questionId));
    apply(answer);
  }, []);
  const questionKey = question ? `${question.kind}:${question.id}` : "";
  useEffect(() => { if (pending.current.length) settle(); }, [questionKey, settle]);
  // Question ids carry the child's id (a catalogue milestone is shared by siblings): a tap meant for
  // one child is never applied to another.
  useEffect(() => {
    if (!available) return;
    let cancelled = false;
    const drain = async () => {
      const queued = await takePhoneAnswers();
      if (cancelled || !queued.length) return;
      pending.current = [...pending.current, ...queued];
      settle();
    };
    void drain();
    let remove: (() => void) | null = null;
    void import("@capacitor/app").then(({ App }) => App.addListener("resume", () => { void drain(); }))
      .then((handle) => { if (cancelled) void handle.remove(); else remove = () => void handle.remove(); })
      .catch(() => undefined);
    return () => { cancelled = true; remove?.(); };
  }, [available, childId, settle]);
}
