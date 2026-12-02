/**
 * H23 (KS-Studio "Play depth") — Beat Keeper's end: no stars. After the rounds
 * the child makes a beat of their own on four pads and Sprout copies it back;
 * the end is Sprout's goodbye. Kid register, EN and HE; the Hebrew reads the
 * same for a boy and a girl (unpointed "שלך", "תורך").
 */
export const BEAT_OWN_COPY = {
  en: {
    invite: "You kept the beat with me! Now you make one.",
    tap: "Tap the drums to make your beat.",
    pad: (n: number) => `Drum ${n}`,
    copy: "Sprout's turn",
    copying: "Sprout copies your beat…",
    again: "Make another beat",
    bye: "Bye-bye, beat!",
    byeSub: "Sprout loved your rhythm.",
    done: "All done",
  },
  he: {
    invite: "שמרנו יחד על הקצב! עכשיו תורך ליצור קצב.",
    tap: "מקישים על התופים ויוצרים קצב.",
    pad: (n: number) => `תוף ${n}`,
    copy: "התור של נבט",
    copying: "נבט מחקה את הקצב שלך…",
    again: "ליצור עוד קצב",
    bye: "ביי ביי, קצב!",
    byeSub: "נבט אהב את הקצב שלך.",
    done: "סיימנו",
  },
} as const;

/** The most taps one beat holds, and the longest Sprout's copy may last (ms). */
export const OWN_BEAT_MAX_TAPS = 8;
export const OWN_BEAT_MAX_MS = 4000;

/** Sprout's copy: the child's beat replayed at the same spacing, squeezed to fit
 *  OWN_BEAT_MAX_MS. Pure: in → [pad, delay from start]. */
export function ownBeatPlayback(taps: readonly { pad: number; at: number }[]): { pad: number; delay: number }[] {
  if (!taps.length) return [];
  const t0 = taps[0].at;
  const span = Math.max(1, taps[taps.length - 1].at - t0);
  const scale = span > OWN_BEAT_MAX_MS ? OWN_BEAT_MAX_MS / span : 1;
  return taps.slice(0, OWN_BEAT_MAX_TAPS).map((tp) => ({ pad: tp.pad, delay: Math.round((tp.at - t0) * scale) + 400 }));
}
