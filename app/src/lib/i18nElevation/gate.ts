/* i18nElevation/gate — E10 (kid-gate parent challenge + launcher safety line)
 * and E11 (first-steps rail) strings.
 *
 * CLINICAL FIREWALL: the only numbers below are plain counts ("{count} of
 * {total} done") — never percentages, verdicts, or trend deltas.
 * Hebrew = transcreation in a calm Israeli-parent register (outcome language,
 * no AI/tech framing); flagged for arbor-localization native review.
 * Kid dark-pattern ban: no streaks, no timers, no urgency language anywhere. */

export const en: Record<string, string> = {
  // ── E10 · Parent challenge (summoned by the 3s hold on kid-mode exit)
  "elev.gate.title": "A question for a grown-up",
  // Polish 2 Dec (KS-Studio §4): the gate drawn as a sheet with a keypad.
  "elev.gate.eyebrow": "Grown-up gate",
  "elev.gate.whatIs": "What is",
  "elev.gate.keyDelete": "Delete a digit",
  "elev.gate.after": "Then Together shows one line: what was played, as counts.",
  "elev.gate.sub": "Answer to go back to the parent area.",
  "elev.gate.mathAria": "Parent question: what is {a} plus {b}?",
  "elev.gate.answerAria": "Your answer",
  "elev.gate.confirm": "Confirm",
  "elev.gate.wrong": "Not quite — here's a fresh one.",
  "elev.gate.stay": "Stay in Kid Mode",
  "elev.gate.pinTitle": "Parent PIN",
  "elev.gate.pinSub": "Enter your 4-digit PIN to go back to the parent area.",
  "elev.gate.pinAria": "4-digit parent PIN",
  "elev.gate.pinWrong": "That PIN doesn't match.",
  "elev.gate.setPinAria": "New 4-digit parent PIN",
  "elev.gate.setPinHint": "Saved on this device only — never with your child's data.",

  // ── STORE-3 · Age-hard commerce gate (math exit ≠ verified parent)
  "elev.gate.blocked": "Locked after Kid Mode — enter your parent PIN in Settings to unlock purchases and account changes.",
  "elev.gate.set.title": "Parental gate",
  "elev.gate.set.sub": "A 4-digit PIN protects the exit from Kid Mode, purchases, and account changes.",
  "elev.gate.set.cta": "Set PIN",
  "elev.gate.set.change": "Change PIN",
  "elev.gate.set.currentAria": "Current 4-digit PIN",
  "elev.gate.set.saved": "Parent PIN saved.",
  "elev.gate.set.blockedSetup": "PIN setup is locked right now. Sign in again to set a parent PIN.",
  "elev.gate.unlock": "Unlock with PIN",
  "elev.gate.unlocked": "Unlocked — purchases and account changes are available again.",

  // ── E10 · Parent-side launcher safety line (ships true with the gate)
  "elev.kidmode.locked": "Parent-locked — your child can't exit or delete",
  // Without a PIN the exit is a hold + a grown-up question (parentGate.ts:4
  // "a friction barrier, not a security boundary") — say only that.
  "elev.kidmode.gated": "Grown-up gate — leaving asks a grown-up question",

  // ── E11 · First-steps rail (parent-side, dismissible, counts only)
  "elev.rail.title": "First steps with Arbor",
  "elev.rail.sub": "Four small steps and the story is underway.",
  "elev.rail.progress": "{count} of {total} done",
  "elev.rail.dismiss": "Hide this checklist",
  "elev.rail.stepDone": "Done",
  "elev.rail.step.child": "Add your child",
  // W6.1: replaces the always-pre-checked child tile (onboarding already did it).
  "elev.rail.step.avatar": "Create {name}'s hero",
  "elev.rail.step.coach": "Meet the coach",
  "elev.rail.step.capture": "Capture a moment",
  "elev.rail.step.comic": "Create the first comic",

  // ── v3 F-SHELL-2 · the Topbar Kid Mode pill's short visible second line.
  // The long E10 lines above stay the button's accessible name. Neither
  // short line claims the child cannot leave (practiceDoors G0).
  "elev.kidmode.gated.short": "Grown-up gate on the way out",
  "elev.kidmode.locked.short": "Parent PIN on the way out",
};

