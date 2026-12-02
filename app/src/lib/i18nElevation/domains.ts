/* i18nElevation/domains — B-GROWTH-26: the eight developmental domain names of
 * the ONE registry (`lib/domains/registry.ts`, spine §2). Every surface that
 * names a domain (Growth, Milestones, Development Check, Science, Daily Play)
 * resolves through these keys; no component keeps a private domain dictionary.
 *
 * Parent register: plain names, never a profession, never a verdict.
 * `.inline` = the lower-case form used inside a sentence. Hebrew = calm
 * Israeli-parent transcreation; flagged for arbor-localization native review. */

export const en: Record<string, string> = {
  "elev.domains.talking": "Talking & understanding",
  "elev.domains.moving": "Moving",
  "elev.domains.hands": "Hands, senses & self-care",
  "elev.domains.thinking": "Thinking, attention & learning",
  "elev.domains.playing": "Playing with others",
  "elev.domains.feelings": "Feelings & behaviour",
  "elev.domains.body": "Body, sleep & eating",
  "elev.domains.family": "Family & surroundings",

  // H15 (Arbor 2.0): the short names the growth rings put on the ring.
  "elev.domains.talking.short": "Talking",
  "elev.domains.moving.short": "Moving",
  "elev.domains.hands.short": "Hands",
  "elev.domains.thinking.short": "Thinking",
  "elev.domains.playing.short": "Playing",
  "elev.domains.feelings.short": "Feelings",
  "elev.domains.body.short": "Body",
  "elev.domains.family.short": "Family",
  "elev.domains.talking.inline": "talking and understanding",
  "elev.domains.moving.inline": "moving",
  "elev.domains.hands.inline": "hands, senses and self-care",
  "elev.domains.thinking.inline": "thinking, attention and learning",
  "elev.domains.playing.inline": "playing with others",
  "elev.domains.feelings.inline": "feelings and behaviour",
  "elev.domains.body.inline": "body, sleep and eating",
  "elev.domains.family.inline": "family and surroundings",

  "elev.domains.sub.speech_sounds": "speech sounds",

  // #/science — the heading over the eight names
  "elev.domains.science.title": "The areas Arbor keeps a record of",
};

export const he: Record<string, string> = {
  "elev.domains.talking": "דיבור והבנה",
  "elev.domains.moving": "תנועה",
  "elev.domains.hands": "ידיים, חושים ועצמאות",
  "elev.domains.thinking": "חשיבה, קשב ולמידה",
  "elev.domains.playing": "משחק עם אחרים",
  "elev.domains.feelings": "רגשות והתנהגות",
  "elev.domains.body": "גוף, שינה ואכילה",
  "elev.domains.family": "משפחה וסביבה",

  // H15 (Arbor 2.0): the short names the growth rings put on the ring.
  "elev.domains.talking.short": "דיבור",
  "elev.domains.moving.short": "תנועה",
  "elev.domains.hands.short": "ידיים",
  "elev.domains.thinking.short": "חשיבה",
  "elev.domains.playing.short": "משחק",
  "elev.domains.feelings.short": "רגשות",
  "elev.domains.body.short": "גוף",
  "elev.domains.family.short": "משפחה",
  "elev.domains.talking.inline": "דיבור והבנה",
  "elev.domains.moving.inline": "תנועה",
  "elev.domains.hands.inline": "ידיים, חושים ועצמאות",
  "elev.domains.thinking.inline": "חשיבה, קשב ולמידה",
  "elev.domains.playing.inline": "משחק עם אחרים",
  "elev.domains.feelings.inline": "רגשות והתנהגות",
  "elev.domains.body.inline": "גוף, שינה ואכילה",
  "elev.domains.family.inline": "משפחה וסביבה",

  "elev.domains.sub.speech_sounds": "הגיית צלילים",

  // #/science — הכותרת מעל שמונת השמות
  "elev.domains.science.title": "התחומים שארבור מתעדת",
};
