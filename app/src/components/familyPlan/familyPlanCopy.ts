/**
 * Family plan v1 — every parent-facing string on the screen, EN and HE.
 *
 * Words (COPY-RULES): things are "dates"; a date "has an adult" or "nobody
 * yet"; a message to another adult is a request, to yourself a reminder;
 * Arbor's reading of a message is "Arbor draft · you decide" until kept.
 * Counts are figures with units, never a verdict, and nothing describes the
 * child. Reminders show in the app; H29 also sends asks and reminders to the
 * phone (lib/phoneAlerts, the line in components/phone/PhoneAlertsStatus).
 */
import { isolate } from "../../lib/i18n";

type Fn<A extends unknown[] = []> = (...a: A) => string;

export interface FamilyPlanCopy {
  pageTitle: string;
  guideLabel: string;
  stops: { who: string; dates: string; cameIn: string; standing: string };
  stopSub: { dates: Fn<[number]> };
  /** The guide's second lines (canvas V77): what each section shows. */
  guideSub: { who: string; dates: string; cameIn: string; standing: string };
  kicker: Fn<[string]>;
  isNew: string;
  startHere: string;
  figDates: Fn<[number]>;
  figWithAdult: Fn<[number]>;
  figNobody: string;
  figRange: Fn<[string, string]>;
  later: string;
  you: string;
  /** "you" inside a sentence ("Added by you"). */
  youMid: string;
  nobodyYet: string;
  legendHas: string;
  legendNone: string;
  tokenLabel: Fn<[string, string]>;
  stateHas: Fn<[string]>;
  /** The reader has it ("You have it"). */
  stateHasYou: string;
  stateAsked: Fn<[string]>;
  stateNone: string;
  whoTakes: string;
  askSomeone: string;
  openDate: string;
  datesTitle: string;
  datesSub: string;
  inDays: Fn<[number]>;
  today: string;
  tomorrow: string;
  dueOn: Fn<[string]>;
  askedAt: Fn<[string, string]>;
  noAnswer: string;
  emptyTitle: string;
  emptyBody: string;
  cameInTitle: string;
  addMessage: string;
  addDate: string;
  addToCalendar: string;
  calendarSaved: string;
  calendarShared: string;
  calendarUnavailable: string;
  theMessage: string;
  messagesKept: Fn<[number, number]>;
  noMessage: string;
  requestsReminders: string;
  /** The bell line (canvas N-Plan): what each dot is. */
  alineRequest: Fn<[string]>;
  alineReminder: Fn<[string, string]>;
  askedNoAnswer: string;
  whatChanged: string;
  noReminders: string;
  forYou: string;
  forAdult: Fn<[string]>;
  figRequests: Fn<[number]>;
  figReminders: Fn<[number]>;
  standingTitle: string;
  standingTile: string;
  asked: string;
  accepted: string;
  done: string;
  askedNone: string;
  acceptedNone: string;
  doneNone: string;
  datesEmpty: string;
  // review
  reviewTitle: string;
  reviewPaste: string;
  reviewPasteHint: string;
  reviewRead: string;
  reviewReading: string;
  reviewFound: Fn<[number, number]>;
  reviewNothing: string;
  reviewDraft: string;
  reviewTickHint: string;
  reviewAddToPlan: string;
  reviewAddN: Fn<[number]>;
  reviewNotNow: string;
  reviewEdit: string;
  reviewDone: string;
  reviewNoDate: string;
  reviewAddADate: string;
  reviewKeepAsPrep: string;
  reviewDuplicate: string;
  reviewChecked: string;
  reviewCheckedNone: string;
  reviewChange: string;
  reviewSaved: string;
  reviewEarlier: string;
  reviewIncoming: string;
  reviewChoose: string;
  reviewWaiting: string;
  reviewSkip: string;
  reviewInMessage: string;
  reviewDecide: string;
  reviewAskAgain: string;
  reviewIfApply: Fn<[string]>;
  reviewIfApplyNobody: string;
  reviewApply: string;
  reviewApplyAsk: Fn<[string]>;
  reviewKeepBoth: string;
  /** Hold a change to decide later ("One change to review"). */
  reviewLater: string;
  /** N-Plan-M: the phone's section names and heads. */
  stopsPhone: { change: string; found: string; alerts: string };
  changeHead: string;
  changeDraftFrom: Fn<[number, string]>;
  changeDraftAt: Fn<[string]>;
  reviewApplyAskAgain: string;
  reviewThings: Fn<[number]>;
  figFound: Fn<[number]>;
  figNoDate: Fn<[number]>;
  beforeAdd: string;
  keepsTitle: string;
  keepsSub: string;
  relDay: Fn<[number]>;
  whatThisDoes: string;
  ifYouApplyIt: string;
  doesRequest: Fn<[string, string]>;
  doesRequestSub: Fn<[string, string]>;
  doesReask: Fn<[string, string]>;
  doesReminder: Fn<[string]>;
  doesReminderSub: string;
  notAffected: Fn<[string]>;
  stillWhen: Fn<[string]>;
  versionsTitle: string;
  versionLine: Fn<[number, string]>;
  versionWaiting: string;
  versionsKeep: string;
  coCanYou: string;
  coFromMessage: Fn<[number]>;
  coYesTitle: string;
  coStepAsked: string;
  coStepAccepted: string;
  coStepDone: string;
  oneChangeToReview: string;
  staysNote: string;
  changeDraftOne: string;
  kindTags: Record<"deadline" | "event" | "join" | "note", string>;
  changeStill: Fn<[string]>;
  askSomeoneElse: string;
  reviewTheChange: string;
  lineOf: Fn<[number]>;
  prepWith: Fn<[string]>;
  foundOf: Fn<[number, number]>;
  reviewError: string;
  reviewBlocked: string;
  reviewCrisis: string;
  reviewTrialEnded: string;
  reviewQuota: string;
  reviewOffline: string;
  kinds: Record<"deadline" | "event" | "join" | "note", string>;
  // manual add & edit
  manualTitle: string;
  fieldName: string;
  fieldKind: string;
  fieldDay: string;
  fieldTime: string;
  fieldTimeHint: string;
  save: string;
  cancel: string;
  // ask
  askTitle: string;
  askOne: string;
  takeItYourself: string;
  coParent: string;
  /** H05 S3: an adult who left the family plan, by role only, mid-sentence ("Added by a co-parent"). */
  formerCoParent: string;
  formerCarer: string;
  invitedNotJoined: string;
  inviteCoParent: string;
  noteTo: Fn<[string]>;
  notePrefill: Fn<[string, string]>;
  askButton: Fn<[string]>;
  takeButton: string;
  askHint: string;
  askFlowNow: string;
  askFlowAsked: string;
  askFlowYes: string;
  // date detail
  hasIt: Fn<[string]>;
  confirmedFor: Fn<[string]>;
  prepTitle: string;
  prepAdd: string;
  prepPlaceholder: string;
  prepNone: string;
  fromTheMessage: string;
  historyTitle: string;
  historyKeeps: string;
  history: {
    added: Fn<[string]>; asked: Fn<[string, string]>; took: Fn<[string]>; accepted: Fn<[string, string]>; declined: Fn<[string]>;
    changed: Fn<[string]>; reminder_stopped: Fn<[string]>; request_closed: string; prep_added: Fn<[string]>; done: Fn<[string]>; cancelled: Fn<[string]>; edited: Fn<[string]>;
    /** H05 S3: the adult who had it is no longer in the family plan. */
    left: string;
  };
  markDone: string;
  cancelDate: string;
  editDate: string;
  versionLabel: Fn<[number]>;
  wasTime: Fn<[string]>;
  // receipts
  receipt: Record<"added" | "took" | "asked" | "changed" | "held" | "done" | "cancelled" | "prep" | "edited" | "undone" | "kept_note" | "withdrawn" | "usual", Fn<[number]>>;
  // D5 (Release 2): each adult's usual week, entered by a parent, never inferred
  usualLabel: string;
  usualNote: string;
  usualAdd: string;
  usualEdit: string;
  usualField: Fn<[string]>;
  usualHint: string;
  usualSave: string;
  usualClear: string;
  usualCancel: string;
  // H36 (Release 2): asking a carer who is not a parent
  carerSomeone: string;
  carerSomeoneSub: string;
  carerEmail: string;
  carerScope: string;
  carerSent: Fn<[string]>;
  carerCopy: string;
  carerCopied: string;
  carerDone: string;
  duplicatesSkipped: Fn<[number]>;
  undo: string;
  saveError: string;
  retry: string;
  loading: string;
  // co-parent side
  coTitle: string;
  coAsksYou: Fn<[string]>;
  coTakeIt: string;
  coCant: string;
  coYesMeans: string;
  coYesFor: Fn<[number]>;
  coAddCalendar: string;
  coChanged: string;
  coNoRequests: string;
  coPlanTitle: string;
  coYouHaveIt: string;
  coMarkDone: string;
  coDoneSaved: string;
  coError: string;
  coUnavailable: string;
  /* ── Arbor 2.0 Release 1: H05 inbox, H06 family week, H08 next two weeks, H36 task card ── */
  views: { label: string; weeks: string; inbox: string };
  crumb: Fn<[string]>;
  weekTitle: string;
  weekKicker: Fn<[string]>;
  phoneWeekTitle: string;
  figCovered: Fn<[number]>;
  figNeed: Fn<[number]>;
  figClash: Fn<[number]>;
  /** FAMILY-08: the coverage card's asked chip — dates asked of an adult, waiting for an answer (not yet covered). */
  figAsked: Fn<[number]>;
  /** FAMILY-08: the coverage card's line, "6 of 9 covered" — the fortnight's dates an adult has, a count of logistics. */
  coverOf: Fn<[number, number]>;
  legendWeek: string;
  laneWho: string;
  stateCovered: string;
  stateAskedShort: string;
  stateClash: string;
  stateDoneShort: string;
  clashWith: Fn<[string, string]>;
  queueTitle: string;
  queueNobody: string;
  queueAsked: Fn<[string]>;
  queueDeclined: Fn<[string]>;
  queueEmpty: string;
  selectedTitle: string;
  selectedNone: string;
  forChild: Fn<[string]>;
  askedWaiting: Fn<[string, string]>;
  askedRule: string;
  declinedOpen: Fn<[string, string]>;
  withdrawAsk: string;
  askReminder: Fn<[string]>;
  needsYou: Fn<[number]>;
  comingUp: string;
  everyone: string;
  onlyWhose: Fn<[string]>;
  /** The phone title when the reader filters to their own dates ("Only You's" reads wrong). */
  onlyYours: string;
  adultHas: Fn<[string, number]>;
  fortnightEmpty: string;
  filterEmpty: string;
  visitLine: Fn<[string]>;
  getReady: string;
  getReadyLeft: Fn<[number]>;
  getReadyHint: string;
  getReadyNone: string;
  caughtTitle: string;
  caught: { datesKept: Fn<[number]>; timesChanged: Fn<[number]>; toBring: Fn<[number]> };
  caughtNone: string;
  carryTitle: string;
  carryNote: string;
  openNextTwoWeeks: string;
  kindLabel: Record<"date" | "bring" | "pay" | "form" | "due", string>;
  payNote: string;
  bringNote: string;
  inboxTitle: string;
  inboxLead: string;
  inboxListTitle: string;
  inboxPasted: Fn<[string]>;
  inboxByHand: string;
  /** H26: a message shared to Arbor from a chat app. */
  inboxShared: Fn<[string]>;
  /** H26 / H30: the words box's label when they came in from outside the app. */
  inboundLabel: { share: string; voice: string };
  inboxStatus: Fn<[number, number]>;
  inboxEmpty: string;
  inboxFoot: string;
  itemsTitle: string;
  itemsSub: string;
  itemsEmpty: string;
  briefingTitle: string;
  briefingLabel: string;
  briefingTomorrow: Fn<[string]>;
  briefingTomorrowNone: string;
  briefingNeeds: Fn<[number]>;
  briefingNotDone: Fn<[string]>;
  briefingRule: string;
  neverTitle: string;
  never: string[];
  everyTick: string;
  timeSavedTitle: string;
  timeSavedBuckets: Record<"0" | "15" | "30" | "60", string>;
  timeSavedNote: string;
  timeSavedThanks: string;
  reviewSummary: Fn<[number, number]>;
  reviewMerged: string;
  reviewKeepN: Fn<[number]>;
  reviewEditFirst: string;
  historyWithdrawn: Fn<[string, string]>;
  coCanYouTake: Fn<[string]>;
  coHandBack: string;
  coHandBackNote: Fn<[string]>;
  coHandedBack: Fn<[string]>;
  coOnlyWhatYouNeed: string;
  coOnlyThis: Fn<[string]>;
  coDoneAt: Fn<[string]>;
  coIfChanges: string;
  /* ── AB-Family-D / AB-Family-Week (Design System 2030) ── */
  famCrumb: (place: string, when?: string) => string;
  readHero: string;
  readLead: string;
  readKicker: (via: "pasted" | "shared" | "hand" | "voice" | "email", kept: number, merged: number) => string;
  readHead: (n: number, need: number) => string;
  readBodyKept: string;
  readLinesTitle: string;
  readYourMessage: string;
  arborReadIt: string;
  sugNeeds: string;
  sugWith: string;
  reviewNotKept: string;
  sugPlain: string;
  briefingPending: string;
  sugMerged: string;
  pendingNote: string;
  pendingFrom: (via: "pasted" | "shared" | "voice") => string;
  heldKicker: (v: number) => string;
  landsTitle: (week: string) => string;
  landsNew: string;
  landsPlanned: string;
  landsSuggested: string;
  landsSuggestedN: (n: number) => string;
  landsToday: string;
  railInbox: string;
  mediumPasted: string;
  mediumShared: string;
  mediumVoice: string;
  mediumEmail: string;
  outcomeRead: (kept: number, need: number) => string;
  outcomePlanned: (what: string) => string;
  railFoot: string;
  usualTitle: string;
  usualSub: string;
  usualRail: string;
  usualNoneYet: string;
  briefingPreview: (time: string) => string;
  weekTitleA: string;
  weekTitleEm: string;
  suggestsTitle: string;
  suggestsFrom: (who: string, line: string, day: string) => string;
  suggestsTwo: (whoA: string, whoB: string) => string;
  suggestsNone: string;
  askWho: (who: string) => string;
  railReady: string;
  railReadyNone: string;
  railReminders: string;
  remindEvening: (at: string, who: string) => string;
  remindAsk: (at: string) => string;
  remindFamily: string;
  eveningCard: (time: string) => string;
  eveningCardBody: string;
  needDecision: (n: number) => string;
  inWeek: string;
  briefingOffer: (time: string) => string;
  briefingChoose: string;
  briefingSet: (time: string) => string;
  briefingTimeLabel: string;
  portraitTitle: (name: string) => string;
  portraitSub: string;
  portraitCta: (name: string) => string;
}