export const he: Record<string, string> = {
  "elev.gate.title": "שאלה למבוגרים",
  "elev.gate.eyebrow": "שער המבוגרים",
  "elev.gate.whatIs": "כמה זה",
  "elev.gate.keyDelete": "מחיקת ספרה",
  "elev.gate.after": "ואז ב„ביחד” תופיע שורה אחת: במה שיחקו, וכמה פעמים.",
  "elev.gate.sub": "עונים — וחוזרים לאזור ההורים.",
  "elev.gate.mathAria": "שאלה להורה: כמה זה {a} ועוד {b}?",
  "elev.gate.answerAria": "התשובה שלכם",
  "elev.gate.confirm": "אישור",
  "elev.gate.wrong": "לא מדויק — הנה שאלה חדשה.",
  "elev.gate.stay": "להישאר במצב ילדים",
  "elev.gate.pinTitle": "קוד הורים",
  "elev.gate.pinSub": "הקלידו את הקוד בן 4 הספרות כדי לחזור לאזור ההורים.",
  "elev.gate.pinAria": "קוד הורים בן 4 ספרות",
  "elev.gate.pinWrong": "הקוד לא תואם.",
  "elev.gate.setPinAria": "קוד הורים חדש בן 4 ספרות",
  "elev.gate.setPinHint": "נשמר במכשיר הזה בלבד — אף פעם לא עם המידע של הילד.",

  "elev.gate.blocked": "נעול אחרי מצב ילדים — הקלידו את קוד ההורים בהגדרות כדי לפתוח רכישות ושינויי חשבון.",
  "elev.gate.set.title": "שער הורים",
  "elev.gate.set.sub": "קוד בן 4 ספרות מגן על היציאה ממצב ילדים, על רכישות ועל שינויי חשבון.",
  "elev.gate.set.cta": "הגדרת קוד",
  "elev.gate.set.change": "החלפת קוד",
  "elev.gate.set.currentAria": "הקוד הנוכחי בן 4 הספרות",
  "elev.gate.set.saved": "קוד ההורים נשמר.",
  "elev.gate.set.blockedSetup": "הגדרת הקוד נעולה כרגע. התחברו מחדש כדי להגדיר קוד הורים.",
  "elev.gate.unlock": "פתיחה עם קוד",
  "elev.gate.unlocked": "נפתח — רכישות ושינויי חשבון זמינים שוב.",

  "elev.kidmode.locked": "נעול להורים — הילד לא יכול לצאת או למחוק",
  "elev.kidmode.gated": "שער להורים — כדי לצאת צריך לענות על שאלה של מבוגר",

  "elev.rail.title": "צעדים ראשונים עם ארבור",
  "elev.rail.sub": "ארבעה צעדים קטנים — והסיפור יוצא לדרך.",
  "elev.rail.progress": "{count} מתוך {total} הושלמו",
  "elev.rail.dismiss": "להסתיר את הרשימה",
  "elev.rail.stepDone": "בוצע",
  "elev.rail.step.child": "הוסיפו את הילד שלכם",
  "elev.rail.step.avatar": "צרו את הגיבור של {name}",
  "elev.rail.step.coach": "הכירו את המאמן",
  "elev.rail.step.capture": "תעדו רגע אחד",
  "elev.rail.step.comic": "צרו את הקומיקס הראשון",

  // ── v3 F-SHELL-2 · the Topbar Kid Mode pill's short visible second line
  "elev.kidmode.gated.short": "יציאה דורשת שאלה של מבוגר",
  "elev.kidmode.locked.short": "יציאה עם קוד הורים",
};
