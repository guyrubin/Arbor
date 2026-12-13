/* H12 — The Plus moment (Arbor 2.0 board AB-Plus, "Ask when the value is
 * visible. Never in a hard moment.").
 *
 * One card on day 11 of the trial, opened by the family's own record (counts
 * only, never a denominator, a streak or a comparison); the "What Arbor Plus
 * adds" comparison; the calm card that answers an everyday question after the
 * trial; the Right-now badge (D3: Right-now help stays free).
 *
 * No price literals here (prices stay in lib/pricing.ts, pinned to the
 * server): plusMoment.test.ts scans both dictionaries for a currency and a
 * number. No countdown, no "last chance", no "hurry".
 *
 * Hebrew = calm plural address (as planclarity.ts), gender-neutral; flagged
 * for arbor-localization native review (G-HE) — in particular the body line,
 * the Keep button and the eyebrow (revised after the H12 critic pass). */

export const en: Record<string, string> = {
  // ── The day-11 card on Now ─────────────────────────────────────────────────
  "elev.plusMoment.eyebrow": "Your trial ends {date}",
  "elev.plusMoment.title": "In {n} days with {name}, you built this.",
  "elev.plusMoment.recordAria": "What you built",
  "elev.plusMoment.row.routines.one": "1 routine running",
  "elev.plusMoment.row.routines": "{n} routines running",
  "elev.plusMoment.row.routines.detail": "{routine}, {days} days",
  "elev.plusMoment.row.routines.detail.one": "{routine}, 1 day",
  "elev.plusMoment.row.moments.one": "1 moment kept",
  "elev.plusMoment.row.moments": "{n} moments kept",
  "elev.plusMoment.row.moments.detail": "in {name}'s journal",
  "elev.plusMoment.row.portrait": "{name}'s portrait",
  "elev.plusMoment.row.portrait.detail.one": "first leaf kept",
  "elev.plusMoment.row.portrait.detail": "{n} leaves kept",
  "elev.plusMoment.row.adult": "The other parent joined",
  "elev.plusMoment.row.adult.detail": "on {date} · free on every plan",
  "elev.plusMoment.row.lookBack.first": "Your first look-back",
  "elev.plusMoment.row.lookBack": "This week's look-back",
  "elev.plusMoment.row.lookBack.detail": "{subject}: {word}",
  "elev.plusMoment.dismissAria": "Dismiss, Arbor won't mention it again",
  "elev.plusMoment.body": "All of it stays yours after the trial. Adding a date by hand stays free. With Plus, Arbor can suggest dates from a school message for you to check.",
  "elev.plusMoment.open": "See what Plus adds",
  "elev.plusMoment.notNow": "Not now",
  "elev.plusMoment.dismissed.title": "Okay. Arbor won't mention it again.",
  "elev.plusMoment.dismissed.sub": "Plans are in Settings whenever you want them.",
  "elev.plusMoment.undoAria": "Undo, show the card again",

  // ── The sheet: "What Arbor Plus adds" ──────────────────────────────────────
  "elev.plusMoment.sheet.body": "Everything you built stays yours. Here is what Plus adds.",
  "elev.plusMoment.sheet.caption": "Free and Plus, side by side",
  "elev.plusMoment.sheet.col.feature": "What you get",
  "elev.plusMoment.sheet.col.free": "Free",
  "elev.plusMoment.sheet.col.plus": "Plus",
  "elev.plusMoment.sheet.included": "Included",
  "elev.plusMoment.sheet.notIncluded": "Not included",
  "elev.plusMoment.row.free.kept": "Read and export saved records",
  "elev.plusMoment.row.free.stories": "Listen to saved stories",
  "elev.plusMoment.row.free.sharing": "Share the plan with the other parent or one task with a caregiver",
  "elev.plusMoment.row.free.byHand": "Add dates by hand",
  "elev.plusMoment.row.free.rightNow": "Right-now help in a hard moment",
  "elev.plusMoment.row.plus.answers": "Tailored answers about {name} by text or voice",
  "elev.plusMoment.row.plus.schoolDates": "Get date suggestions from school messages",
  "elev.plusMoment.row.plus.newStory": "Create a new story with AI",
  "elev.plusMoment.row.plus.notice": "What to notice next",
  "elev.plusMoment.sheet.foot": "Manage or cancel any time in Settings.",
  "elev.plusMoment.sheet.open": "See what Plus adds",

  // ── Asking after the trial: calm, never a wall ─────────────────────────────
  "elev.plusMoment.ask.kept": "Arbor · your question is kept",
  "elev.plusMoment.ask.title": "Personalized answers are part of Plus.",
  "elev.plusMoment.ask.body": "{name}'s record, routines and stories are all still here.",
  "elev.plusMoment.ask.plans": "See plans",
  "elev.plusMoment.ask.keep": "Keep as a moment",
  // Voice: the 402 arrives before the parent has spoken, so nothing is kept.
  "elev.plusMoment.ask.voice": "Arbor · talking out loud",
  "elev.plusMoment.ask.hard": "Something hard right now?",
  "elev.plusMoment.ask.hardSub": "Right-now help stays free",
  "elev.plusMoment.rightNow.badge": "Right now · free",

  // ── Days 1–10: the co-parent invite says nothing about Plus ────────────────
  "elev.plusMoment.invite.trialSub": "Send them your link. The link carries nothing about {name}.",
};