const en: FamilyPlanCopy = {
  pageTitle: "The family plan",
  guideLabel: "On this page",
  stops: { who: "Who has what", dates: "The dates", cameIn: "What came in", standing: "Where each thing stands" },
  stopSub: {
    dates: (n) => (n ? "soonest first" : "none yet"),
  },
  guideSub: { who: "the week, by day", dates: "soonest first", cameIn: "message, change, reminders", standing: "asked, accepted, done" },
  kicker: (range) => `Who has what · ${range}`,
  isNew: "New",
  startHere: "Start here",
  figDates: (n) => (n === 1 ? "date" : "dates"),
  figWithAdult: () => "with an adult",
  figNobody: "nobody yet",
  figRange: (a, b) => (a === b ? a : `${a} to ${b}`),
  later: "Later",
  you: "You",
  youMid: "you",
  nobodyYet: "Nobody yet",
  legendHas: "an adult has it",
  legendNone: "nobody yet",
  tokenLabel: (title, state) => `${title}, ${state}`,
  stateHas: (who) => `${who} has it`,
  stateHasYou: "You have it",
  stateAsked: (who) => `asked ${who}, no answer yet`,
  stateNone: "nobody yet",
  whoTakes: "Who takes this?",
  askSomeone: "Ask someone",
  openDate: "Open",
  datesTitle: "The dates",
  datesSub: "soonest first",
  inDays: (n) => `In ${n} ${n === 1 ? "day" : "days"}`,
  today: "Today",
  tomorrow: "Tomorrow",
  dueOn: (day) => `Due ${day}`,
  askedAt: (who, at) => `Asked ${who} ${at}.`,
  noAnswer: "No answer yet.",
  emptyTitle: "Nothing in the plan yet",
  emptyBody: "Paste a message from the kindergarten, or add a date yourself. Nothing joins the plan until you keep it.",
  cameInTitle: "What came in",
  addMessage: "Add a school message",
  addDate: "Add a date",
  addToCalendar: "Add to my calendar",
  calendarSaved: "Calendar file saved",
  calendarShared: "Calendar file ready to share",
  calendarUnavailable: "The calendar file could not be saved on this device",
  theMessage: "The message",
  messagesKept: (dates, msgs) => `${dates} ${dates === 1 ? "date" : "dates"} kept from ${msgs} ${msgs === 1 ? "message" : "messages"}`,
  noMessage: "No message yet. Paste one and Arbor drafts the dates it finds; you decide what joins the plan.",
  requestsReminders: "Requests and reminders",
  alineRequest: (who) => `request to ${who}, sent in Arbor`,
  alineReminder: (title, forWho) => `reminder for ${title}, ${forWho}`,
  askedNoAnswer: "Asked, no answer yet.",
  whatChanged: "What changed",
  noReminders: "No reminders queued.",
  forYou: "for you",
  forAdult: (who) => `for ${who}`,
  figRequests: (n) => (n === 1 ? "request with no answer" : "requests with no answer"),
  figReminders: (n) => (n === 1 ? "reminder queued" : "reminders queued"),
  standingTitle: "Where each thing stands",
  standingTile: "Asked, accepted, done",
  asked: "Asked",
  accepted: "Accepted",
  done: "Done",
  askedNone: "Nothing waiting for an answer.",
  acceptedNone: "No date has an adult yet.",
  doneNone: "Nothing yet. The adult who has it marks it.",
  datesEmpty: "No dates yet.",
  reviewTitle: "School message",
  reviewPaste: "Paste the message",
  reviewPasteHint: "Arbor reads it for dates and keeps only the lines a kept date came from, never the whole message.",
  reviewRead: "Find the dates",
  reviewReading: "Reading the message…",
  reviewFound: (dated, notes) => `${dated} ${dated === 1 ? "date" : "dates"} found${notes ? `, ${notes} ${notes === 1 ? "note" : "notes"} with no date` : ""}`,
  reviewNothing: "Arbor found no dates in this message. You can add one yourself.",
  reviewDraft: "Arbor draft · you decide",
  reviewTickHint: "tick what joins the plan",
  reviewAddToPlan: "Add to the plan",
  reviewAddN: (n) => (n === 1 ? "Add 1 to the family plan" : `Add ${n} to the family plan`),
  reviewNotNow: "Not now",
  reviewEdit: "Edit",
  reviewDone: "Done",
  reviewNoDate: "No date in the message. Arbor does not guess one.",
  reviewAddADate: "Add a date",
  reviewKeepAsPrep: "Keep as prep",
  reviewDuplicate: "Already in your plan: it will not be added twice.",
  reviewChecked: "Checked against your plan",
  reviewCheckedNone: "None of these is already in it.",
  reviewChange: "Possible change",
  reviewSaved: "In your plan",
  reviewEarlier: "Earlier in this message",
  reviewIncoming: "New message",
  reviewChoose: "Which date should change?",
  reviewWaiting: "This date has a change waiting for review. Resolve it before applying another.",
  reviewSkip: "Skip this one",
  reviewInMessage: "Already listed in this message",
  reviewDecide: "Choose what to do with each possible change before saving.",
  reviewAskAgain: "The other adult will need to accept these details again.",
  reviewIfApply: (who) => `If you apply it, ${who} needs to confirm the new details. The old reminder stops.`,
  reviewIfApplyNobody: "If you apply it, the reminder will follow the updated date.",
  reviewApply: "Apply the change",
  reviewApplyAsk: (who) => `Apply and ask ${who} again`,
  reviewKeepBoth: "Keep both dates",
  reviewLater: "Review it later",
  stopsPhone: { change: "Change", found: "Found", alerts: "Reminders" },
  changeHead: "One change to review",
  changeDraftFrom: (v, at) => `Arbor draft · from version ${v} of the message, ${at}`,
  changeDraftAt: (at) => `Arbor draft · ${at}`,
  reviewApplyAskAgain: "Apply and ask again",
  reviewThings: (n) => (n === 1 ? "One thing in this message" : `${["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][n] ?? n} things in this message`),
  figFound: (n) => (n === 1 ? "date found" : "dates found"),
  figNoDate: (n) => (n === 1 ? "note with no date" : "notes with no date"),
  beforeAdd: "Before you add",
  keepsTitle: "Arbor keeps the lines it used",
  keepsSub: "Not the whole message.",
  relDay: (n) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : n > 1 ? `In ${n} days` : `${-n} days ago`),
  whatThisDoes: "What this does",
  ifYouApplyIt: "if you apply it",
  doesRequest: (who, old) => `The request to ${who} was for ${old}`,
  doesRequestSub: (old, nw) => `It closes. A yes to ${old} would not count for ${nw}.`,
  doesReask: (who, nw) => `${who} is asked again, for ${nw}`,
  doesReminder: (when) => `The reminder for ${when} stops`,
  doesReminderSub: "It stops when you apply the change. The next one follows the new time.",
  notAffected: (title) => `${title} is not affected`,
  stillWhen: (when) => `Still ${when}.`,
  versionsTitle: "Versions",
  versionLine: (v, what) => `Version ${v} · ${what}`,
  versionWaiting: "waiting for you",
  versionsKeep: "Both versions stay with the plan. Nothing is replaced silently.",
  coCanYou: "Can you take this?",
  coFromMessage: (v) => `From the kindergarten's message, version ${v}`,
  coYesTitle: "What your yes means",
  coStepAsked: "Asked. Not yours yet.",
  coStepAccepted: "Yours once you say yes.",
  coStepDone: "You mark it after the date.",
  oneChangeToReview: "Arbor draft · one change to review",
  staysNote: "No date in the message: it stays a note",
  changeDraftOne: "Arbor draft · one thing changed",
  kindTags: { deadline: "Deadline", event: "Event", join: "Event", note: "Note" },
  changeStill: (when) => `Still ${when} in your plan until you apply it.`,
  askSomeoneElse: "Ask someone else",
  reviewTheChange: "Review the change",
  lineOf: (n) => `line ${n} of the message`,
  prepWith: (title) => `To bring, with ${title}`,
  foundOf: (i, n) => `Found ${i} of ${n}`,
  reviewError: "Arbor could not read the message just now. Try again, or add the dates yourself.",
  reviewBlocked: "Arbor could not safely draft from this message. Add the dates yourself.",
  reviewCrisis: "This message may need more than a plan. Safety & urgent help is in the top bar.",
  reviewTrialEnded: "Your trial has ended. You can still add dates by hand. Reading a new message requires an active subscription.",
  reviewQuota: "Arbor has reached its limit for now. Add the dates yourself, or try again later.",
  reviewOffline: "You are offline. Add the dates yourself, or try again when you are back online.",
  kinds: { deadline: "Deadline", event: "Event", join: "A parent is asked to join", note: "Note" },
  manualTitle: "Add a date",
  fieldName: "What it is",
  fieldKind: "Kind",
  fieldDay: "Day",
  fieldTime: "Time",
  fieldTimeHint: "Leave empty when there is no time.",
  save: "Save",
  cancel: "Cancel",
  askTitle: "Who takes this?",
  askOne: "Ask one person",
  takeItYourself: "Take it yourself",
  coParent: "Co-parent",
  formerCoParent: "a co-parent",
  formerCarer: "a carer",
  invitedNotJoined: "Invited, not joined",
  inviteCoParent: "Invite a co-parent",
  noteTo: (who) => `Your note to ${who}`,
  notePrefill: (title, when) => `Can you take ${title} on ${when}?`,
  askButton: (who) => `Ask ${who}`,
  takeButton: "I'll take it",
  askHint: "They get it in Arbor. It stays open until they say yes.",
  askFlowNow: "Now: nobody yet",
  askFlowAsked: "When you ask: asked, no answer yet",
  askFlowYes: "Only on their yes: they have it",
  hasIt: (who) => `${who} has it`,
  confirmedFor: (when) => `confirmed for ${when}`,
  prepTitle: "To prepare",
  prepAdd: "Add",
  prepPlaceholder: "A form to return, something to bring",
  prepNone: "Nothing to prepare yet.",
  fromTheMessage: "From the kindergarten's message",
  historyTitle: "How it got here",
  historyKeeps: "The history stays with the plan.",
  history: {
    added: (who) => `Added by ${who}`,
    asked: (who, to) => `${who} asked ${to}`,
    took: (who) => `${who} took it`,
    accepted: (who, ver) => `${who} said yes, ${ver}`,
    declined: (who) => `${who} can't take it`,
    changed: (old) => `Moved from ${old}`,
    reminder_stopped: (old) => `The reminder for ${old} stopped`,
    request_closed: "The open request closed",
    prep_added: (who) => `${who} added something to prepare`,
    done: (who) => `${who} marked it done`,
    cancelled: (who) => `${who} cancelled it`,
    edited: (who) => `${who} edited it`,
    left: "The adult who had it left the family plan, so it is open again",
  },
  markDone: "Mark as done",
  cancelDate: "Cancel this date",
  editDate: "Edit",
  versionLabel: (n) => `version ${n}`,
  wasTime: (old) => `was ${old}`,
  receipt: {
    added: (n) => (n === 1 ? "1 date added to the family plan" : `${n} dates added to the family plan`),
    took: () => "You have it",
    asked: () => "Request sent in Arbor",
    changed: () => "Change applied",
    held: () => "Kept to review",
    done: () => "Marked as done",
    cancelled: () => "Date cancelled",
    prep: () => "Added to prepare",
    edited: () => "Date saved",
    undone: () => "Undone",
    kept_note: () => "Kept as prep",
    withdrawn: () => "Ask withdrawn",
    usual: () => "Usual week saved",
  },
  usualLabel: "Usually",
  usualNote: "Each adult's usual week, as it was entered here. Arbor never reads a calendar and never guesses.",
  usualAdd: "Add their usual week",
  usualEdit: "Change",
  usualField: (name) => `Usual week · ${name}`,
  usualHint: "For example: free Thursday mornings, and pickups on Sundays",
  usualSave: "Save",
  usualClear: "Remove it",
  usualCancel: "Cancel",
  carerSomeone: "Someone who isn't a parent",
  carerSomeoneSub: "A grandparent or a sitter, for this one",
  carerEmail: "Their email",
  carerScope: "They see this one task, its instructions and \u201cPicked up\u201d, not your child's records, Care or the plan. Their access ends when it's done.",
  carerSent: (name) => `Asked ${name}. Send them this link; it opens this one task after they sign in.`,
  carerCopy: "Copy the link",
  carerCopied: "Link copied",
  carerDone: "Done",
  duplicatesSkipped: (n) => (n === 1 ? "1 was already in your plan" : `${n} were already in your plan`),
  undo: "Undo",
  saveError: "That did not save. Try again.",
  retry: "Try again",
  loading: "Loading the family plan…",
  coTitle: "Family plan",
  coAsksYou: (who) => `${who} asks you`,
  coTakeIt: "I'll take it",
  coCant: "Can't this time",
  coYesMeans: "If the kindergarten changes it, Arbor asks you again.",
  coYesFor: (n) => `Your yes is for version ${n}.`,
  coAddCalendar: "Add it to my calendar when I say yes",
  coChanged: "This date changed since you were asked. Here is the new version.",
  coNoRequests: "No requests for you right now.",
  coPlanTitle: "This week's dates",
  coYouHaveIt: "You have it",
  coMarkDone: "Mark as done",
  coDoneSaved: "Marked as done",
  coError: "That did not save. Try again.",
  coUnavailable: "The family plan is not available right now.",
  views: { label: "Family views", weeks: "Next two weeks", inbox: "Inbox" },
  crumb: (place) => `Family plan › ${place}`,
  weekTitle: "The family week",
  weekKicker: (range) => `Next two weeks · ${range}`,
  phoneWeekTitle: "What needs you, then what's coming",
  figCovered: () => "covered",
  figNeed: () => "need someone",
  figClash: (n) => (n === 1 ? "clash" : "clashes"),
  figAsked: () => "asked, waiting",
  coverOf: (n, m) => `${n} of ${m} covered`,
  legendWeek: "Colour is the state, the row is the person. Tap any date.",
  laneWho: "Who",
  stateCovered: "Covered",
  stateAskedShort: "Asked",
  stateClash: "Clash",
  stateDoneShort: "Done",
  clashWith: (title, who) => `Same time as ${title} (${who})`,
  queueTitle: "Needs someone",
  queueNobody: "Nobody has it yet",
  queueAsked: (who) => `Asked ${who} · waiting for an answer`,
  queueDeclined: (who) => `${who} said “not this one”`,
  queueEmpty: "Every date in the next two weeks has an adult.",
  selectedTitle: "The date",
  selectedNone: "Tap a date in the week to see it here.",
  forChild: (name) => `For ${name}`,
  askedWaiting: (who, at) => `Asked ${who} · ${at}`,
  askedRule: "Not theirs until they say yes, so the date still counts as open. No answer by 18:00 the day before, and Arbor tells you once.",
  declinedOpen: (who, at) => `${who} said “not this one” at ${at}, so it is open again.`,
  withdrawAsk: "Withdraw the ask",
  askReminder: (title) => `No answer yet for ${title}`,
  needsYou: (n) => `Needs you · ${n}`,
  comingUp: "Coming up",
  everyone: "Everyone",
  onlyWhose: (who) => `Only ${who}'s`,
  onlyYours: "Only yours",
  adultHas: (who, n) => `${who} has · ${n}`,
  fortnightEmpty: "Nothing in the next two weeks yet.",
  filterEmpty: "Nothing for this adult in the next two weeks.",
  visitLine: (role) => `Visit · ${role}`,
  getReady: "Get ready, by day",
  getReadyLeft: (n) => `${n} to do`,
  getReadyHint: "Tick it here or on the date.",
  getReadyNone: "Nothing to get ready in the next two weeks.",
  caughtTitle: "Arbor caught this week",
  caught: {
    datesKept: (n) => (n === 1 ? "date kept" : "dates kept"),
    timesChanged: (n) => (n === 1 ? "time changed" : "times changed"),
    toBring: (n) => (n === 1 ? "thing to bring" : "things to bring"),
  },
  caughtNone: "Nothing kept from a message this week.",
  carryTitle: "Who's carrying the fortnight",
  carryNote: "A count of dates each adult has taken, to plan fairly. Not a score.",
  openNextTwoWeeks: "Next two weeks",
  kindLabel: { date: "Date", bring: "Bring", pay: "Pay", form: "Form", due: "Due" },
  payNote: "A reminder; Arbor never pays",
  bringNote: "Goes with whoever takes it",
  inboxTitle: "The family inbox",
  inboxLead: "Paste a school message and Arbor drafts what to do from it, each item linked to its line. Nothing joins the plan until you keep it.",
  inboxListTitle: "What came in",
  inboxPasted: (at) => `Pasted message · ${at}`,
  inboxByHand: "Added by hand",
  inboxShared: (at) => `Shared from a chat · ${at}`,
  inboundLabel: { share: "The message you shared", voice: "Your words, as heard" },
  inboxStatus: (kept, need) => (need ? `${kept} in the plan · ${need} need someone` : `${kept} in the plan`),
  inboxEmpty: "Nothing has come in yet.",
  inboxFoot: "Paste a message from the class chat or an email.",
  itemsTitle: "What Arbor read",
  itemsSub: "each item from its line",
  itemsEmpty: "Pick a message to see its items.",
  briefingTitle: "The evening line",
  briefingLabel: "This evening, in Arbor",
  briefingTomorrow: (list) => `Tomorrow: ${list}.`,
  briefingTomorrowNone: "Nothing in the plan tomorrow.",
  briefingNeeds: (n) => (n === 1 ? "1 date still needs someone." : `${n} dates still need someone.`),
  briefingNotDone: (title) => `${title} isn't marked done yet.`,
  briefingRule: "At most one a day, never between 21:00 and 07:00. In the app until phone alerts are on.",
  neverTitle: "Arbor never",
  never: ["Pays or moves money", "Writes to school for you", "Marks a thing done", "Invents a date"],
  everyTick: "Every item links to its line; every tick names the adult and the time.",
  timeSavedTitle: "Time it saved you this week",
  timeSavedBuckets: { "0": "None", "15": "15 min", "30": "30 min", "60": "An hour or more" },
  timeSavedNote: "One tap, once a week. Skipping is fine.",
  timeSavedThanks: "Thanks. Asked once a week at most.",
  reviewSummary: (n, m) => `${n} new ${n === 1 ? "thing" : "things"}, ${m} already planned`,
  reviewMerged: "Already in your plan · not added twice",
  reviewKeepN: (n) => (n === 1 ? "Keep it in the plan" : `Keep all ${n} in the plan`),
  reviewEditFirst: "Edit first",
  historyWithdrawn: (who, to) => `${who} withdrew the ask to ${to}`,
  coCanYouTake: (title) => `Can you take ${title}?`,
  coHandBack: "Hand it back",
  coHandBackNote: (owner) => `Handing back returns it to Nobody yet, and ${owner} sees it at once.`,
  coHandedBack: (owner) => `Handed back. ${owner} sees it as nobody yet.`,
  coOnlyWhatYouNeed: "After yes, only what you need",
  coOnlyThis: (child) => `You see this date, not ${child}'s record.`,
  coDoneAt: (at) => `Done · ${at}`,
  coIfChanges: "If something changes",
  famCrumb: (place, when) => `Family › ${place}${when ? ` · ${when}` : ""}`,
  readHero: "A message, read for you",
  readLead: "The family assistant: paste or share a message, and Arbor turns it into a plan, reminds the right adult and follows it through.",
  readKicker: (via, kept, merged) => `Arbor read the ${via === "email" ? "pasted email" : via === "voice" ? "voice note" : via === "shared" ? "shared message" : via === "hand" ? "dates you added" : "message"} · ${kept} ${kept === 1 ? "thing" : "things"} kept${merged ? `, ${merged} already planned` : ""}`,
  readHead: (n, need) => `${n === 1 ? "One thing" : `${["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][n] ?? n} things`} to do, each linked to its line. ${need === 0 ? "Each has an adult." : need === 1 ? "One needs someone." : `${need} need someone.`}`,
  readBodyKept: "Kept by you. Each item is in the plan with its line; tap one to open it.",
  readLinesTitle: "The lines Arbor read",
  readYourMessage: "Your message",
  arborReadIt: "Arbor read it",
  sugNeeds: "suggested · needs someone",
  sugWith: "suggested · goes with it",
  reviewNotKept: "not kept",
  sugPlain: "suggested",
  briefingPending: "Nothing yet: suggestions never reach the evening line until you keep them.",
  sugMerged: "merged, not added twice",
  pendingNote: "Suggested, not saved yet. Nothing joins the plan until you keep it, and a repeat joins the date you already have instead of making a second one.",
  pendingFrom: (via) => (via === "shared" ? "Arbor read the shared message" : via === "voice" ? "Arbor read your words" : "Arbor read the message"),
  heldKicker: (v) => `Version ${v} · one thing changed`,
  landsTitle: (week) => `Where it lands · week of ${week}`,
  landsNew: "new from the message",
  landsPlanned: "already planned",
  landsSuggested: "Suggested",
  landsSuggestedN: (n) => `${n}, not saved yet`,
  landsToday: "today",
  railInbox: "In the family inbox",
  mediumPasted: "Pasted message",
  mediumShared: "Shared from a chat",
  mediumVoice: "Voice note",
  mediumEmail: "Pasted email",
  outcomeRead: (kept, need) => `Read · ${kept} kept${need ? `, ${need} ${need === 1 ? "needs" : "need"} someone` : ""}`,
  outcomePlanned: (what) => `Planned · ${what}`,
  railFoot: "Paste an email or message, share from a chat, or dictate a note on a supported device.",
  usualTitle: "Your usual week",
  usualSub: "entered once · repeats",
  usualRail: "Arbor suggests owners from this, never from anyone's calendar.",
  usualNoneYet: "Nothing entered yet",
  briefingPreview: (time) => `${time} · Tonight’s evening line`,
  weekTitleA: "The family week,",
  weekTitleEm: "covered",
  suggestsTitle: "Arbor suggests",
  suggestsFrom: (who, line, day) => `${who}'s usual week says “${line}”, and nothing else of theirs is in the plan on ${day}. Ask ${who}? Asking is not accepting.`,
  suggestsTwo: (a, b) => `${b} also has a usual week entered. Arbor suggests from what you entered; it never reads anyone's calendar.`,
  suggestsNone: "No usual week is entered yet, so Arbor has no one to suggest. Ask an adult, or take it yourself.",
  askWho: (who) => `Ask ${who}`,
  railReady: "To get ready",
  railReadyNone: "Nothing to prepare for this one.",
  railReminders: "Reminders",
  remindEvening: (at, who) => `${at}: one reminder to ${who}.`,
  remindAsk: (at) => `No answer by ${at}, and Arbor tells you once.`,
  remindFamily: "the family",
  eveningCard: (time) => `${time} · The evening line`,
  eveningCardBody: "Every evening in Arbor: tomorrow's dates, who has each, and anything still open.",
  needDecision: (n) => (n === 1 ? "1 date needs a decision" : `${n} dates need a decision`),
  inWeek: "in the week",
  briefingOffer: (time) => `One evening line a day, at ${time}?`,
  briefingChoose: "Choose a time",
  briefingSet: (time) => `Set for ${time}. It only sets a time; nothing is sent.`,
  briefingTimeLabel: "Evening line time",
  portraitTitle: (name) => `${isolate(name)}'s portrait starts when you tell Arbor about ${isolate(name)}`,
  portraitSub: "Two minutes, by voice or typing, when you're ready.",
  portraitCta: (name) => `Tell Arbor about ${name}`,
};

const he: FamilyPlanCopy = {
  pageTitle: "התוכנית המשפחתית",
  guideLabel: "בעמוד הזה",
  stops: { who: "מי לוקח מה", dates: "התאריכים", cameIn: "מה הגיע", standing: "איפה כל דבר עומד" },
  stopSub: {
    dates: (n) => (n ? "הקרוב ביותר קודם" : "עוד אין"),
  },
  guideSub: { who: "השבוע, לפי יום", dates: "הקרוב ביותר קודם", cameIn: "הודעה, שינוי, תזכורות", standing: "נשלח, אושר, בוצע" },
  kicker: (range) => `מי לוקח מה · ${range}`,
  isNew: "חדש",
  startHere: "מתחילים כאן",
  figDates: (n) => (n === 1 ? "תאריך" : "תאריכים"),
  figWithAdult: () => "עם מבוגר",
  figNobody: "עוד בלי מבוגר",
  figRange: (a, b) => (a === b ? a : `${a} עד ${b}`),
  later: "בהמשך",
  you: "את/ה",
  youMid: "את/ה",
  nobodyYet: "עוד אף אחד",
  legendHas: "אצל מבוגר",
  legendNone: "עוד אף אחד",
  tokenLabel: (title, state) => `${title}, ${state}`,
  stateHas: (who) => `אצל ${who}`,
  stateHasYou: "אצלך",
  stateAsked: (who) => `נשלחה בקשה ל${who}, עוד אין תשובה`,
  stateNone: "עוד אף אחד",
  whoTakes: "מי לוקח את זה?",
  askSomeone: "לבקש ממישהו",
  openDate: "פתיחה",
  datesTitle: "התאריכים",
  datesSub: "הקרוב ביותר קודם",
  inDays: (n) => (n === 1 ? "בעוד יום" : `בעוד ${n} ימים`),
  today: "היום",
  tomorrow: "מחר",
  dueOn: (day) => `עד ${day}`,
  askedAt: (who, at) => `נשלחה בקשה ל${who} ${at}.`,
  noAnswer: "עוד אין תשובה.",
  emptyTitle: "עוד אין כלום בתוכנית",
  emptyBody: "הדביקו הודעה מהגן, או הוסיפו תאריך בעצמכם. שום דבר לא נכנס לתוכנית עד שתשמרו.",
  cameInTitle: "מה הגיע",
  addMessage: "הוספת הודעה מהגן",
  addDate: "הוספת תאריך",
  addToCalendar: "הוספה ליומן שלי",
  calendarSaved: "קובץ היומן נשמר",
  calendarShared: "קובץ היומן מוכן לשיתוף",
  calendarUnavailable: "לא ניתן לשמור את קובץ היומן במכשיר הזה",
  theMessage: "ההודעה",
  messagesKept: (dates, msgs) => `${dates === 1 ? "תאריך אחד נשמר" : `${dates} תאריכים נשמרו`} מ${msgs === 1 ? "הודעה אחת" : `${msgs} הודעות`}`,
  noMessage: "עוד אין הודעה. הדביקו אחת וארבור ינסח את התאריכים שהוא מוצא; אתם מחליטים מה נכנס לתוכנית.",
  requestsReminders: "בקשות ותזכורות",
  alineRequest: (who) => `בקשה ל${who}, נשלחה בארבור`,
  alineReminder: (title, forWho) => `תזכורת ל${title}, ${forWho}`,
  askedNoAnswer: "נשלחה בקשה, עוד אין תשובה.",
  whatChanged: "מה השתנה",
  noReminders: "אין תזכורות ממתינות.",
  forYou: "בשבילך",
  forAdult: (who) => `בשביל ${who}`,
  figRequests: (n) => (n === 1 ? "בקשה בלי תשובה" : "בקשות בלי תשובה"),
  figReminders: (n) => (n === 1 ? "תזכורת ממתינה" : "תזכורות ממתינות"),
  standingTitle: "איפה כל דבר עומד",
  standingTile: "נשלח, אושר, בוצע",
  asked: "נשלח",
  accepted: "אושר",
  done: "בוצע",
  askedNone: "אין בקשה שמחכה לתשובה.",
  acceptedNone: "עוד אין תאריך עם מבוגר.",
  doneNone: "עוד כלום. המבוגר שלקח מסמן.",
  datesEmpty: "עוד אין תאריכים.",
  reviewTitle: "הודעה מהגן",
  reviewPaste: "הדביקו את ההודעה",
  reviewPasteHint: "ארבור קורא אותה כדי למצוא תאריכים ושומר רק את השורות שמהן הגיעו התאריכים שנשמרו, לא את כל ההודעה.",
  reviewRead: "מציאת התאריכים",
  reviewReading: "קורא את ההודעה…",
  reviewFound: (dated, notes) => `${dated === 1 ? "נמצא תאריך אחד" : `נמצאו ${dated} תאריכים`}${notes ? `, ${notes === 1 ? "הערה אחת" : `${notes} הערות`} בלי תאריך` : ""}`,
  reviewNothing: "ארבור לא מצא תאריכים בהודעה הזאת. אפשר להוסיף תאריך בעצמכם.",
  reviewDraft: "טיוטה של ארבור · אתם מחליטים",
  reviewTickHint: "סמנו מה נכנס לתוכנית",
  reviewAddToPlan: "להוסיף לתוכנית",
  reviewAddN: (n) => (n === 1 ? "הוספת תאריך אחד לתוכנית" : `הוספת ${n} לתוכנית המשפחתית`),
  reviewNotNow: "לא עכשיו",
  reviewEdit: "עריכה",
  reviewDone: "סיום",
  reviewNoDate: "אין תאריך בהודעה. ארבור לא מנחש.",
  reviewAddADate: "הוספת תאריך",
  reviewKeepAsPrep: "לשמור כהכנה",
  reviewDuplicate: "כבר בתוכנית שלכם: לא יתווסף פעמיים.",
  reviewChecked: "נבדק מול התוכנית שלכם",
  reviewCheckedNone: "אף אחד מאלה עוד לא נמצא בה.",
  reviewChange: "שינוי אפשרי",
  reviewSaved: "בתוכנית שלכם",
  reviewEarlier: "מוקדם יותר בהודעה הזו",
  reviewIncoming: "הודעה חדשה",
  reviewChoose: "איזה מועד לעדכן?",
  reviewWaiting: "כבר יש שינוי שמחכה לבדיקה במועד הזה. בדקו אותו לפני עדכון נוסף.",
  reviewSkip: "לדלג על הפריט הזה",
  reviewInMessage: "כבר מופיע בהודעה הזו",
  reviewDecide: "בחרו מה לעשות בכל שינוי אפשרי לפני השמירה.",
  reviewAskAgain: "המבוגר השני יצטרך לאשר מחדש את הפרטים.",
  reviewIfApply: (who) => `אם תעדכנו, נבקש מ${who} לאשר מחדש את הפרטים. התזכורת הישנה תיעצר.`,
  reviewIfApplyNobody: "אם תעדכנו, התזכורת תותאם למועד המעודכן.",
  reviewApply: "עדכון השינוי",
  reviewApplyAsk: (who) => `לעדכן ולבקש שוב מ${who}`,
  reviewKeepBoth: "לשמור את שני התאריכים",
  reviewLater: "לבדוק אחר כך",
  stopsPhone: { change: "שינוי", found: "נמצא", alerts: "תזכורות" },
  changeHead: "שינוי אחד לבדיקה",
  changeDraftFrom: (v, at) => `טיוטה של ארבור · מגרסה ${v} של ההודעה, ${at}`,
  changeDraftAt: (at) => `טיוטה של ארבור · ${at}`,
  reviewApplyAskAgain: "לעדכן ולבקש שוב",
  reviewThings: (n) => (n === 1 ? "דבר אחד בהודעה הזאת" : `${n} דברים בהודעה הזאת`),
  figFound: (n) => (n === 1 ? "תאריך נמצא" : "תאריכים נמצאו"),
  figNoDate: (n) => (n === 1 ? "הערה בלי תאריך" : "הערות בלי תאריך"),
  beforeAdd: "לפני שמוסיפים",
  keepsTitle: "ארבור שומר את השורות שבהן השתמש",
  keepsSub: "לא את כל ההודעה.",
  relDay: (n) => (n === 0 ? "היום" : n === 1 ? "מחר" : n === -1 ? "אתמול" : n > 1 ? `בעוד ${n} ימים` : `לפני ${-n} ימים`),
  whatThisDoes: "מה זה עושה",
  ifYouApplyIt: "אם מעדכנים",
  doesRequest: (who, old) => `הבקשה ל${who} הייתה ל־${old}`,
  doesRequestSub: (old, nw) => `היא נסגרת. "כן" ל־${old} לא נחשב ל־${nw}.`,
  doesReask: (who, nw) => `נבקש שוב מ${who}, ל־${nw}`,
  doesReminder: (when) => `התזכורת ל־${when} נעצרת`,
  doesReminderSub: "היא נעצרת כשמעדכנים את השינוי. התזכורת הבאה הולכת לפי הזמן החדש.",
  notAffected: (title) => `${title} לא משתנה`,
  stillWhen: (when) => `עדיין ${when}.`,
  versionsTitle: "גרסאות",
  versionLine: (v, what) => `גרסה ${v} · ${what}`,
  versionWaiting: "מחכה לכם",
  versionsKeep: "שתי הגרסאות נשמרות בתוכנית. שום דבר לא מוחלף בשקט.",
  coCanYou: "תוכלו לקחת את זה?",
  coFromMessage: (v) => `מההודעה של הגן, גרסה ${v}`,
  coYesTitle: "מה ה״כן״ שלכם אומר",
  coStepAsked: "נשאלתם. עוד לא שלכם.",
  coStepAccepted: "שלכם ברגע שתגידו כן.",
  coStepDone: "אתם מסמנים אחרי התאריך.",
  oneChangeToReview: "טיוטה של ארבור · שינוי אחד לבדיקה",
  staysNote: "אין תאריך בהודעה: נשאר כהערה",
  changeDraftOne: "טיוטה של ארבור · דבר אחד השתנה",
  kindTags: { deadline: "מועד אחרון", event: "אירוע", join: "אירוע", note: "הערה" },
  changeStill: (when) => `בתוכנית שלכם עדיין ${when} עד שתעדכנו.`,
  askSomeoneElse: "לבקש ממישהו אחר",
  reviewTheChange: "בדיקת השינוי",
  lineOf: (n) => `שורה ${n} בהודעה`,
  prepWith: (title) => `להביא, ל${title}`,
  foundOf: (i, n) => `נמצא ${i} מתוך ${n}`,
  reviewError: "ארבור לא הצליח לקרוא את ההודעה כרגע. נסו שוב, או הוסיפו את התאריכים בעצמכם.",
  reviewBlocked: "ארבור לא יכול לנסח בבטחה מההודעה הזאת. הוסיפו את התאריכים בעצמכם.",
  reviewCrisis: "ייתכן שההודעה הזאת צריכה יותר מתוכנית. בטיחות ועזרה דחופה נמצאים בסרגל העליון.",
  reviewTrialEnded: "תקופת הניסיון הסתיימה. עדיין אפשר להוסיף תאריכים ידנית. כדי שארבור יקרא הודעה חדשה יש צורך במנוי פעיל.",
  reviewQuota: "ארבור הגיע למגבלה לעכשיו. הוסיפו את התאריכים בעצמכם, או נסו שוב מאוחר יותר.",
  reviewOffline: "אין חיבור. הוסיפו את התאריכים בעצמכם, או נסו שוב כשתחזרו לרשת.",
  kinds: { deadline: "מועד אחרון", event: "אירוע", join: "מבקשים שהורה יצטרף", note: "הערה" },
  manualTitle: "הוספת תאריך",
  fieldName: "מה זה",
  fieldKind: "סוג",
  fieldDay: "יום",
  fieldTime: "שעה",
  fieldTimeHint: "השאירו ריק כשאין שעה.",
  save: "שמירה",
  cancel: "ביטול",
  askTitle: "מי לוקח את זה?",
  askOne: "לבקש מאדם אחד",
  takeItYourself: "לקחת בעצמך",
  coParent: "הורה שותף",
  formerCoParent: "הורה שותף",
  formerCarer: "מטפל/ת",
  invitedNotJoined: "הוזמן, עוד לא הצטרף",
  inviteCoParent: "הזמנת הורה שותף",
  noteTo: (who) => `ההודעה שלך ל${who}`,
  notePrefill: (title, when) => `תוכל/י לקחת את ${title} ב${when}?`,
  askButton: (who) => `לבקש מ${who}`,
  takeButton: "אני לוקח/ת",
  askHint: "הבקשה מגיעה אליו בארבור ונשארת פתוחה עד שיגיד כן.",
  askFlowNow: "עכשיו: עוד אף אחד",
  askFlowAsked: "כשמבקשים: נשלחה בקשה, אין תשובה",
  askFlowYes: "רק כשיגיד כן: זה אצלו",
  hasIt: (who) => `אצל ${who}`,
  confirmedFor: (when) => `אושר ל${when}`,
  prepTitle: "להכין",
  prepAdd: "הוספה",
  prepPlaceholder: "טופס להחזיר, משהו להביא",
  prepNone: "עוד אין מה להכין.",
  fromTheMessage: "מההודעה של הגן",
  historyTitle: "איך זה הגיע לכאן",
  historyKeeps: "ההיסטוריה נשארת עם התוכנית.",
  history: {
    added: (who) => `נוסף על ידי ${who}`,
    asked: (who, to) => `${who} ביקש מ${to}`,
    took: (who) => `${who} לקח`,
    accepted: (who, ver) => `${who} אמר כן, ${ver}`,
    declined: (who) => `${who} לא יכול לקחת`,
    changed: (old) => `הוזז מ${old}`,
    reminder_stopped: (old) => `התזכורת ל${old} נעצרה`,
    request_closed: "הבקשה הפתוחה נסגרה",
    prep_added: (who) => `${who} הוסיף משהו להכין`,
    done: (who) => `${who} סימן שבוצע`,
    cancelled: (who) => `${who} ביטל`,
    edited: (who) => `${who} ערך`,
    left: "מי שלקח את זה כבר לא בתוכנית המשפחתית, ולכן זה שוב פתוח",
  },
  markDone: "סימון שבוצע",
  cancelDate: "ביטול התאריך",
  editDate: "עריכה",
  versionLabel: (n) => `גרסה ${n}`,
  wasTime: (old) => `היה ${old}`,
  receipt: {
    added: (n) => (n === 1 ? "תאריך אחד נוסף לתוכנית" : `${n} תאריכים נוספו לתוכנית`),
    took: () => "זה אצלך",
    asked: () => "הבקשה נשלחה בארבור",
    changed: () => "השינוי עודכן",
    held: () => "נשמר לבדיקה",
    done: () => "סומן שבוצע",
    cancelled: () => "התאריך בוטל",
    prep: () => "נוסף להכנה",
    edited: () => "התאריך נשמר",
    undone: () => "בוטל",
    kept_note: () => "נשמר כהכנה",
    withdrawn: () => "הבקשה בוטלה",
    usual: () => "השבוע הרגיל נשמר",
  },
  usualLabel: "בדרך כלל",
  usualNote: "השבוע הרגיל של כל מבוגר, כפי שהוזן כאן. ארבור אף פעם לא קורא יומן ואף פעם לא מנחש.",
  usualAdd: "להוסיף שבוע רגיל",
  usualEdit: "לשנות",
  usualField: (name) => `השבוע הרגיל של ${name}`,
  usualHint: "למשל: בקרים של יום חמישי פנויים, ואיסוף מהגן בימי ראשון",
  usualSave: "לשמור",
  usualClear: "להסיר",
  usualCancel: "ביטול",
  carerSomeone: "מישהו שאינו הורה",
  carerSomeoneSub: "סבא, סבתא או בייביסיטר, רק לזה",
  carerEmail: "כתובת המייל",
  carerScope: "הם רואים רק את המשימה הזאת, את ההנחיות ואת ״אספתי״, לא את הרשומות של הילד, לא את הטיפול ולא את התוכנית. הגישה מסתיימת כשהמשימה הושלמה.",
  carerSent: (name) => `נשלחה בקשה אל ${name}. שלחו את הקישור הזה; הוא פותח את המשימה הזאת בלבד אחרי התחברות.`,
  carerCopy: "להעתיק את הקישור",
  carerCopied: "הקישור הועתק",
  carerDone: "סיום",
  duplicatesSkipped: (n) => (n === 1 ? "אחד כבר היה בתוכנית" : `${n} כבר היו בתוכנית`),
  undo: "ביטול",
  saveError: "זה לא נשמר. נסו שוב.",
  retry: "לנסות שוב",
  loading: "טוען את התוכנית המשפחתית…",
  coTitle: "התוכנית המשפחתית",
  coAsksYou: (who) => `${who} מבקש ממך`,
  coTakeIt: "אני לוקח/ת",
  coCant: "לא הפעם",
  coYesMeans: "אם הגן ישנה אותו, ארבור ישאל אותך שוב.",
  coYesFor: (n) => `ה״כן״ שלך הוא לגרסה ${n}.`,
  coAddCalendar: "להוסיף ליומן שלי כשאני אומר/ת כן",
  coChanged: "התאריך השתנה מאז שביקשו ממך. זו הגרסה החדשה.",
  coNoRequests: "אין בקשות בשבילך כרגע.",
  coPlanTitle: "התאריכים של השבוע",
  coYouHaveIt: "זה אצלך",
  coMarkDone: "סימון שבוצע",
  coDoneSaved: "סומן שבוצע",
  coError: "זה לא נשמר. נסו שוב.",
  coUnavailable: "התוכנית המשפחתית לא זמינה כרגע.",
  views: { label: "תצוגות המשפחה", weeks: "השבועיים הקרובים", inbox: "תיבת ההודעות" },
  crumb: (place) => `התוכנית המשפחתית › ${place}`,
  weekTitle: "השבוע המשפחתי",
  weekKicker: (range) => `השבועיים הקרובים · ${range}`,
  phoneWeekTitle: "מה מחכה לך, ואחר כך מה מגיע",
  figCovered: () => "מכוסים",
  figNeed: () => "צריכים מישהו",
  figClash: (n) => (n === 1 ? "התנגשות" : "התנגשויות"),
  figAsked: () => "ממתינים לתשובה",
  coverOf: (n, m) => `${n} מתוך ${m} מכוסים`,
  legendWeek: "הצבע הוא המצב, השורה היא האדם. אפשר להקיש על כל תאריך.",
  laneWho: "מי",
  stateCovered: "מכוסה",
  stateAskedShort: "נשלחה בקשה",
  stateClash: "התנגשות",
  stateDoneShort: "בוצע",
  clashWith: (title, who) => `באותה שעה כמו ${title} (${who})`,
  queueTitle: "צריך מישהו",
  queueNobody: "עוד אף אחד לא לקח",
  queueAsked: (who) => `נשלחה בקשה ל${who} · מחכים לתשובה`,
  queueDeclined: (who) => `התקבלה תשובה ״לא הפעם״ מ${who}`,
  queueEmpty: "לכל תאריך בשבועיים הקרובים יש מבוגר.",
  selectedTitle: "התאריך",
  selectedNone: "אפשר להקיש על תאריך בשבוע כדי לראות אותו כאן.",
  forChild: (name) => `בשביל ${name}`,
  askedWaiting: (who, at) => `נשלחה בקשה ל${who} · ${at}`,
  askedRule: "זה לא אצלם עד שיאשרו, ולכן התאריך עדיין נספר כפתוח. אם אין תשובה עד 18:00 ביום שלפני, ארבור יזכיר לך פעם אחת.",
  declinedOpen: (who, at) => `התקבלה תשובה ״לא הפעם״ מ${who} ב-${at}, ולכן זה שוב פתוח.`,
  withdrawAsk: "ביטול הבקשה",
  askReminder: (title) => `עוד אין תשובה לגבי ${title}`,
  needsYou: (n) => `מחכה לך · ${n}`,
  comingUp: "בקרוב",
  everyone: "כולם",
  onlyWhose: (who) => `רק של ${who}`,
  onlyYours: "רק שלך",
  adultHas: (who, n) => `אצל ${who} · ${n}`,
  fortnightEmpty: "עוד אין כלום בשבועיים הקרובים.",
  filterEmpty: "אין כלום אצל המבוגר הזה בשבועיים הקרובים.",
  visitLine: (role) => `ביקור · ${role}`,
  getReady: "מה להכין, לפי יום",
  getReadyLeft: (n) => `${n} לעשות`,
  getReadyHint: "אפשר לסמן כאן או בתאריך עצמו.",
  getReadyNone: "אין מה להכין בשבועיים הקרובים.",
  caughtTitle: "מה ארבור תפס השבוע",
  caught: {
    datesKept: (n) => (n === 1 ? "תאריך נשמר" : "תאריכים נשמרו"),
    timesChanged: (n) => (n === 1 ? "שעה השתנתה" : "שעות השתנו"),
    toBring: (n) => (n === 1 ? "דבר להביא" : "דברים להביא"),
  },
  caughtNone: "השבוע לא נשמר כלום מהודעה.",
  carryTitle: "מי מחזיק את השבועיים",
  carryNote: "ספירה של התאריכים שכל מבוגר לקח, כדי לחלק בהגינות. לא ציון.",
  openNextTwoWeeks: "השבועיים הקרובים",
  kindLabel: { date: "תאריך", bring: "להביא", pay: "תשלום", form: "טופס", due: "מועד אחרון" },
  payNote: "תזכורת בלבד; ארבור אף פעם לא משלם",
  bringNote: "הולך עם מי שלוקח את זה",
  inboxTitle: "ההודעות של המשפחה",
  inboxLead: "מדביקים הודעה מהגן וארבור מנסח ממנה מה צריך לעשות, כל פריט מקושר לשורה שלו. שום דבר לא נכנס לתוכנית עד ששומרים.",
  inboxListTitle: "מה הגיע",
  inboxPasted: (at) => `הודעה שהודבקה · ${at}`,
  inboxByHand: "נוסף ידנית",
  inboxShared: (at) => `שותף מצ׳אט · ${at}`,
  inboundLabel: { share: "ההודעה ששיתפתם", voice: "המילים שלכם, כפי שנשמעו" },
  inboxStatus: (kept, need) => (need ? `${kept} בתוכנית · ${need} צריכים מישהו` : `${kept} בתוכנית`),
  inboxEmpty: "עוד לא הגיע כלום.",
  inboxFoot: "אפשר להדביק הודעה מקבוצת הגן או ממייל.",
  itemsTitle: "מה ארבור קרא",
  itemsSub: "כל פריט מהשורה שלו",
  itemsEmpty: "בוחרים הודעה כדי לראות את הפריטים שלה.",
  briefingTitle: "שורת הערב",
  briefingLabel: "הערב, בארבור",
  briefingTomorrow: (list) => `מחר: ${list}.`,
  briefingTomorrowNone: "אין כלום בתוכנית מחר.",
  briefingNeeds: (n) => (n === 1 ? "תאריך אחד עדיין צריך מישהו." : `${n} תאריכים עדיין צריכים מישהו.`),
  briefingNotDone: (title) => `${title} עוד לא סומן שבוצע.`,
  briefingRule: "לכל היותר אחת ביום, אף פעם לא בין 21:00 ל-07:00. בתוך האפליקציה עד שיופעלו התראות בטלפון.",
  neverTitle: "ארבור אף פעם לא",
  never: ["משלם או מעביר כסף", "כותב לגן בשמך", "מסמן משהו כבוצע", "ממציא תאריך"],
  everyTick: "כל פריט מקושר לשורה שלו; כל סימון אומר מי ומתי.",
  timeSavedTitle: "כמה זמן זה חסך לך השבוע",
  timeSavedBuckets: { "0": "בכלל לא", "15": "15 דקות", "30": "30 דקות", "60": "שעה או יותר" },
  timeSavedNote: "הקשה אחת, פעם בשבוע. אפשר לדלג.",
  timeSavedThanks: "תודה. נשאל לכל היותר פעם בשבוע.",
  reviewSummary: (n, m) => `${n === 1 ? "דבר חדש אחד" : `${n} דברים חדשים`}, ${m} כבר בתוכנית`,
  reviewMerged: "כבר בתוכנית · לא נוסף פעמיים",
  reviewKeepN: (n) => (n === 1 ? "לשמור בתוכנית" : `לשמור את כל ה-${n} בתוכנית`),
  reviewEditFirst: "קודם לערוך",
  historyWithdrawn: (who, to) => `הבקשה ל${to} בוטלה (${who})`,
  coCanYouTake: (title) => `אפשר לקחת את ${title}?`,
  coHandBack: "להחזיר את זה",
  coHandBackNote: (owner) => `החזרה מעבירה את זה ל״עוד אף אחד״, וזה מופיע מיד אצל ${owner}.`,
  coHandedBack: (owner) => `הוחזר. אצל ${owner} זה מופיע כ״עוד אף אחד״.`,
  coOnlyWhatYouNeed: "אחרי אישור, רק מה שצריך",
  coOnlyThis: (child) => `רואים כאן את התאריך הזה, לא את הרשומה של ${child}.`,
  coDoneAt: (at) => `בוצע · ${at}`,
  coIfChanges: "אם משהו משתנה",
  famCrumb: (place, when) => `משפחה › ${place}${when ? ` · ${when}` : ""}`,
  readHero: "הודעה, קראנו בשבילכם",
  readLead: "העוזר המשפחתי: מדביקים או משתפים הודעה, וארבור הופך אותה לתוכנית, מזכיר למבוגר הנכון ומלווה עד הסוף.",
  readKicker: (via, kept, merged) => `ארבור קרא את ${via === "email" ? "המייל שהודבק" : via === "voice" ? "ההודעה הקולית" : via === "shared" ? "ההודעה ששותפה" : via === "hand" ? "התאריכים שהוספתם" : "ההודעה"} · ${kept === 1 ? "דבר אחד נשמר" : `${kept} דברים נשמרו`}${merged ? `, ${merged} כבר בתוכנית` : ""}`,
  readHead: (n, need) => `${n === 1 ? "דבר אחד לעשות, מקושר לשורה שלו." : `${n} דברים לעשות, כל אחד מקושר לשורה שלו.`} ${need === 0 ? "לכל אחד יש מבוגר." : need === 1 ? "אחד צריך מישהו." : `${need} צריכים מישהו.`}`,
  readBodyKept: "שמרתם. כל פריט נמצא בתוכנית עם השורה שלו; אפשר להקיש עליו כדי לפתוח.",
  readLinesTitle: "השורות שארבור קרא",
  readYourMessage: "ההודעה שלכם",
  arborReadIt: "ארבור קרא",
  sugNeeds: "הצעה · צריך מישהו",
  sugWith: "הצעה · הולך יחד איתו",
  reviewNotKept: "לא נשמר",
  sugPlain: "הצעה",
  briefingPending: "עוד כלום: הצעות לא מגיעות לשורת הערב עד ששומרים אותן.",
  sugMerged: "אוחד, לא נוסף פעמיים",
  pendingNote: "הצעה, עוד לא נשמרה. שום דבר לא נכנס לתוכנית עד ששומרים, ופריט שחוזר מצטרף לתאריך שכבר יש במקום ליצור עוד אחד.",
  pendingFrom: (via) => (via === "shared" ? "ארבור קרא את ההודעה ששותפה" : via === "voice" ? "ארבור קרא את המילים שלכם" : "ארבור קרא את ההודעה"),
  heldKicker: (v) => `גרסה ${v} · דבר אחד השתנה`,
  landsTitle: (week) => `איפה זה נוחת · השבוע של ${week}`,
  landsNew: "חדש מההודעה",
  landsPlanned: "כבר בתוכנית",
  landsSuggested: "הצעה",
  landsSuggestedN: (n) => `${n}, עוד לא נשמרו`,
  landsToday: "היום",
  railInbox: "בתיבה המשפחתית",
  mediumPasted: "הודעה שהודבקה",
  mediumShared: "שותף מצ׳אט",
  mediumVoice: "הודעה קולית",
  mediumEmail: "מייל שהודבק",
  outcomeRead: (kept, need) => `נקרא · ${kept} נשמרו${need ? `, ${need === 1 ? "אחד צריך" : `${need} צריכים`} מישהו` : ""}`,
  outcomePlanned: (what) => `בתוכנית · ${what}`,
  railFoot: "אפשר להדביק מייל או הודעה, לשתף מצ׳אט או להכתיב במכשיר תומך.",
  usualTitle: "השבוע הרגיל שלכם",
  usualSub: "מזינים פעם אחת · חוזר",
  usualRail: "ארבור מציע מי ייקח לפי זה, אף פעם לא לפי יומן של מישהו.",
  usualNoneYet: "עוד לא הוזן",
  briefingPreview: (time) => `${time} · שורת הערב של היום`,
  weekTitleA: "השבוע המשפחתי,",
  weekTitleEm: "מכוסה",
  suggestsTitle: "ארבור מציע",
  suggestsFrom: (who, line, day) => `בשבוע הרגיל של ${who} כתוב ״${line}״, ואין ל${who} שום דבר אחר בתוכנית ב${day}. לבקש מ${who}? בקשה היא לא אישור.`,
  suggestsTwo: (a, b) => `גם ל${b} יש שבוע רגיל. ארבור מציע לפי מה שהזנתם, ואף פעם לא קורא יומן של מישהו.`,
  suggestsNone: "עוד לא הוזן שבוע רגיל, ולכן אין לארבור את מי להציע. אפשר לבקש ממבוגר, או לקחת בעצמכם.",
  askWho: (who) => `לבקש מ${who}`,
  railReady: "מה להכין",
  railReadyNone: "אין מה להכין לזה.",
  railReminders: "תזכורות",
  remindEvening: (at, who) => `${at}: תזכורת אחת ל${who}.`,
  remindAsk: (at) => `אם אין תשובה עד ${at}, ארבור יזכיר לכם פעם אחת.`,
  remindFamily: "המשפחה",
  eveningCard: (time) => `${time} · שורת הערב`,
  eveningCardBody: "כל ערב בארבור: התאריכים של מחר, אצל מי כל אחד, ומה עוד פתוח.",
  needDecision: (n) => (n === 1 ? "תאריך אחד מחכה להחלטה" : `${n} תאריכים מחכים להחלטה`),
  inWeek: "בשבוע",
  briefingOffer: (time) => `שורת ערב אחת ביום, ב-${time}?`,
  briefingChoose: "לבחור שעה",
  briefingSet: (time) => `נקבע ל-${time}. זה רק קובע שעה; שום דבר לא נשלח.`,
  briefingTimeLabel: "השעה של שורת הערב",
  portraitTitle: (name) => `הדיוקן של ${name} מתחיל כשמספרים לארבור על ${name}`,
  portraitSub: "שתי דקות, בקול או בכתיבה, מתי שנוח לכם.",
  portraitCta: (name) => `לספר לארבור על ${name}`,
};

export const familyPlanCopy: Record<"en" | "he", FamilyPlanCopy> = { en, he };
