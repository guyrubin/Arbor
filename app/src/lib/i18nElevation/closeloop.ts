/* i18nElevation/closeloop — Wave L "Close the loop".
 *
 * Strings for the seams that turn an offer into a recorded, re-findable act:
 *   · thread.*    — Today's accepted/completed step as a JOURNAL THREAD row
 *                   (the new buildTimeline "actionOutcomes" source, TJB-05).
 *   · since.*     — the same act as a since-your-last-visit strip row.
 *   · echo.*      — the pattern echo shown after a save (TJB-06): a COUNT of
 *                   the parent's own logs, plus the route into Plans.
 *   · drafting    — the optimistic typed-capture line (TJB-09): the parent's
 *                   own words are already in the draft while Arbor reads them.
 *   · cue.*       — the Journal writing prompt carried onto the capture form
 *                   (TJB-12). Display only — never injected into the draft.
 *   · entry.*     — the tapped journal row's detail sheet (TJB-13).
 *   · recap.*     — the honest note when the week's suggestion came from
 *                   Arbor's built-in guidance and so cannot become today's
 *                   step (TJB-11: the move must never vanish silently).
 *   · carry.*     — an accepted step whose outcome was never asked, carried
 *                   past midnight instead of disappearing (ENG-12).
 *   · coldstart.* — the cold-start progress line (ENG-18).
 *
 * CLINICAL FIREWALL: every string states a COUNT or a plain fact about what
 * the PARENT did or what ARBOR can do next. Nothing here grades the child:
 * no score, %, band word, weakest-domain pointer, or period-vs-period delta.
 * The outcome words ("helped" / "not today") describe the SUGGESTION the
 * parent tried, never the child.
 *
 * Hebrew = transcreation in a calm Israeli-parent register (outcome language,
 * no tech framing); flagged for arbor-localization native review.
 */

