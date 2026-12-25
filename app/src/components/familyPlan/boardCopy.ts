/**
 * V15 Lane B4 — the Family coordination board's own words (EN + HE), kept
 * lane-local so i18n.ts and familyPlanCopy.ts stay untouched. Everything else
 * on the board reuses familyPlanCopy (state words, actions, history lines).
 * Counts, never verdicts; about the adults' dates, never about the child.
 */
type Fn<A extends unknown[]> = (...a: A) => string;

export interface BoardCopy {
  view: string;
  crumb: Fn<[string]>;
  titleA: string;
  titleEm: string;
  lead: string;
  groupLabel: string;
  byStatus: string;
  byPerson: string;
  col: { none: string; asked: string; has: string; done: string };
  colHint: { none: string; asked: string; has: string; done: string };
  kindShort: { deadline: string; event: string; join: string };
  colEmpty: { none: string; asked: string; has: string; done: string; adult: string; nobody: string };
  nobodyCol: string;
  nobodyHint: string;
  adultHint: Fn<[number]>;
  datesN: Fn<[number]>;
  stripLabel: string;
  stripLine: Fn<[number, number, number, number]>;
  fromDay: Fn<[string]>;
  askedHere: string;
  askedOn: Fn<[string]>;
  tookOn: Fn<[string]>;
  yesOn: Fn<[string]>;
  doneOn: Fn<[string]>;
  doneNoTime: string;
  changeWaiting: string;
  prepLeft: Fn<[number]>;
  clashChip: string;
  emptyTitle: string;
  emptyBody: string;
  addByHand: string;
  inspector: string;
  noneSelected: string;
  backToBoard: string;
  whoTitle: string;
  pathTitle: string;
  step: { added: string; asked: string; accepted: string; done: string };
  notRecorded: string;
  notYet: string;
  noAsk: string;
  answered: { accepted: string; declined: string; closed: string };
  byWho: Fn<[string]>;
  byYou: string;
  youTook: string;
  youSaidYes: string;
  youWereAsked: string;
  tookIt: Fn<[string]>;
  saidYes: Fn<[string]>;
  askedWho: Fn<[string]>;
  changeLine: Fn<[string]>;
  changeOpen: string;
  fullHistory: Fn<[number]>;
  connectedTitle: string;
  readMin: Fn<[number]>;
  askArbor: string;
  askArborHint: string;
  askPrompt: Fn<[string, string, string]>;
  openFull: string;
  seeOnBoard: string;
  sourceTitle: string;
  scopeNote: string;
}

const en: BoardCopy = {
  view: "Board",
  crumb: (range) => `Family › Board · ${range}`,
  titleA: "Who has",
  titleEm: "what",
  lead: "Every date in the plan, where it stands and who has it. Tap one to see its story.",
  groupLabel: "Group the board",
  byStatus: "Where it stands",
  byPerson: "Who has it",
  col: { none: "Nobody yet", asked: "Asked, waiting", has: "Someone has it", done: "Done" },
  colHint: { none: "Needs an adult", asked: "Not covered until a yes", has: "Covered", done: "Marked done" },
  kindShort: { deadline: "Deadline", event: "Event", join: "Join in" },
  colEmpty: { none: "Nothing waiting: each date is asked or covered.", asked: "No ask waiting for an answer.", has: "No date has an adult yet.", done: "Nothing marked done yet.", adult: "No dates with this adult.", nobody: "Every date has someone." },
  nobodyCol: "Nobody yet",
  nobodyHint: "Asked dates wait here too",
  adultHint: (n) => (n === 1 ? "1 date" : `${n} dates`),
  datesN: (n) => (n === 1 ? "1 date" : `${n} dates`),
  stripLabel: "Where the dates stand",
  stripLine: (none, asked, has, done) => `${none} nobody yet · ${asked} asked, waiting · ${has} someone has it · ${done} done`,
  fromDay: (d) => `From ${d}`,
  askedHere: "Asked, no answer yet",
  askedOn: (when) => `Asked ${when}`,
  tookOn: (when) => `Taken ${when}`,
  yesOn: (when) => `Yes ${when}`,
  doneOn: (when) => `Done ${when}`,
  doneNoTime: "Done · time not recorded",
  changeWaiting: "A change to review",
  prepLeft: (n) => (n === 1 ? "1 to get ready" : `${n} to get ready`),
  clashChip: "Check timing",
  emptyTitle: "No dates on the board yet",
  emptyBody: "Add the kindergarten's message or a date by hand. Each date lands here with who has it.",
  addByHand: "Add a date by hand",
  inspector: "Selected date",
  noneSelected: "Pick a date on the board to see its story.",
  backToBoard: "Back to the board",
  whoTitle: "Who has it",
  pathTitle: "Where it stands, as recorded",
  step: { added: "Added", asked: "Asked", accepted: "Someone has it", done: "Done" },
  notRecorded: "Not recorded",
  notYet: "Not yet",
  noAsk: "No one was asked",
  answered: { accepted: "said yes", declined: "said not this one", closed: "ask closed" },
  byWho: (who) => `by ${who}`,
  byYou: "by you",
  youTook: "You took it",
  youSaidYes: "You said yes",
  youWereAsked: "You were asked",
  tookIt: (who) => `${who} took it`,
  saidYes: (who) => `${who} said yes`,
  askedWho: (who) => `${who} was asked`,
  changeLine: (when) => `A newer message moves it to ${when}. Nothing changes until you decide.`,
  changeOpen: "Review the change",
  fullHistory: (n) => (n === 1 ? "Every recorded step (1)" : `Every recorded step (${n})`),
  connectedTitle: "Worth knowing",
  readMin: (n) => `${n} min read`,
  askArbor: "Ask Arbor about this date",
  askArborHint: "Opens Ask Arbor with this date filled in. Nothing is sent until you send it.",
  askPrompt: (title, when, stand) => `About "${title}" (${when}) in our family plan — ${stand}. Help me think through who could take it and what we need to get ready.`,
  openFull: "Open the full date",
  seeOnBoard: "See it on the board",
  sourceTitle: "From the message",
  scopeNote: "Dates from the plan only. Arbor reads no one's calendar and sends nothing from the board.",
};

