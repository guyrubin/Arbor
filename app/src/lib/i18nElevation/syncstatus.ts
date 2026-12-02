/* i18nElevation/syncstatus — W0.5 (error ≠ empty) + W0.6 (offline is visible)
 * strings: the ONE global freshness banner + the topbar offline chip.
 *
 * Register: parent, calm, matter-of-fact — the child's saved story is safe and
 * still on screen; we only say the fresh copy couldn't arrive. Never alarmist,
 * never technical ("Firestore", "listener", "sync engine" are banned words).
 * Hebrew = transcreation in the calm Israeli-parent register (plural address,
 * outcome language, no AI/tech framing); flagged for arbor-localization
 * native review. */

export const en: Record<string, string> = {
  // ── Global banner (SyncStatusBanner, mounted once in Shell)
  "elev.sync.offline": "You're offline — showing saved data",
  "elev.sync.error": "Couldn't refresh some data — showing your last saved version",
  "elev.sync.retry": "Retry",
  "elev.sync.dismiss": "Hide this message",

  // ── B-DATA-14: a save kept on this phone (sent on reconnect), and a goal
  //    choice that needs the connection (it merges onto the stored list).
  "elev.sync.savedOnPhone": "Saved on this phone. Sending when you're back online.",
  "elev.sync.savedOnPhoneSending": "Saved on this phone. Still sending…",
  "elev.sync.goalOffline": "You're offline, so this goal isn't saved yet. Try again when you're back online.",

  // ── B-DATA-15: adding a child needs the server (it issues the child's id).
  "elev.sync.addChildFailed": "Couldn't add the profile. Check your connection and try again.",

  // ── H31 (works offline, CAP-Device): the navy offline strip. {time} is the
  //    last time this phone had data from the server; {n} the changes waiting.
  "elev.sync.offlineLead": "Offline.",
  "elev.sync.offlineSaved": "Saved on this phone",
  "elev.sync.asOf": "As of {time}",
  "elev.sync.asOfYesterday": "As of yesterday {time}",
  "elev.sync.pendingOne": "1 change saved on this phone · will sync",
  "elev.sync.pendingMany": "{n} changes saved on this phone · will sync",
  "elev.sync.sendingOne": "Back online. Sending 1 change…",
  "elev.sync.sendingMany": "Back online. Sending {n} changes…",
  "elev.sync.answersOffline": "Answers need a connection. You can still keep.",
  // H31: a page this phone has not kept yet, opened with no signal.
  "elev.sync.notKeptHead": "This page isn't on this phone yet",
  "elev.sync.notKeptBody": "It opens once you're back online. Today, the week and what you kept are here.",

  // ── Topbar offline chip
  "elev.sync.chip": "Offline",
  "elev.sync.chipAria": "You're offline — showing saved data",
};

export const he: Record<string, string> = {
  "elev.sync.offline": "אין חיבור לאינטרנט — מציגים את המידע השמור",
  "elev.sync.error": "לא הצלחנו לרענן חלק מהמידע — מציגים את הגרסה האחרונה שנשמרה",
  "elev.sync.retry": "לנסות שוב",
  "elev.sync.dismiss": "להסתיר את ההודעה",

  "elev.sync.savedOnPhone": "נשמר בטלפון. יישלח כשהחיבור יחזור.",
  "elev.sync.savedOnPhoneSending": "נשמר בטלפון. עדיין בשליחה…",
  "elev.sync.goalOffline": "אין חיבור, ולכן המטרה עוד לא נשמרה. נסו שוב כשהחיבור יחזור.",
  "elev.sync.addChildFailed": "לא הצלחנו להוסיף את הפרופיל. בדקו את החיבור ונסו שוב.",

  "elev.sync.offlineLead": "אין חיבור.",
  "elev.sync.offlineSaved": "שמור בטלפון הזה",
  "elev.sync.asOf": "נכון ל־{time}",
  "elev.sync.asOfYesterday": "נכון לאתמול {time}",
  "elev.sync.pendingOne": "שינוי אחד שמור בטלפון · יסונכרן",
  "elev.sync.pendingMany": "{n} שינויים שמורים בטלפון · יסונכרנו",
  "elev.sync.sendingOne": "החיבור חזר. שולחים שינוי אחד…",
  "elev.sync.sendingMany": "החיבור חזר. שולחים {n} שינויים…",
  "elev.sync.answersOffline": "תשובות צריכות חיבור. אפשר עדיין לשמור.",
  "elev.sync.notKeptHead": "הדף הזה עוד לא שמור בטלפון",
  "elev.sync.notKeptBody": "הוא ייפתח כשהחיבור יחזור. היום, השבוע ומה ששמרתם נמצאים כאן.",

  "elev.sync.chip": "לא מחוברים",
  "elev.sync.chipAria": "אין חיבור לאינטרנט — מציגים את המידע השמור",
};
