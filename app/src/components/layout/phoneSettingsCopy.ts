/**
 * H32 — Settings › On your phone: surface-owned copy (EN + HE travel
 * together, gender-neutral Hebrew in the plural, as the rest of Settings).
 * Names of the parent's child are passed in and isolated by the caller.
 */
import type { ArborVoice } from "../../lib/arborVoices";

const en = {
  title: "On your phone",
  sub: "What Arbor does outside the app. Each switch is here, once.",
  group: {
    voice: "Voice and language",
    calendar: "Your own calendar",
    outside: "Outside the app",
    notYet: "Not on this phone yet",
  },
  voice: {
    title: "Arbor’s voice",
    sub: (v: string) => `Read-aloud and Talk · ${v}`,
    names: { Sulafat: "Sulafat (warm, the default)", Aoede: "Aoede (bright)", Achird: "Achird (friendly)", Charon: "Charon (low)" } as Record<ArborVoice, string>,
    short: { Sulafat: "Sulafat", Aoede: "Aoede", Achird: "Achird", Charon: "Charon" } as Record<ArborVoice, string>,
    hear: "Hear it",
    sample: "Good evening. Shall we read the next page together?",
    notice: "Voices by Google Cloud. The words Arbor reads go to Google to be spoken, in the EU, and no audio is kept. Books keep their narrator’s voice.",
    saved: (v: string) => `Arbor now speaks as ${v}.`,
  },
  translation: {
    title: "Translate shared messages",
    sub: "A school message in another language shows in your app language, beside the original.",
  },
  calendar: {
    title: "Family dates in your calendar",
    goes: "What goes to your calendar",
    sub: "Google, Apple or Outlook, as a read-only link. Arbor never reads your calendar.",
    plan: "Kindergarten and family-plan dates",
    care: "Care visits",
    routines: "Routines and bedtime",
    routinesNote: "Off by default",
    names: (name: string) => `Use ${name}’s name in titles`,
    namesGeneric: "Use your child’s name in titles",
    namesNote: "Titles never include a child’s name unless you choose.",
    subscribe: "Get a calendar link",
    making: "Making the link…",
    active: "Your calendar link is on. Changes here reach it within a few hours.",
    activeNoUrl: "A calendar link is on. To add it to another calendar, make a new one: the old link stops.",
    copy: "Copy link",
    copied: "Link copied. Paste it in your calendar’s “Add by URL”.",
    google: "Add to Google Calendar",
    apple: "Add to Apple or Outlook",
    renew: "Make a new link",
    stop: "Stop the link",
    stopped: "The link is stopped. Calendars that had it stop updating.",
    failed: "We couldn’t reach Arbor. Try again.",
    file: "Save a calendar file instead",
    fileSaved: "Calendar file ready. Open it to add the dates.",
    fileNone: "Nothing to add yet.",
    privateNote: "Anyone with the link can see these dates. Keep it to yourselves.",
  },
  alerts: {
    title: "Phone alerts",
    sub: (quiet: string) => `Family-plan asks and reminders. At most two a day, never a child’s name, none in quiet hours (${quiet}).`,
    /** H29 in the store apps: no native push yet (lib/push.ts "native-pending"), so no switch. */
    nativeSub: "Family-plan asks and reminders as phone alerts come with the next update of the Arbor app. Until then, they show in Arbor.",
    nativeLabel: "Next update",
  },
  lockScreen: {
    title: "Bedtime on the lock screen",
    sub: "Tonight’s plan from 19:30, with one tap to answer. Silent after 21:00.",
    names: (name: string) => `Show ${name}’s name`,
    namesGeneric: "Show your child’s name",
    namesNote: "Off: the card says “Tonight”.",
  },
  widgets: {
    title: "Widgets",
    sub: "Tonight’s one-tap question and the newest leaf, on your home screen.",
    names: (name: string) => `Show ${name}’s name`,
    namesGeneric: "Show your child’s name",
    namesNote: "Off: the widget says “Your child”.",
  },
  share: {
    title: "Keep to Arbor from the share sheet",
    sub: "Share a message or a link to Arbor. Nothing joins the plan until you keep it.",
    /** iPhone has no Keep to Arbor share extension yet (app/MOBILE.md). */
    notOnIphone: "Not on iPhone yet",
  },
  voiceAssistant: {
    title: "Keep it with Siri or Google Assistant",
    sub: "Say “Keep in Arbor: …”. Your words land in pencil. Adult voice only; Arbor receives the text.",
  },
  offline: {
    title: "Tonight with no signal",
    sub: "Now, tonight’s story and the portrait stay on this phone. Keeps wait and sync later; answers need a connection.",
  },
  /** Lock screen and widgets: Android ships them; the iOS targets are not built yet. */
  appOnly: "In the Arbor app for Android",
  /** The voice assistant: Siri shortcuts and Google Assistant both ship. */
  appOnlyBoth: "In the Arbor app for iPhone and Android",
  health: { title: "Health", sub: "Not on this phone yet. Arbor doesn’t read or write Apple Health or Health Connect." },
  watch: { title: "Watch", sub: "Not on this phone yet. There is no Arbor app for the watch." },
  car: { title: "Listen in the car", sub: "Not on this phone yet. Read-aloud and stories don’t play through CarPlay or Android Auto." },
  on: "On",
  off: "Off",
};