export const en: Record<string, string> = {
  // ── TJB-05: Today's step as a thread row (kind "action").
  "elev.closeloop.thread.kind": "Today's step",
  "elev.closeloop.thread.filter": "Steps",
  "elev.closeloop.thread.title.accepted": "You made this today's step",
  "elev.closeloop.thread.title.helped": "You tried today's step — it helped",
  "elev.closeloop.thread.title.somewhat": "You tried today's step — it helped a little",
  "elev.closeloop.thread.title.did_not_help": "Tried, didn’t help",
  "elev.closeloop.thread.title.not_attempted": "Didn’t try",
  "elev.closeloop.thread.title.not_today": "Today’s step · Not today",
  "elev.closeloop.thread.title.done": "You closed out today's step",

  // ── TJB-05: the same act on the since-your-last-visit strip.
  "elev.closeloop.since.accepted": "You set a step for the day",
  "elev.closeloop.since.outcome": "You said how the day's step went",

  // ── TJB-06: pattern echo after a save. A count of the parent's own notes.
  "elev.closeloop.echo.title": "You've noted “{type}” {n} times in the last {days} days",
  "elev.closeloop.echo.body": "Noticing it again is the useful part. A plan turns what you keep seeing into steps you can actually run.",
  "elev.closeloop.echo.cta": "Build a plan for this",
  "elev.closeloop.echo.dismiss": "Not now",

  // ── TJB-09: optimistic typed capture.
  "elev.closeloop.drafting": "Your words are in the draft — Arbor is filling in the rest.",

  // ── TJB-12: the Journal writing prompt, carried onto the capture form.
  "elev.closeloop.cue.lead": "You picked this prompt",
  "elev.closeloop.cue.clear": "Clear prompt",

  // ── TJB-13: the tapped journal row's detail sheet.
  "elev.closeloop.entry.aria": "Open this entry",
  "elev.closeloop.entry.title": "This entry",
  "elev.closeloop.entry.close": "Close",
  "elev.closeloop.entry.edit": "Edit this moment",
  "elev.closeloop.entry.noted": "Noted by",
  "elev.closeloop.entry.suggested": "Wording suggested by Arbor",
  "elev.closeloop.entry.when": "When",

  // ── TJB-11: the week's suggestion came from Arbor's built-in guidance.
  "elev.closeloop.recap.builtin": "Arbor put this together from your own counts this week.",
  "elev.closeloop.recap.builtin.why": "It stays here as something to read — only a written weekly read becomes today's step.",

  // ── ENG-12: an accepted step whose outcome was never asked.
  "elev.closeloop.carry.eyebrow": "Still open",
  "elev.closeloop.carry.ask": "You set this step on {date}. How did it go?",
  "elev.closeloop.carry.dismiss": "Skip this one",

  // ── ENG-18: cold-start progress.
  "elev.closeloop.coldstart.one": "One more day of moments and Arbor can start reading {name}'s daily rhythm.",
  "elev.closeloop.coldstart.many": "{n} more days of moments and Arbor can start reading {name}'s daily rhythm.",

  // ── Builder E2 · TJB-21: the hard-moment shelf rests at three matched tiles
  //    behind a door that still opens on every guide.
  "elev.closeloop.hm.matched": "Closest to what you have been noting",
  "elev.closeloop.hm.allGuides": "All guides ({n})",
  "elev.closeloop.hm.fewer": "Show fewer",
  // ── B-DATA-16: the guide's words the parent says they used, stored on the
  //    hard moment (coRegulationScript). "Used" is the parent's action, never
  //    "helped" — only the parent's own held answer says that.
  "elev.closeloop.hm.usedKeep": "I used these words",
  "elev.closeloop.hm.usedLabel": "Words you used",
  "elev.closeloop.hm.usedFrom": "From the {guide} guide",
  "elev.closeloop.hm.usedRemove": "Remove",
  "elev.closeloop.hm.usedLead": "Last time you used these words with {name}:",

  // ── Builder E2 · OBJ-BEH-09: the Routines card on Plans. A reusable
  //    co-regulation checklist is part of running a plan, so its strings live
  //    with the rest of the close-the-loop seam rather than in a new module.
  "elev.closeloop.routines.title": "Routines",
  "elev.closeloop.routines.empty": "Build reusable routines like Morning or Bedtime — calm, predictable steps you can reset each day.",
  "elev.closeloop.routines.newName": "New routine name…",
  "elev.closeloop.routines.addStep": "Add a step…",
  "elev.closeloop.routines.stepsDone": "{done} of {total} done",
  "elev.closeloop.routines.pending": "Saving the checklist…",
  "elev.closeloop.routines.saved": "Routine completed. Checklist saved.",
  "elev.closeloop.routines.savedLocal": "Routine completed. Checklist saved on this device.",
  "elev.closeloop.routines.failed": "The checklist couldn’t be saved.",
  "elev.closeloop.routines.failedLocal": "The checklist couldn’t be saved on this device.",
  "elev.closeloop.routines.retry": "Try again",
  // Wave 4 (B-DATA-14): an offline tick whose step changed on another device names the step.
  "elev.closeloop.routines.lostStep": "“{step}” changed on another device, so this phone’s tick wasn’t kept.",

  // ── Builder E2 · OBJ-BEH-02: the capture form's validation toast, built from
  //    the labels the form actually renders (beh.capture.happened / .tried) so
  //    it can never again name a field that is not on the screen.
  "elev.closeloop.validate.one": "Add “{happened}” to save this.",
  "elev.closeloop.validate.both": "Add “{happened}” and “{tried}” to save this.",

  // ── Builder E2 · OBJ-BEH-04 / TJB-22: where a moment happened. The stored
  //    enum stays English (it is the filter key); only the display localizes.
  "elev.closeloop.ctx.home": "Home",
  "elev.closeloop.ctx.school": "School",
  "elev.closeloop.ctx.transit": "Out and about",
  "elev.closeloop.ctx.public": "In public",

  // ── OBJ-BEH-04: the patterns card. "Toughest day / place / time" grades the
  //    child's week; these are counts of what the PARENT logged, so the label
  //    says what it counts. Singular and plural are separate keys ("1 moments"
  //    was the defect).
  "elev.closeloop.pattern.place": "Most-logged place",
  "elev.closeloop.pattern.day": "Most-logged day",
  "elev.closeloop.pattern.time": "Most-logged time",
  "elev.closeloop.pattern.headline": "Most of what you logged happened at {place}, on {day}.",
  "elev.closeloop.pattern.noted.one": "1 moment noted",
  "elev.closeloop.pattern.noted.many": "{count} moments noted",
  // B-ASKJB-22 residue (law 1): a count of settled moments, never "of {total}".
  "elev.closeloop.pattern.resolvedSub.one": "1 moment you marked settled",
  "elev.closeloop.pattern.resolvedSub.many": "{count} moments you marked settled",
  // B-ASKJB-22: the Behaviors hero's resolved stat is a count, not a ratio.
  "elev.closeloop.stats.settledWeek": "settled this week",
};

