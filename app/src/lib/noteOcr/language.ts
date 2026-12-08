/**
 * H05 (ADR 0008): the trained languages the on-device reader uses. English and
 * Hebrew only (no Dutch: Guy, 8 Dec 2026). Pure.
 *
 * Every read uses `heb+eng`, whatever the interface language. An English
 * interface does not start with `eng` alone: the eng model can never produce a
 * Hebrew letter, so a Hebrew line (or a Hebrew note, the core case for an
 * English-interface parent in Israel) comes out as confident Latin junk and no
 * check on the result can tell. `heb+eng` reads mixed and Hebrew notes
 * correctly and pure English as well as `eng` does (headless Chromium probe,
 * synthetic notes, 8 Dec 2026: mixed EN note conf 95 vs eng 87 with the Hebrew
 * line garbled; HE note with one English line conf 92 vs eng 66, all Hebrew
 * garbled). The heb data adds 0.6 MB to the first download.
 */
export type OcrLangs = "heb+eng";

export const NOTE_OCR_LANGS: OcrLangs = "heb+eng";

/** The languages a read uses for this interface language (the same for both). */
export const ocrLangsFor = (_uiLang: "en" | "he"): OcrLangs => NOTE_OCR_LANGS;
