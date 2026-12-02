/* i18nElevation/returnhooks — Wave E (2026-09-04): ENG-23, ENG-25, TJB-28.
 *
 * The three "why would a parent come back" strings families:
 *
 *  - ENG-23 (push priming): the Growth push switch shipped as a bare toggle at
 *    the very bottom of the page with no priming and NO honest statement of
 *    what it does. Arbor has no delivery path today (lib/push is inert without
 *    VITE_FIREBASE_VAPID_KEY), so the default copy here SAYS SO instead of
 *    promising a notification that can never arrive. The opt-in copy only
 *    appears in the build where the capability is actually present.
 *  - ENG-25 (Family Rituals cadence): each ritual carried a prose cadence
 *    ("Weekly, same evening each week") that nothing ever acted on. These are
 *    the strings for the real, in-app return: the ritual that is due now,
 *    surfaced the next time the parent opens Arbor.
 *  - TJB-28 ("Tomorrow's reason"): one concrete thing the parent left for
 *    themselves at the close of a day, shown on the next open. In-app only —
 *    Arbor does not send anything anywhere.
 *
 * CLINICAL FIREWALL: every string here describes the PARENT's own next move,
 * the HOUR, or a plain fact about what Arbor holds. Nothing grades the child,
 * ranks a domain, or carries a good/bad colour word. No streak, no guilt, no
 * "you missed" framing (AADC).
 *
 * Hebrew = calm Israeli-parent transcreation, plural address, gender-neutral
 * where the child is the subject; flagged for arbor-localization review.
 */

export const en: Record<string, string> = {
  // ── ENG-23 — the reminders card on Growth ───────────────────────────────
  "elev.rh.push.title": "Reminders",
  // The honest default: no delivery path exists, so the card promises nothing.
  "elev.rh.push.inapp.body":
    "These reminders wait here and are the first thing you see next time you open the app. Arbor sends no daily nudge.",
  // H29: the one phone switch (family-plan asks and reminders) is in Settings.
  "elev.rh.push.inapp.note": "Family-plan asks and reminders can come to your phone: Settings › On your phone.",
  // The opt-in path — only in a build where the capability is really present.
  "elev.rh.push.offer.body":
    "Arbor can send one quiet reminder a day to this device. You choose it, and you can switch it off in one tap.",
  "elev.rh.push.offer.point.one": "At most one a day, never at night.",
  "elev.rh.push.offer.point.two": "No name, no note, nothing about your child in it.",
  "elev.rh.push.offer.point.three": "Off again in one tap, on this screen.",
  "elev.rh.push.on.body": "This device gets one quiet reminder a day. Switch it off any time.",
  "elev.rh.push.blocked.body":
    "This browser is turning reminders down before Arbor sees them. You can change that in the site settings for this page — until then, everything still waits for you here.",
  "elev.rh.push.toggle.label": "Send one reminder a day",
  "elev.rh.push.toggle.sub": "To this device only",

  // ── ENG-25 — the ritual whose turn it is ────────────────────────────────
  "elev.rh.ritual.eyebrow": "Your family ritual",
  "elev.rh.ritual.first": "You have not run this one yet.",
  "elev.rh.ritual.turn": "It is this one's turn again.",
  // W2-SHELLPLAY critic r2 (B-SHELL-NEW-2l): the first-time reason names the
  // family's own value and the child — never a deficit line.
  "elev.rh.ritual.value.onCharter": "is on your charter.",
  "elev.rh.ritual.value.truth-practice-weekly": "For {name}, at {age}, it starts with one small truth at the table this week.",
  "elev.rh.ritual.value.responsibility-ladder": "For {name}, at {age}, it starts with one small job handed over completely this week.",
  "elev.rh.ritual.closing.truth-practice-weekly": "We tell the truth and we fix things.",
  "elev.rh.ritual.every.week": "Once a week",
  "elev.rh.ritual.every.month": "Once a month",
  "elev.rh.ritual.every.days": "Every {n} days",
  "elev.rh.ritual.steps": "How it goes",
  "elev.rh.ritual.did": "We did this",
  // W2-SHELLPLAY critic r1: the turn card's one start move on #/family.
  "elev.rh.ritual.startWeek": "Start it this week",
  // W2-SHELLPLAY critic r2: nothing due — the one move plans the next ritual.
  "elev.rh.ritual.planNext": "Plan the next one: {title}",
  // W2-SHELLPLAY critic r2 (B-PLAY-21): the compact "Our family's way" line.
  "elev.family.way.title": "Our family's way",
  "elev.family.way.empty": "No values named yet — add the first one.",
  "elev.family.way.starter": "Starter values",
  "elev.family.way.tone": "Arbor talks with you: {tone}",
  "elev.family.way.edit": "Edit",
  "elev.family.way.done": "Done",
  "elev.rh.ritual.open": "Open Family Formation",
  "elev.rh.ritual.next": "Back in {n} days.",
  "elev.rh.ritual.nextTomorrow": "Back tomorrow.",
  "elev.rh.ritual.settled": "Every ritual has had its turn this round. Nothing is waiting.",

  // ── TJB-28 — tomorrow's reason ──────────────────────────────────────────
  "elev.rh.tomorrow.eyebrow": "You left this for today",
  "elev.rh.tomorrow.ritual.title": "A family ritual is waiting",
  "elev.rh.tomorrow.ritual.body": "Ten minutes at the table is the whole of it.",
  "elev.rh.tomorrow.ritual.cta": "Open the ritual",
  "elev.rh.tomorrow.story.title": "A story you have not opened",
  "elev.rh.tomorrow.story.body": "The shelf still has a book {name} has never been the hero of.",
  "elev.rh.tomorrow.story.cta": "Open the shelf",
  "elev.rh.tomorrow.focus.title": "The thing you chose to watch for",
  "elev.rh.tomorrow.focus.body": "You picked one thing to look out for with {name}. Today is a good day for it.",
  "elev.rh.tomorrow.focus.cta": "See what you chose",
  "elev.rh.tomorrow.moment.title": "One moment with {name}",
  "elev.rh.tomorrow.moment.body": "Write down one thing you saw. That is the whole ask.",
  "elev.rh.tomorrow.moment.cta": "Write it down",
  "elev.rh.tomorrow.dismiss": "Not today",
  "elev.rh.tomorrow.dismissAria": "Put this away for now",

  // ── N1-06 — the name-free nudge templates (growth/nudgeTemplates.ts) ─────
  // LOAD-BEARING: these are the strings an OUT-OF-APP channel may send. They
  // carry NO placeholder of any kind — no {name}, no {{, no ${ — because a
  // lock-screen payload may never name or describe a child (critic-vision
  // BLOCK #3). growth/nudgeTemplates.test.ts scans every one of them in both
  // locales and fails on any interpolation token. Do not add a placeholder
  // here, and do not reuse the `nudge.*` keys (those carry {name} by design
  // for the in-app bell, which is behind auth).
  "elev.rh.nudge.prep.title": "A good moment to get ahead of it",
  "elev.rh.nudge.prep.body": "Two minutes now can change how the next hour goes.",
  "elev.rh.nudge.calm.title": "Time to slow the house down",
  "elev.rh.nudge.calm.body": "A settling routine is ready in Arbor.",
  "elev.rh.nudge.bedtime.title": "The evening is open",
  "elev.rh.nudge.bedtime.body": "A story is waiting on the shelf.",
  "elev.rh.nudge.log.title": "There's a moment worth writing down",
  "elev.rh.nudge.log.body": "One line is the whole ask.",
  "elev.rh.nudge.practice.title": "Something small to do together",
  "elev.rh.nudge.practice.body": "A short activity is ready in Arbor.",
};