export const he: Record<string, string> = {
  "elev.plusMoment.eyebrow": "תקופת הניסיון מסתיימת: {date}",
  "elev.plusMoment.title": "ב-{n} ימים עם {name} בניתם את כל זה.",
  "elev.plusMoment.recordAria": "מה שבניתם",
  "elev.plusMoment.row.routines.one": "שגרה אחת פועלת",
  "elev.plusMoment.row.routines": "{n} שגרות פועלות",
  "elev.plusMoment.row.routines.detail": "{routine}, {days} ימים",
  "elev.plusMoment.row.routines.detail.one": "{routine}, יום אחד",
  "elev.plusMoment.row.moments.one": "רגע אחד נשמר",
  "elev.plusMoment.row.moments": "{n} רגעים נשמרו",
  "elev.plusMoment.row.moments.detail": "ביומן של {name}",
  "elev.plusMoment.row.portrait": "הדיוקן של {name}",
  "elev.plusMoment.row.portrait.detail.one": "העלה הראשון נשמר",
  "elev.plusMoment.row.portrait.detail": "{n} עלים נשמרו",
  "elev.plusMoment.row.adult": "גם ההורה השני כאן",
  "elev.plusMoment.row.adult.detail": "מאז {date} · ללא תשלום בכל מסלול",
  "elev.plusMoment.row.lookBack.first": "המבט לאחור הראשון שלכם",
  "elev.plusMoment.row.lookBack": "המבט לאחור של השבוע",
  "elev.plusMoment.row.lookBack.detail": "{subject}: {word}",
  "elev.plusMoment.dismissAria": "סגירה, ארבור לא יזכיר את זה שוב",
  "elev.plusMoment.body": "כל זה נשאר שלכם גם אחרי תקופת הניסיון. עדיין אפשר להוסיף תאריך ידנית בחינם. עם פלוס, ארבור יכול להציע תאריכים לפי הודעה מבית הספר כדי שתוכלו לבדוק אותם.",
  "elev.plusMoment.open": "מה פלוס מוסיף",
  "elev.plusMoment.notNow": "לא עכשיו",
  "elev.plusMoment.dismissed.title": "בסדר. ארבור לא יזכיר את זה שוב.",
  "elev.plusMoment.dismissed.sub": "המסלולים מחכים בהגדרות, מתי שתרצו.",
  "elev.plusMoment.undoAria": "ביטול, להציג שוב את הכרטיס",

  "elev.plusMoment.sheet.body": "כל מה שבניתם נשאר שלכם. זה מה שפלוס מוסיף.",
  "elev.plusMoment.sheet.caption": "חינם ופלוס, זה לצד זה",
  "elev.plusMoment.sheet.col.feature": "מה מקבלים",
  "elev.plusMoment.sheet.col.free": "חינם",
  "elev.plusMoment.sheet.col.plus": "פלוס",
  "elev.plusMoment.sheet.included": "כלול",
  "elev.plusMoment.sheet.notIncluded": "לא כלול",
  "elev.plusMoment.row.free.kept": "קריאה וייצוא של מה ששמרתם",
  "elev.plusMoment.row.free.stories": "האזנה לסיפורים שמורים",
  "elev.plusMoment.row.free.sharing": "שיתוף התוכנית עם ההורה השני או משימה אחת עם מטפל או מטפלת",
  "elev.plusMoment.row.free.byHand": "הוספת תאריכים ידנית",
  "elev.plusMoment.row.free.rightNow": "עזרה ברגע קשה, ממש עכשיו",
  "elev.plusMoment.row.plus.answers": "תשובות מותאמות אישית על {name} בכתב או בקול",
  "elev.plusMoment.row.plus.schoolDates": "הצעת תאריכים לפי הודעות מבית הספר",
  "elev.plusMoment.row.plus.newStory": "יצירת סיפור חדש בעזרת בינה מלאכותית",
  "elev.plusMoment.row.plus.notice": "במה כדאי להבחין עכשיו",
  "elev.plusMoment.sheet.foot": "אפשר לנהל או לבטל בכל עת בהגדרות.",
  "elev.plusMoment.sheet.open": "מה פלוס מוסיף",

  "elev.plusMoment.ask.kept": "ארבור · השאלה שלכם נשמרה",
  "elev.plusMoment.ask.title": "תשובות מותאמות אישית הן חלק מפלוס.",
  "elev.plusMoment.ask.body": "התיעוד, השגרות והסיפורים של {name} עדיין כאן.",
  "elev.plusMoment.ask.plans": "לצפייה במסלולים",
  "elev.plusMoment.ask.keep": "לשמור ביומן",
  "elev.plusMoment.ask.voice": "ארבור · שיחה בקול",
  "elev.plusMoment.ask.hard": "משהו קשה עכשיו?",
  "elev.plusMoment.ask.hardSub": "עזרה ברגע קשה נשארת בחינם",
  "elev.plusMoment.rightNow.badge": "עכשיו · חינם",

  "elev.plusMoment.invite.trialSub": "שלחו להם את הקישור. הקישור לא מעביר שום דבר על {name}.",
};
