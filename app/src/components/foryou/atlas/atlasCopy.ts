/**
 * Arbor 3.0 V15 Lane A — the Atlas's words (AB-Atlas-D: tab "Atlas", h1 "the whole picture"), EN and HE together (shapes
 * pinned equal in atlasIndex.test.ts). Hebrew addresses the parent in the
 * plural; a child's gendered form uses the slash helper at the call site
 * (resolveHebrewSlash). No score, percent, verdict, diagnosis or cause word.
 */
type Fn1 = (a: string) => string;
type Fn2 = (a: string, b: string) => string;
type Fn3 = (a: string, b: string, c: string) => string;

export type AtlasLens = "self" | "child" | "family";

export interface AtlasCopy {
  tab: string;
  h1: string;
  title: string;
  sub: string;
  levels: readonly [string, string, string, string, string];
  levelOf: Fn2;
  crumbs: string;
  mapRoot: string;
  up: Fn1;
  search: { label: string; placeholder: string; go: string; clear: string; results: Fn1; families: string; reads: string; none: Fn1; noneLine: string; ask: string };
  lens: { title: string; names: Record<AtlasLens, string>; hint: Record<AtlasLens, Fn1>; group: string };
  overview: { domainsReads: Fn2; reads: Fn1; families: Fn1; unavailable: string; openArea: string; foreground: string };
  person: {
    eyebrow: string; title: string; line: string; listTitle: string; reads: Fn1;
    figureLabel: string; links: Record<"state" | "emotion" | "cognition" | "identity" | "relation", string>;
    through: string; family: string; child: string;
  };
  r2: {
    regions: string; regionsHint: string; isTitle: string; isLine: Fn2; knownTitle: string; known: Fn3; drawnFrom: Fn1;
    notKnownTitle: string; notKnownSelf: string; notKnownChild: Fn1; editorial: string;
    connectsTitle: string; inCommon: Fn1; noConnects: string; doTitle: string; startWith: string; playbook: string;
    openArea: Fn1; ask: Fn1; recordTitle: string; recordCount: Fn2; recordNone: Fn1; tracks: string; recordOpen: Fn1; recordOverTime: string; knowledgeOnly: string;
    noReadsArea: string;
  };
  r3: { title: Fn1; min: Fn1; ages: Fn2; open: string; withdrawn: string };
  r4: {
    how: string; connections: string; connectionsLine: string; graph: string; list: string; views: string;
    kind: { family: string; topic: Fn1; area: Fn1 }; noConnections: string;
    sourceTitle: string; shelf: string; ages: string; sources: string; summary: string; pilot: Fn1; approved: string; status: string;
    lensLine: Record<AtlasLens, Fn1>; next: string; center: string;
  };
  r5: { eyebrow: string; tryToday: string; open: string; add: string; adding: string; added: string; listed: string; failed: string; ask: string; askNote: string; back: string };
  askPrompt: Record<AtlasLens, Fn2>;
  topics: Record<string, string>;
}

