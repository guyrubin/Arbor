/**
 * V15 UX-05 / AI-05 — the words of an AI wait and its recovery. Both parent
 * languages travel together; their shapes are pinned equal (aiWaitCopy.test.ts).
 * Hebrew addresses the parent in the plural and never genders the child.
 * Plain words for a tired parent: what is happening, that their words are
 * safe, and the one next move. Never "error", never a code, never blame.
 */
type Meter = (elapsed: number, usual: number, limit: number) => string;

export interface AiWaitCopy {
  slow: { title: string; describeBody: string; coachBody: string; meter: Meter; meterLabel: string; stop: string; keepUsing: string };
  failed: {
    timeout: { title: string; body: string };
    offline: { title: string; body: string };
    error: { title: string; body: string };
    kept: string;
    retry: string;
    retrying: string;
  };
  describe: { keepMoment: string; keepMomentHint: string; stopped: string };
  coach: { readsTitle: string; readsHint: string; read: string };
}

const en: AiWaitCopy = {
  slow: {
    title: "Taking longer than usual",
    describeBody: "Arbor is still reading your words. They're safe here, and stopping won't lose them.",
    coachBody: "Arbor is still working on the answer. Your question is safe in the thread.",
    meter: (elapsed, usual, limit) => `${elapsed} s so far · usually about ${usual} s · Arbor stops waiting at ${limit} s`,
    meterLabel: "Time waited so far",
    stop: "Stop waiting",
    keepUsing: "You can keep using Arbor while you wait. Nothing else is held up.",
  },
  failed: {
    timeout: { title: "Arbor took too long this time", body: "That's on our side, not your words. Try again in a moment." },
    offline: { title: "You're offline", body: "Nothing was sent. Try again when you're connected." },
    error: { title: "Arbor couldn't answer just now", body: "Nothing went wrong with what you wrote. Try again in a moment." },
    kept: "Everything you wrote is still here. Nothing was saved or sent.",
    retry: "Try again",
    retrying: "Trying again…",
  },
  describe: {
    keepMoment: "Keep my words as a moment",
    keepMomentHint: "Saves your own words to the journal. No AI.",
    stopped: "Stopped. Your words are still here.",
  },
  coach: {
    readsTitle: "Approved reads on this, no AI needed",
    readsHint: "Reviewed Arbor reads that match your question.",
    read: "Read",
  },
};

const he: AiWaitCopy = {
  slow: {
    title: "לוקח יותר זמן מהרגיל",
    describeBody: "ארבור עדיין קורא את המילים שלכם. הן שמורות כאן, ועצירה לא תמחק אותן.",
    coachBody: "ארבור עדיין עובד על התשובה. השאלה שלכם שמורה בשיחה.",
    meter: (elapsed, usual, limit) => `${elapsed} שנ׳ עד עכשיו · בדרך כלל כ־${usual} שנ׳ · ארבור מפסיק לחכות אחרי ${limit} שנ׳`,
    meterLabel: "זמן ההמתנה עד עכשיו",
    stop: "להפסיק לחכות",
    keepUsing: "אפשר להמשיך להשתמש בארבור בזמן ההמתנה. שום דבר אחר לא מתעכב.",
  },
  failed: {
    timeout: { title: "הפעם זה לקח לארבור יותר מדי זמן", body: "העיכוב אצלנו, לא במילים שלכם. נסו שוב בעוד רגע." },
    offline: { title: "אין חיבור לאינטרנט", body: "שום דבר לא נשלח. נסו שוב כשתהיו מחוברים." },
    error: { title: "ארבור לא הצליח לענות כרגע", body: "לא הייתה שום בעיה במה שכתבתם. נסו שוב בעוד רגע." },
    kept: "כל מה שכתבתם עדיין כאן. שום דבר לא נשמר ולא נשלח.",
    retry: "נסו שוב",
    retrying: "מנסים שוב…",
  },
  describe: {
    keepMoment: "לשמור את המילים שלי כרגע ביומן",
    keepMomentHint: "המילים שלכם נשמרות ביומן כמו שהן. בלי AI.",
    stopped: "עצרנו. המילים שלכם עדיין כאן.",
  },
  coach: {
    readsTitle: "קריאות מאושרות בנושא, בלי AI",
    readsHint: "קריאות של ארבור שנבדקו ומתאימות לשאלה שלכם.",
    read: "לקריאה",
  },
};

export const AI_WAIT_COPY = { en, he } as const;
export const aiWaitCopy = (lang: "en" | "he" | string): AiWaitCopy => (lang === "he" ? he : en);