export type PhoneSettingsCopy = typeof en;

const he: PhoneSettingsCopy = {
  title: "בטלפון שלכם",
  sub: "מה ארבור עושה מחוץ לאפליקציה. כל מתג נמצא כאן, פעם אחת.",
  group: {
    voice: "קול ושפה",
    calendar: "היומן שלכם",
    outside: "מחוץ לאפליקציה",
    notYet: "עוד לא בטלפון הזה",
  },
  voice: {
    title: "הקול של ארבור",
    sub: (v) => `הקראה ושיחה · ${v}`,
    names: { Sulafat: "Sulafat (חם, ברירת המחדל)", Aoede: "Aoede (בהיר)", Achird: "Achird (ידידותי)", Charon: "Charon (נמוך)" },
    short: { Sulafat: "Sulafat", Aoede: "Aoede", Achird: "Achird", Charon: "Charon" },
    hear: "להשמיע",
    sample: "ערב טוב. נקרא יחד את העמוד הבא?",
    notice: "הקולות של Google Cloud. המילים שארבור מקריא נשלחות ל-Google כדי להפוך לדיבור, באיחוד האירופי, ושום הקלטה לא נשמרת. הספרים שומרים על קול המספר שלהם.",
    saved: (v) => `מעכשיו ארבור מדבר בקול ${v}.`,
  },
  translation: {
    title: "תרגום הודעות ששיתפתם",
    sub: "הודעה מבית הספר בשפה אחרת מוצגת בשפת האפליקציה, ליד המקור.",
  },
  calendar: {
    title: "תאריכי המשפחה ביומן שלכם",
    goes: "מה נכנס ליומן שלכם",
    sub: "Google,‏ Apple או Outlook, כקישור לקריאה בלבד. ארבור אף פעם לא קורא את היומן שלכם.",
    plan: "תאריכים מהגן ומתוכנית המשפחה",
    care: "ביקורי טיפול",
    routines: "שגרות ושעת שינה",
    routinesNote: "כבוי כברירת מחדל",
    names: (name) => `להשתמש בשם של ${name} בכותרות`,
    namesGeneric: "להשתמש בשם הילד או הילדה בכותרות",
    namesNote: "הכותרות לא כוללות שם של ילד או ילדה אלא אם תבחרו.",
    subscribe: "לקבל קישור ליומן",
    making: "מכינים את הקישור…",
    active: "הקישור ליומן פעיל. שינויים כאן מגיעים אליו תוך כמה שעות.",
    activeNoUrl: "יש קישור פעיל ליומן. כדי להוסיף אותו ליומן נוסף, צרו קישור חדש: הקישור הקודם יפסיק לעבוד.",
    copy: "להעתיק את הקישור",
    copied: "הקישור הועתק. הדביקו אותו ב„הוספה לפי כתובת” ביומן.",
    google: "להוסיף ל-Google Calendar",
    apple: "להוסיף ל-Apple או ל-Outlook",
    renew: "ליצור קישור חדש",
    stop: "לעצור את הקישור",
    stopped: "הקישור נעצר. יומנים שהיה בהם יפסיקו להתעדכן.",
    failed: "לא הצלחנו להגיע לארבור. נסו שוב.",
    file: "לשמור קובץ יומן במקום",
    fileSaved: "קובץ היומן מוכן. פתחו אותו כדי להוסיף את התאריכים.",
    fileNone: "אין עדיין מה להוסיף.",
    privateNote: "כל מי שיש לו את הקישור יכול לראות את התאריכים האלה. שמרו אותו לעצמכם.",
  },
  alerts: {
    title: "התראות בטלפון",
    sub: (quiet) => `בקשות ותזכורות מתוכנית המשפחה. עד שתיים ביום, בלי שם של ילד או ילדה, ולא בשעות השקט (${quiet}).`,
    nativeSub: "בקשות ותזכורות מתוכנית המשפחה יגיעו כהתראות בטלפון בעדכון הבא של אפליקציית ארבור. עד אז הן מופיעות בארבור.",
    nativeLabel: "בעדכון הבא",
  },
  lockScreen: {
    title: "שעת השינה במסך הנעילה",
    sub: "התוכנית של הערב מ-19:30, עם הקשה אחת כדי לענות. שקט אחרי 21:00.",
    names: (name) => `להציג את השם של ${name}`,
    namesGeneric: "להציג את שם הילד או הילדה",
    namesNote: "כבוי: הכרטיס אומר „הערב”.",
  },
  widgets: {
    title: "ווידג׳טים",
    sub: "השאלה של הערב בהקשה אחת והעלה החדש ביותר, במסך הבית.",
    names: (name) => `להציג את השם של ${name}`,
    namesGeneric: "להציג את שם הילד או הילדה",
    namesNote: "כבוי: הווידג׳ט אומר „הילד או הילדה שלכם”.",
  },
  share: {
    title: "לשמור בארבור מתפריט השיתוף",
    sub: "שתפו לארבור הודעה או קישור. שום דבר לא נכנס לתוכנית עד שתשמרו.",
    notOnIphone: "עוד לא ב-\u2068iPhone\u2069",
  },
  voiceAssistant: {
    title: "לשמור עם \u2068Siri\u2069 או \u2068Google Assistant\u2069",
    sub: "אמרו „לשמור בארבור: …”. המילים שלכם נכנסות בעיפרון. קול של מבוגר בלבד; ארבור מקבל את הטקסט.",
  },
  offline: {
    title: "הערב גם בלי קליטה",
    sub: "עכשיו, הסיפור של הערב והדיוקן נשמרים בטלפון הזה. מה ששמרתם מחכה ומסתנכרן אחר כך; תשובות צריכות חיבור.",
  },
  appOnly: "באפליקציית ארבור ל-\u2068Android\u2069",
  appOnlyBoth: "באפליקציית ארבור ל-\u2068iPhone\u2069 ול-\u2068Android\u2069",
  health: { title: "בריאות", sub: "עוד לא בטלפון הזה. ארבור לא קורא ולא כותב ל-\u2068Apple Health\u2069 או ל-\u2068Health Connect\u2069." },
  watch: { title: "שעון", sub: "עוד לא בטלפון הזה. אין אפליקציית ארבור לשעון." },
  car: { title: "להאזין ברכב", sub: "עוד לא בטלפון הזה. ההקראה והסיפורים לא מתנגנים דרך \u2068CarPlay\u2069 או \u2068Android Auto\u2069." },
  on: "פועל",
  off: "כבוי",
};

export const phoneSettingsCopy = (lang: string): PhoneSettingsCopy => (lang === "he" ? he : en);