export const he: Record<string, string> = {
  // ── ENG-23 ──────────────────────────────────────────────────────────────
  "elev.rh.push.title": "תזכורות",
  "elev.rh.push.inapp.body":
    "התזכורות האלה ממתינות כאן, והן הדבר הראשון שתראו בפעם הבאה שתפתחו את האפליקציה. ארבור לא שולח תזכורת יומית.",
  "elev.rh.push.inapp.note": "בקשות ותזכורות מתוכנית המשפחה יכולות להגיע לטלפון: הגדרות › בטלפון שלכם.",
  "elev.rh.push.offer.body":
    "ארבור יכול לשלוח תזכורת שקטה אחת ביום למכשיר הזה. אתם בוחרים, ואפשר לכבות בלחיצה אחת.",
  "elev.rh.push.offer.point.one": "אחת ביום לכל היותר, אף פעם לא בלילה.",
  "elev.rh.push.offer.point.two": "בלי שם, בלי פתק, בלי שום דבר על הילד שלכם.",
  "elev.rh.push.offer.point.three": "כיבוי בלחיצה אחת, במסך הזה.",
  "elev.rh.push.on.body": "המכשיר הזה מקבל תזכורת שקטה אחת ביום. אפשר לכבות בכל רגע.",
  "elev.rh.push.blocked.body":
    "הדפדפן הזה חוסם תזכורות עוד לפני שארבור רואה אותן. אפשר לשנות זאת בהגדרות האתר של הדף — ועד אז, הכול ממשיך להמתין לכם כאן.",
  "elev.rh.push.toggle.label": "תזכורת אחת ביום",
  "elev.rh.push.toggle.sub": "למכשיר הזה בלבד",

  // ── ENG-25 ──────────────────────────────────────────────────────────────
  "elev.rh.ritual.eyebrow": "הטקס המשפחתי שלכם",
  "elev.rh.ritual.first": "את זה עוד לא עשיתם.",
  "elev.rh.ritual.turn": "הגיע שוב תורו של הטקס הזה.",
  "elev.rh.ritual.value.onCharter": "כתוב במגילה שלכם.",
  "elev.rh.ritual.value.truth-practice-weekly": "אצל {name}, בגיל {age}, זה מתחיל באמת קטנה אחת ליד השולחן השבוע.",
  "elev.rh.ritual.value.responsibility-ladder": "אצל {name}, בגיל {age}, זה מתחיל במשימה קטנה אחת שעוברת השבוע לגמרי לידיים קטנות.",
  "elev.rh.ritual.closing.truth-practice-weekly": "אנחנו אומרים את האמת ומתקנים דברים.",
  "elev.rh.ritual.every.week": "פעם בשבוע",
  "elev.rh.ritual.every.month": "פעם בחודש",
  "elev.rh.ritual.every.days": "כל {n} ימים",
  "elev.rh.ritual.steps": "איך זה הולך",
  "elev.rh.ritual.did": "עשינו את זה",
  "elev.rh.ritual.startWeek": "להתחיל השבוע",
  "elev.rh.ritual.planNext": "לתכנן את הבא: {title}",
  "elev.family.way.title": "הדרך של המשפחה שלנו",
  "elev.family.way.empty": "עוד לא נבחרו ערכים — הוסיפו את הראשון.",
  "elev.family.way.starter": "ערכים להתחלה",
  "elev.family.way.tone": "ארבור מדברת איתכם: {tone}",
  "elev.family.way.edit": "עריכה",
  "elev.family.way.done": "סיום",
  "elev.rh.ritual.open": "פתחו את בניית המשפחה",
  "elev.rh.ritual.next": "חוזר בעוד {n} ימים.",
  "elev.rh.ritual.nextTomorrow": "חוזר מחר.",
  "elev.rh.ritual.settled": "כל הטקסים קיבלו את תורם בסבב הזה. שום דבר לא ממתין.",

  // ── TJB-28 ──────────────────────────────────────────────────────────────
  "elev.rh.tomorrow.eyebrow": "השארתם את זה להיום",
  "elev.rh.tomorrow.ritual.title": "טקס משפחתי ממתין",
  "elev.rh.tomorrow.ritual.body": "עשר דקות ליד השולחן, וזהו.",
  "elev.rh.tomorrow.ritual.cta": "פתחו את הטקס",
  "elev.rh.tomorrow.story.title": "סיפור שעוד לא פתחתם",
  "elev.rh.tomorrow.story.body": "על המדף יש ספר ש{name} עוד לא היה הגיבור שלו.",
  "elev.rh.tomorrow.story.cta": "פתחו את המדף",
  "elev.rh.tomorrow.focus.title": "הדבר שבחרתם לשים לב אליו",
  "elev.rh.tomorrow.focus.body": "בחרתם דבר אחד לשים לב אליו עם {name}. היום זה יום טוב בשבילו.",
  "elev.rh.tomorrow.focus.cta": "ראו מה בחרתם",
  "elev.rh.tomorrow.moment.title": "רגע אחד עם {name}",
  "elev.rh.tomorrow.moment.body": "כתבו דבר אחד שראיתם. זו כל הבקשה.",
  "elev.rh.tomorrow.moment.cta": "כתבו את זה",
  "elev.rh.tomorrow.dismiss": "לא היום",
  "elev.rh.tomorrow.dismissAria": "הסתירו את זה לעכשיו",

  // ── N1-06 — התבניות נטולות-השם ─────────────────────────────────────────
  // אין כאן שום מציין להחלפה. ראו את ההערה בגרסה האנגלית.
  "elev.rh.nudge.prep.title": "רגע טוב להקדים",
  "elev.rh.nudge.prep.body": "שתי דקות עכשיו יכולות לשנות את השעה הקרובה.",
  "elev.rh.nudge.calm.title": "הזמן להוריד הילוך בבית",
  "elev.rh.nudge.calm.body": "שגרת הרגעה מחכה בארבור.",
  "elev.rh.nudge.bedtime.title": "הערב פתוח",
  "elev.rh.nudge.bedtime.body": "סיפור ממתין על המדף.",
  "elev.rh.nudge.log.title": "יש רגע ששווה לכתוב",
  "elev.rh.nudge.log.body": "שורה אחת, וזה הכול.",
  "elev.rh.nudge.practice.title": "משהו קטן לעשות ביחד",
  "elev.rh.nudge.practice.body": "פעילות קצרה מחכה בארבור.",
};
