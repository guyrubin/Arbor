/**
 * H26 / H30 — the words of "Keep to Arbor" (share) and "Keep in Arbor" (voice
 * assistant), EN and HE. Boards: CAP-Device 1, AB-Family-Phone 1–2.
 * Hebrew is gender-neutral (plural address, as the rest of Arbor's Hebrew).
 */
export interface KeepCopy {
  /** The sheet's title (the voice keep, CAP-Device 1). */
  title: string;
  pencil: string;
  /** "Moving · today 10:12" */
  meta: (area: string, time: string) => string;
  /** Kicker when the words name no area yet. */
  noArea: (time: string) => string;
  today: (time: string) => string;
  heardLabel: string;
  keep: string;
  another: string;
  pick: string;
  toPlan: string;
  foot: string;
  kept: (area: string) => string;
  keptNoArea: string;
  undo: string;
  done: string;
  failed: string;
  offTitle: string;
  transferError: string;
  retry: string;
  off: { share: string; voice: string };
  ok: string;
}

export const keepCopy: Record<"en" | "he", KeepCopy> = {
  en: {
    title: "Keep in Arbor",
    pencil: "in pencil until you keep it",
    meta: (area, time) => `${area} · ${time}`,
    noArea: (time) => `A moment · ${time}`,
    today: (time) => `today ${time}`,
    heardLabel: "Your words, as heard",
    keep: "Keep",
    another: "Another area",
    pick: "Which area?",
    toPlan: "It’s a date: add it to the family plan",
    foot: "Your words are kept with it. Nothing is shared.",
    kept: (area) => `Kept in ${area}.`,
    keptNoArea: "Kept in your child’s moments.",
    undo: "Undo",
    done: "Done",
    failed: "That didn’t save. Your words are still here; try Keep again.",
    offTitle: "Not kept",
    transferError: "We couldn’t check for a shared message. Try again, or paste the message into Family Inbox.",
    retry: "Try again",
    off: {
      share: "Keep to Arbor is off on this phone, so nothing was kept. You can turn it on in Settings › On your phone.",
      voice: "Keep in Arbor by voice is off on this phone, so nothing was kept. You can turn it on in Settings › On your phone.",
    },
    ok: "OK",
  },
  he: {
    title: "לשמור בארבור",
    pencil: "בעיפרון עד שתשמרו",
    meta: (area, time) => `${area} · ${time}`,
    noArea: (time) => `רגע · ${time}`,
    today: (time) => `היום ${time}`,
    heardLabel: "המילים שלכם, כפי שנשמעו",
    keep: "לשמור",
    another: "תחום אחר",
    pick: "באיזה תחום?",
    toPlan: "זה תאריך: להוסיף לתוכנית המשפחתית",
    foot: "המילים שלכם נשמרות כפי שהן. שום דבר לא משותף.",
    kept: (area) => `נשמר בתחום ${area}.`,
    keptNoArea: "נשמר ברגעים של הילד או הילדה.",
    undo: "ביטול",
    done: "סיום",
    failed: "השמירה לא הצליחה. המילים עדיין כאן; אפשר ללחוץ שוב על לשמור.",
    offTitle: "לא נשמר",
    transferError: "לא הצלחנו לבדוק אם יש הודעה משותפת. אפשר לנסות שוב או להדביק את ההודעה בתיבת הדואר המשפחתית.",
    retry: "ניסיון נוסף",
    off: {
      share: "השמירה לארבור כבויה בטלפון הזה, ולכן שום דבר לא נשמר. אפשר להפעיל אותה בהגדרות › בטלפון שלכם.",
      voice: "השמירה בארבור בקול כבויה בטלפון הזה, ולכן שום דבר לא נשמר. אפשר להפעיל אותה בהגדרות › בטלפון שלכם.",
    },
    ok: "אישור",
  },
};