export const ATLAS_COPY: { en: AtlasCopy; he: AtlasCopy } = {
  en: {
    tab: "Atlas",
    h1: "the whole picture",
    title: "Atlas",
    sub: "Understand yourself, your child and your connection, then choose one thing to try.",
    levels: ["Overview", "Domain", "Concept family", "Read", "Try it"],
    levelOf: (name, n) => `${name} · ${n} of 5`,
    crumbs: "Where you are in the map",
    mapRoot: "Whole picture",
    up: (to) => `Back to ${to}`,
    search: {
      label: "Find in the map", placeholder: "Ask a question or name a topic", go: "Find", clear: "Clear",
      results: (q) => `In the map for “${q}”`, families: "Concept families", reads: "Reads",
      none: (q) => `No approved read in the map matches “${q}”.`, noneLine: "Try other words, or ask Arbor. Nothing is sent until you press send.", ask: "Ask Arbor",
    },
    lens: {
      title: "View through a lens", group: "Lens",
      names: { self: "Myself", child: "My child", family: "Our connection" },
      hint: {
        self: () => "Human psychology first: how any person works, you included.",
        child: (name) => `Child development first: ${name}’s eight areas.`,
        family: () => "Family first: the adults, routines and the ways you answer each other.",
      },
    },
    overview: {
      domainsReads: (d, r) => `${d} domains · ${r} reads`, reads: (n) => (n === "1" ? "1 read" : `${n} reads`), families: (n) => (n === "1" ? "1 family" : `${n} families`),
      unavailable: "No approved read yet", openArea: "Open in My child", foreground: "In front for this lens",
    },
    person: {
      eyebrow: "The person at the centre", title: "One person, five ways in",
      line: "A general picture of any person: not your child, not a body map. Each link opens the reads about it.",
      listTitle: "The five links", reads: (n) => (n === "1" ? "1 read" : `${n} reads`), figureLabel: "A neutral person with five labelled links",
      links: {
        state: "Sleep, appetite, movement, load",
        emotion: "Feelings, calm, fears",
        cognition: "Attention, memory, language, play",
        identity: "Autonomy, effort, pace",
        relation: "Others, conversation, surroundings",
      },
      through: "The same person, through the other layers", family: "Our connection: the family around them", child: "My child: the eight areas",
    },
    r2: {
      regions: "Concept families", regionsHint: "Each region is one family of reads. Choose one to open it here.",
      isTitle: "What this is", isLine: (layer, fams) => `A domain of ${layer}, in concept families: ${fams}.`, knownTitle: "What is known", known: (n, f, ages) => `${n} approved reads in ${f}, ${ages}.`, drawnFrom: (orgs) => `Drawn from ${orgs}.`,
      notKnownTitle: "What is not known",
      notKnownSelf: "How this shows up in your own life. The map holds general knowledge, not your record.",
      notKnownChild: (name) => `How this shows up for ${name}. The map holds general knowledge; ${name}’s record stays in My child.`,
      editorial: "The groupings are Arbor’s editorial index of its own reads, not a research model.",
      connectsTitle: "What connects", inCommon: (n) => (n === "1" ? "1 read in common" : `${n} reads in common`), noConnects: "No other domain shares a read with this one yet.",
      doTitle: "What you can do", startWith: "Start with this read", playbook: "Your playbook", openArea: (a) => `Open ${a} in My child`,
      ask: (d) => `Ask Arbor about ${d}`,
      recordTitle: "In My child", recordCount: (n, a) => (n === "1" ? `1 thing kept in ${a}` : `${n} things kept in ${a}`), recordNone: (a) => `Nothing kept in ${a} yet`,
      tracks: "What the area tracks", recordOpen: (a) => `See the record in ${a}`, recordOverTime: "See it over time", knowledgeOnly: "This domain holds knowledge, not records.",
      noReadsArea: "No approved read is placed in this area yet. The area page still holds the record.",
    },
    r3: { title: (f) => `Reads in ${f}`, min: (n) => `${n} min`, ages: (a, b) => `Ages ${a}–${b}`, open: "Open", withdrawn: "That read is no longer available, so it is not shown." },
    r4: {
      how: "How it works", connections: "What it connects to",
      connectionsLine: "Editorial links: reads that share a family, a topic or an area. They show what sits together, not what causes what.",
      graph: "Map", list: "List", views: "Show connections as",
      kind: { family: "Same family", topic: (t) => `Shared topic: ${t}`, area: (a) => `Same area: ${a}` },
      noConnections: "No other read is linked to this one yet.",
      sourceTitle: "Source & limits", shelf: "Shelf", ages: "For ages", sources: "The shelf draws on",
      summary: "Arbor’s summary of these sources: general education, not advice about your child.",
      pilot: (d) => `Editorial pilot read, shown until ${d}.`, approved: "Approved read in the Learn library.", status: "Status",
      lensLine: {
        self: () => "Your lens: notice it in yourself first.",
        child: (name) => `Your lens: notice it in ${name}, without judging.`,
        family: () => "Your lens: notice it between you.",
      },
      next: "Try it", center: "Selected read",
    },
    r5: {
      eyebrow: "Try it", tryToday: "One thing to try today", open: "Open the full read", add: "Add to today", adding: "Adding…", added: "Added to today",
      listed: "On today’s list", failed: "Didn't save. Try again.", ask: "Ask Arbor about it", askNote: "Opens Ask Arbor with the question filled in. Nothing is sent until you press send.",
      back: "Back to the read",
    },
    askPrompt: {
      self: (x) => `Help me understand “${x}” in my own life.`,
      child: (x, name) => `How might “${x}” show up for ${name}?`,
      family: (x) => `How can we use “${x}” together at home?`,
    },
    topics: {
      aggression: "hitting and hurting", sleep: "sleep", separation: "separations", food: "food", screens: "screens", attention: "attention",
      "peer-conflict": "playing with others", transitions: "transitions", regulation: "calming down", routines: "routines", fears: "fears",
    },
  },
  he: {
    tab: "אטלס",
    h1: "התמונה המלאה",
    title: "אטלס",
    sub: "להבין את עצמכם, את הילד/ה ואת הקשר ביניכם, ואז לבחור דבר אחד לנסות.",
    levels: ["מבט כולל", "תחום", "משפחת מושגים", "קריאה", "לנסות"],
    levelOf: (name, n) => `${name} · ${n} מתוך 5`,
    crumbs: "איפה אתם במפה",
    mapRoot: "התמונה המלאה",
    up: (to) => `חזרה אל ${to}`,
    search: {
      label: "חיפוש במפה", placeholder: "שאלו שאלה או כתבו נושא", go: "חיפוש", clear: "ניקוי",
      results: (q) => `במפה עבור „${q}”`, families: "משפחות מושגים", reads: "קריאות",
      none: (q) => `אין במפה קריאה מאושרת שמתאימה ל„${q}”.`, noneLine: "נסו מילים אחרות, או שאלו את ארבור. שום דבר לא נשלח עד שתלחצו שליחה.", ask: "לשאול את ארבור",
    },
    lens: {
      title: "להסתכל דרך עדשה", group: "עדשה",
      names: { self: "אני", child: "הילד/ה שלי", family: "הקשר שלנו" },
      hint: {
        self: () => "קודם פסיכולוגיה של האדם: איך כל אדם פועל, גם אתם.",
        child: (name) => `קודם התפתחות הילד: שמונת התחומים של ${name}.`,
        family: () => "קודם המשפחה: המבוגרים, השגרות והדרכים שבהן אתם עונים זה לזה.",
      },
    },
    overview: {
      domainsReads: (d, r) => `${d} תחומים · ${r} קריאות`, reads: (n) => (n === "1" ? "קריאה אחת" : `${n} קריאות`), families: (n) => (n === "1" ? "משפחה אחת" : `${n} משפחות`),
      unavailable: "עוד אין קריאה מאושרת", openArea: "לפתוח בילד/ה שלי", foreground: "בחזית בעדשה הזו",
    },
    person: {
      eyebrow: "האדם במרכז", title: "אדם אחד, חמש דרכים פנימה",
      line: "תמונה כללית של כל אדם: לא הילד/ה שלכם ולא מפה של הגוף. כל קישור פותח את הקריאות עליו.",
      listTitle: "חמשת הקישורים", reads: (n) => (n === "1" ? "קריאה אחת" : `${n} קריאות`), figureLabel: "אדם ניטרלי עם חמישה קישורים מסומנים",
      links: {
        state: "שינה, תיאבון, תנועה, עומס",
        emotion: "רגשות, שקט, פחדים",
        cognition: "קשב, זיכרון, שפה, משחק",
        identity: "עצמאות, מאמץ, קצב",
        relation: "אחרים, שיחה, סביבה",
      },
      through: "אותו אדם, דרך השכבות האחרות", family: "הקשר שלנו: המשפחה סביבו", child: "הילד/ה שלי: שמונת התחומים",
    },
    r2: {
      regions: "משפחות מושגים", regionsHint: "כל אזור הוא משפחה אחת של קריאות. בחרו אחד כדי לפתוח אותו כאן.",
      isTitle: "מה זה", isLine: (layer, fams) => `תחום של ${layer}, במשפחות מושגים: ${fams}.`, knownTitle: "מה ידוע", known: (n, f, ages) => `${n} קריאות מאושרות ב${f}, ${ages}.`, drawnFrom: (orgs) => `מבוסס על ${orgs}.`,
      notKnownTitle: "מה לא ידוע",
      notKnownSelf: "איך זה מופיע בחיים שלכם. המפה מחזיקה ידע כללי, לא את הרישום שלכם.",
      notKnownChild: (name) => `איך זה מופיע אצל ${name}. המפה מחזיקה ידע כללי; הרישום של ${name} נשאר בילד/ה שלי.`,
      editorial: "הקיבוצים הם אינדקס עריכה של ארבור לקריאות שלה, לא מודל מחקרי.",
      connectsTitle: "מה מתחבר", inCommon: (n) => (n === "1" ? "קריאה משותפת אחת" : `${n} קריאות משותפות`), noConnects: "עוד אין תחום אחר שחולק קריאה עם התחום הזה.",
      doTitle: "מה אפשר לעשות", startWith: "להתחיל בקריאה הזו", playbook: "המדריך שלכם", openArea: (a) => `לפתוח את ${a} בילד/ה שלי`,
      ask: (d) => `לשאול את ארבור על ${d}`,
      recordTitle: "בילד/ה שלי", recordCount: (n, a) => (n === "1" ? `דבר אחד נשמר ב${a}` : `${n} דברים נשמרו ב${a}`), recordNone: (a) => `עוד לא נשמר דבר ב${a}`,
      tracks: "מה התחום עוקב אחריו", recordOpen: (a) => `לראות את הרישום ב${a}`, recordOverTime: "לראות לאורך זמן", knowledgeOnly: "התחום הזה מחזיק ידע, לא רישומים.",
      noReadsArea: "עוד אין קריאה מאושרת בתחום הזה. דף התחום עדיין מחזיק את הרישום.",
    },
    r3: { title: (f) => `קריאות ב${f}`, min: (n) => `${n} דק׳`, ages: (a, b) => `גילים ${a}–${b}`, open: "לפתוח", withdrawn: "הקריאה הזו כבר לא זמינה, ולכן היא לא מוצגת." },
    r4: {
      how: "איך זה עובד", connections: "למה זה מתחבר",
      connectionsLine: "קישורי עריכה: קריאות שחולקות משפחה, נושא או תחום. הם מראים מה נמצא יחד, לא מה גורם למה.",
      graph: "מפה", list: "רשימה", views: "להציג את הקישורים כ",
      kind: { family: "אותה משפחה", topic: (t) => `נושא משותף: ${t}`, area: (a) => `אותו תחום: ${a}` },
      noConnections: "עוד אין קריאה אחרת שמקושרת לזו.",
      sourceTitle: "מקור ומגבלות", shelf: "מדף", ages: "לגילים", sources: "המדף מבוסס על",
      summary: "הסיכום של ארבור למקורות האלה: חינוך כללי, לא עצה על הילד/ה שלכם.",
      pilot: (d) => `קריאת פיילוט עריכה, מוצגת עד ${d}.`, approved: "קריאה מאושרת בספריית הלמידה.", status: "סטטוס",
      lensLine: {
        self: () => "העדשה שלכם: לשים לב לזה קודם אצלכם.",
        child: (name) => `העדשה שלכם: לשים לב לזה אצל ${name}, בלי לשפוט.`,
        family: () => "העדשה שלכם: לשים לב לזה ביניכם.",
      },
      next: "לנסות", center: "הקריאה שנבחרה",
    },
    r5: {
      eyebrow: "לנסות", tryToday: "דבר אחד לנסות היום", open: "לפתוח את הקריאה המלאה", add: "להוסיף להיום", adding: "מוסיפים…", added: "נוסף להיום",
      listed: "ברשימה של היום", failed: "לא נשמר. נסו שוב.", ask: "לשאול את ארבור על זה", askNote: "פותח את ארבור עם השאלה כתובה. שום דבר לא נשלח עד שתלחצו שליחה.",
      back: "חזרה לקריאה",
    },
    askPrompt: {
      self: (x) => `עזרו לי להבין את „${x}” בחיים שלי.`,
      child: (x, name) => `איך „${x}” עשוי להופיע אצל ${name}?`,
      family: (x) => `איך נוכל להשתמש ב„${x}” יחד בבית?`,
    },
    topics: {
      aggression: "מכות ופגיעה", sleep: "שינה", separation: "פרידות", food: "אוכל", screens: "מסכים", attention: "קשב",
      "peer-conflict": "משחק עם אחרים", transitions: "מעברים", regulation: "להירגע", routines: "שגרות", fears: "פחדים",
    },
  },
};

export const atlasCopy = (lang: "en" | "he"): AtlasCopy => ATLAS_COPY[lang];