const he: BoardCopy = {
  view: "לוח",
  crumb: (range) => `משפחה › לוח · ${range}`,
  titleA: "מי לוקח",
  titleEm: "מה",
  lead: "כל תאריך בתוכנית, איפה הוא עומד ומי לוקח אותו. הקישו על תאריך כדי לראות את הסיפור שלו.",
  groupLabel: "סידור הלוח",
  byStatus: "איפה זה עומד",
  byPerson: "מי לוקח",
  col: { none: "עדיין אף אחד", asked: "נשאל, מחכה", has: "מישהו לוקח", done: "בוצע" },
  colHint: { none: "צריך מבוגר", asked: "לא מכוסה עד שיש כן", has: "מכוסה", done: "סומן כבוצע" },
  kindShort: { deadline: "מועד אחרון", event: "אירוע", join: "להצטרף" },
  colEmpty: { none: "אין כאן כלום: כל תאריך נשאל או מכוסה.", asked: "אין בקשה שמחכה לתשובה.", has: "עדיין אין תאריך עם מבוגר.", done: "עדיין לא סומן דבר כבוצע.", adult: "אין תאריכים אצל המבוגר הזה.", nobody: "לכל תאריך יש מישהו." },
  nobodyCol: "עדיין אף אחד",
  nobodyHint: "גם תאריכים שנשאלו מחכים כאן",
  adultHint: (n) => (n === 1 ? "תאריך אחד" : `${n} תאריכים`),
  datesN: (n) => (n === 1 ? "תאריך אחד" : `${n} תאריכים`),
  stripLabel: "איפה התאריכים עומדים",
  stripLine: (none, asked, has, done) => `${none} עדיין אף אחד · ${asked} נשאלו, מחכים · ${has} יש מי שלוקח · ${done} בוצעו`,
  fromDay: (d) => `החל מ${d}`,
  askedHere: "נשאל, עדיין אין תשובה",
  askedOn: (when) => `נשאל ${when}`,
  tookOn: (when) => `נלקח ${when}`,
  yesOn: (when) => `כן ${when}`,
  doneOn: (when) => `בוצע ${when}`,
  doneNoTime: "בוצע · השעה לא נרשמה",
  changeWaiting: "שינוי לבדיקה",
  prepLeft: (n) => (n === 1 ? "דבר אחד להכין" : `${n} דברים להכין`),
  clashChip: "בדיקת זמנים",
  emptyTitle: "עדיין אין תאריכים בלוח",
  emptyBody: "הוסיפו את ההודעה מהגן או תאריך ידני. כל תאריך יופיע כאן עם מי שלוקח אותו.",
  addByHand: "הוספת תאריך ידנית",
  inspector: "התאריך שנבחר",
  noneSelected: "בחרו תאריך בלוח כדי לראות את הסיפור שלו.",
  backToBoard: "חזרה ללוח",
  whoTitle: "מי לוקח",
  pathTitle: "איפה זה עומד, כפי שנרשם",
  step: { added: "נוסף", asked: "נשאל", accepted: "יש מי שלוקח", done: "בוצע" },
  notRecorded: "לא נרשם",
  notYet: "עדיין לא",
  noAsk: "אף אחד לא נשאל",
  answered: { accepted: "אמר/ה כן", declined: "אמר/ה לא הפעם", closed: "הבקשה נסגרה" },
  byWho: (who) => `על ידי ${who}`,
  byYou: "על ידך",
  youTook: "לקחת את זה",
  youSaidYes: "אמרת כן",
  youWereAsked: "נשאלת",
  tookIt: (who) => `${who} לקח/ה את זה`,
  saidYes: (who) => `${who} אמר/ה כן`,
  askedWho: (who) => `${who} נשאל/ה`,
  changeLine: (when) => `הודעה חדשה יותר מזיזה את זה ל${when}. שום דבר לא משתנה עד שתחליטו.`,
  changeOpen: "בדיקת השינוי",
  fullHistory: (n) => (n === 1 ? "כל צעד שנרשם (1)" : `כל הצעדים שנרשמו (${n})`),
  connectedTitle: "כדאי לדעת",
  readMin: (n) => `${n} דקות קריאה`,
  askArbor: "לשאול את ארבור על התאריך הזה",
  askArborHint: "פותח את השאלה לארבור עם התאריך הזה. שום דבר לא נשלח עד שתשלחו.",
  askPrompt: (title, when, stand) => `לגבי "${title}" (${when}) בתוכנית המשפחתית שלנו — ${stand}. עזור לי לחשוב מי יכול לקחת את זה ומה צריך להכין.`,
  openFull: "פתיחת התאריך המלא",
  seeOnBoard: "לראות בלוח",
  sourceTitle: "מתוך ההודעה",
  scopeNote: "רק תאריכים מהתוכנית. ארבור לא קורא יומן של אף אחד ולא שולח דבר מהלוח.",
};

export const boardCopy: Record<"en" | "he", BoardCopy> = { en, he };