export const he: Record<string, string> = {
  "elev.closeloop.thread.kind": "הצעד של היום",
  "elev.closeloop.thread.filter": "צעדים",
  "elev.closeloop.thread.title.accepted": "הפכתם את זה לצעד של היום",
  "elev.closeloop.thread.title.helped": "ניסיתם את הצעד של היום וזה עזר",
  "elev.closeloop.thread.title.somewhat": "ניסיתם את הצעד של היום וזה עזר קצת",
  "elev.closeloop.thread.title.did_not_help": "ניסינו ולא עזר",
  "elev.closeloop.thread.title.not_attempted": "לא ניסינו",
  "elev.closeloop.thread.title.not_today": "הצעד של היום · לא היום",
  "elev.closeloop.thread.title.done": "סגרתם את הצעד של היום",

  "elev.closeloop.since.accepted": "קבעתם צעד ליום",
  "elev.closeloop.since.outcome": "סיפרתם איך הלך הצעד של היום",

  "elev.closeloop.echo.title": "תיעדתם “{type}” {n} פעמים ב-{days} הימים האחרונים",
  "elev.closeloop.echo.body": "דווקא השימו לב החוזר הוא הדבר המועיל. תוכנית מתרגמת את מה שאתם רואים שוב ושוב לצעדים שאפשר לבצע.",
  "elev.closeloop.echo.cta": "לבנות תוכנית לזה",
  "elev.closeloop.echo.dismiss": "לא עכשיו",

  "elev.closeloop.drafting": "המילים שלכם כבר בטיוטה — ארבור משלים את השאר.",

  "elev.closeloop.cue.lead": "בחרתם את השאלה הזו",
  "elev.closeloop.cue.clear": "לנקות את השאלה",

  "elev.closeloop.entry.aria": "לפתוח את הרשומה",
  "elev.closeloop.entry.title": "הרשומה הזו",
  "elev.closeloop.entry.close": "סגירה",
  "elev.closeloop.entry.edit": "לערוך את הרגע",
  "elev.closeloop.entry.noted": "תועד על ידי",
  "elev.closeloop.entry.suggested": "הניסוח הוצע על ידי ארבור",
  "elev.closeloop.entry.when": "מתי",

  "elev.closeloop.recap.builtin": "ארבור הרכיב את זה מהספירות שלכם השבוע.",
  "elev.closeloop.recap.builtin.why": "זה נשאר כאן לקריאה — רק סיכום שבועי כתוב הופך לצעד של היום.",

  "elev.closeloop.carry.eyebrow": "עדיין פתוח",
  "elev.closeloop.carry.ask": "קבעתם את הצעד הזה ב-{date}. איך הלך?",
  "elev.closeloop.carry.dismiss": "לדלג על זה",

  "elev.closeloop.coldstart.one": "עוד יום אחד של רגעים וארבור יוכל להתחיל לקרוא את הקצב היומי של {name}.",
  "elev.closeloop.coldstart.many": "עוד {n} ימים של רגעים וארבור יוכל להתחיל לקרוא את הקצב היומי של {name}.",

  // ── Builder E2 · TJB-21
  "elev.closeloop.hm.matched": "הכי קרוב למה שתיעדתם לאחרונה",
  "elev.closeloop.hm.allGuides": "כל המדריכים ({n})",
  "elev.closeloop.hm.fewer": "להציג פחות",
  // ── B-DATA-16
  "elev.closeloop.hm.usedKeep": "השתמשתי במילים האלה",
  "elev.closeloop.hm.usedLabel": "המילים שהשתמשתם בהן",
  "elev.closeloop.hm.usedFrom": "מתוך המדריך ״{guide}״",
  "elev.closeloop.hm.usedRemove": "להסיר",
  "elev.closeloop.hm.usedLead": "בפעם הקודמת השתמשתם במילים האלה עם {name}:",

  // ── Builder E2 · OBJ-BEH-09
  "elev.closeloop.routines.title": "שגרות",
  "elev.closeloop.routines.empty": "בנו שגרות חוזרות כמו בוקר או שעת שינה — צעדים רגועים וצפויים שאפשר לאפס כל יום.",
  "elev.closeloop.routines.newName": "שם השגרה החדשה…",
  "elev.closeloop.routines.addStep": "להוסיף צעד…",
  "elev.closeloop.routines.stepsDone": "{done} מתוך {total} הושלמו",
  "elev.closeloop.routines.pending": "הרשימה נשמרת…",
  "elev.closeloop.routines.saved": "השגרה הושלמה. הרשימה נשמרה.",
  "elev.closeloop.routines.savedLocal": "השגרה הושלמה. הרשימה נשמרה במכשיר הזה.",
  "elev.closeloop.routines.failed": "לא ניתן היה לשמור את הרשימה.",
  "elev.closeloop.routines.failedLocal": "לא ניתן היה לשמור את הרשימה במכשיר הזה.",
  "elev.closeloop.routines.retry": "לנסות שוב",
  "elev.closeloop.routines.lostStep": "“{step}” השתנה במכשיר אחר, ולכן הסימון מהטלפון הזה לא נשמר.",

  // ── Builder E2 · OBJ-BEH-02
  "elev.closeloop.validate.one": "מלאו את “{happened}” כדי לשמור.",
  "elev.closeloop.validate.both": "מלאו את “{happened}” וגם את “{tried}” כדי לשמור.",

  // ── Builder E2 · OBJ-BEH-04 / TJB-22
  "elev.closeloop.ctx.home": "בבית",
  "elev.closeloop.ctx.school": "בגן או בבית הספר",
  "elev.closeloop.ctx.transit": "בדרכים",
  "elev.closeloop.ctx.public": "במקום ציבורי",

  "elev.closeloop.pattern.place": "המקום שתיעדתם הכי הרבה",
  "elev.closeloop.pattern.day": "היום שתיעדתם הכי הרבה",
  "elev.closeloop.pattern.time": "השעה שתיעדתם הכי הרבה",
  "elev.closeloop.pattern.headline": "רוב מה שתיעדתם קרה {place}, בימי {day}.",
  "elev.closeloop.pattern.noted.one": "רגע אחד תועד",
  "elev.closeloop.pattern.noted.many": "{count} רגעים תועדו",
  "elev.closeloop.pattern.resolvedSub.one": "רגע אחד שסימנתם שנרגע",
  "elev.closeloop.pattern.resolvedSub.many": "{count} רגעים שסימנתם שנרגעו",
  "elev.closeloop.stats.settledWeek": "נרגעו השבוע",
};
