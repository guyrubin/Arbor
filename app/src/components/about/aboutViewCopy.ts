/**
 * Surface-owned copy for My child › About (design v10.3, the My child frame).
 * Production strings stay where they are (companion.about.*, elev.*); this
 * module holds only the words the v10 composition adds: the guide stops, the
 * index and its key, the area panel's labels, the drawn guide and the figure
 * units. Both parent languages travel together (i18nInlineCopy: no inline
 * he/en ternaries). Arbor never speaks as "I" or "me".
 */
export const ABOUT_COPY = {
  en: {
    pickArea: "Pick an area of what Arbor knows",
    figWaiting: "waiting for your yes or no",
    figRemembered: (n: number) => (n === 1 ? "1 remembered" : `${n} remembered`),
    figRememberedUnder: (n: number, area: string) => `${n === 1 ? "1 remembered" : `${n} remembered`}, kept under ${area}`,
    statusNothing: "Nothing told yet",
    statusWaiting: "Waiting for you",
    tileCount: (n: number) => (n === 1 ? "1 thing told" : `${n} things told`),
    waitingForYou: "Waiting for you",
    alsoWaiting: "Also waiting",
    youToldArbor: "What you told Arbor",
    otherTold: "Not in an area",
    keptInAreas: "Each thing you told Arbor sits in its area above.",
    draftLabel: "Arbor draft · you decide",
    position: (i: number, n: number) => `${i} of ${n}`,
    /** The phone's draft-card line (N-About-M): where it came from, then what a yes does. */
    phoneWhy: (fromTalk: boolean, area: string | null) =>
      `${fromTalk ? "You said it in Talk with Arbor." : "Arbor noted it from your record."} ${area ? `A yes keeps it under ${area}, dated today.` : "A yes keeps it in Arbor's notebook, dated today."}`,
    answerHint: "Remember keeps it, dated today. Not this forgets it.",
    approvedMemory: (date: string) => `Approved memory · ${date}`,
    approvedMemoryUndated: "Approved memory",
    identity: (name: string, age: string) => `${name} · ${age}`,
    /** V77 (N-About-D): the pill row's end, after the day. */
    rowEndSuffix: "nothing is remembered without your approval",
  },
  he: {
    pickArea: "בחרו תחום ממה שארבור יודע",
    figWaiting: "מחכות לתשובה שלכם",
    figRemembered: (n: number) => (n === 1 ? "אחת נזכרה" : `${n} נזכרות`),
    figRememberedUnder: (n: number, area: string) => `${n === 1 ? "אחת נזכרה" : `${n} נזכרות`}, נשמרה תחת ${area}`,
    statusNothing: "עוד לא סיפרתם",
    statusWaiting: "מחכה לכם",
    tileCount: (n: number) => (n === 1 ? "דבר אחד שסיפרתם" : `${n} דברים שסיפרתם`),
    waitingForYou: "מחכה לכם",
    alsoWaiting: "מחכות גם",
    youToldArbor: "מה שסיפרתם לארבור",
    otherTold: "לא בתוך תחום",
    keptInAreas: "כל מה שסיפרתם לארבור נמצא בתחום שלו למעלה.",
    draftLabel: "טיוטה של ארבור · אתם מחליטים",
    position: (i: number, n: number) => `${i} מתוך ${n}`,
    phoneWhy: (fromTalk: boolean, area: string | null) =>
      `${fromTalk ? "אמרתם את זה בשיחה עם ארבור." : "ארבור רשם את זה מהתיעוד שלכם."} ${area ? `״כן״ ישמור את זה תחת ${area}, עם התאריך של היום.` : "״כן״ ישמור את זה במחברת של ארבור, עם התאריך של היום."}`,
    answerHint: "״לזכור״ שומר עם התאריך של היום. ״לא זה״ מוחק.",
    approvedMemory: (date: string) => `זיכרון שאישרתם · ${date}`,
    approvedMemoryUndated: "זיכרון שאישרתם",
    identity: (name: string, age: string) => `${name} · ${age}`,
    // NATIVE REVIEW: the row end's Hebrew ("nothing is kept without your approval").
    rowEndSuffix: "שום דבר לא נשמר בלי האישור שלכם",
  },
} as const;

export type AboutCopy = (typeof ABOUT_COPY)["en"];
export const aboutCopy = (lang: string): AboutCopy => (lang === "he" ? ABOUT_COPY.he : ABOUT_COPY.en) as AboutCopy;
