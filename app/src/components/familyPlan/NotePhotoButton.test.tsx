/**
 * H05 S7 (ADR 0008): "Photo or screenshot" — the picker's markup and copy in
 * EN and HE, and one pick read through to the textarea. Synthetic text only.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tracked: { event: string; props: Record<string, unknown> }[] = [];
vi.mock("../../lib/analytics", () => ({ track: (event: string, props: Record<string, unknown>) => tracked.push({ event, props }) }));
import { NotePhotoButton, readPickedNote, readTextCut, withReadText } from "./NotePhotoButton";
import type { NoteReadResult } from "../../lib/noteOcr/readNoteImage";

const file = () => new File([new Uint8Array([1])], "note.png", { type: "image/png" });
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
beforeEach(() => { tracked.length = 0; });

describe("NotePhotoButton markup", () => {
  it("is an image picker with no capture attribute (Android: library only)", () => {
    const html = renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} />);
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="image\/\*"/);
    expect(html).not.toMatch(/capture/);
    expect(html).not.toMatch(/<img|blob:/);
  });

  it("says, in English and Hebrew, that the photo is read on this device and not saved or sent", () => {
    const en = text(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} />));
    expect(en).toContain("Photo or screenshot");
    expect(en).toContain("It's read on this device; the photo is not saved or sent.");
    const he = text(renderToStaticMarkup(<NotePhotoButton lang="he" onText={() => {}} />));
    expect(he).toContain("תמונה או צילום מסך");
    expect(he).toContain("היא נקראת במכשיר הזה; התמונה לא נשמרת ולא נשלחת.");
  });

  it("shows 'Reading on this device…' while it reads, in both languages", () => {
    expect(text(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} initialStatus={{ at: "reading" }} />))).toContain("Reading on this device…");
    expect(text(renderToStaticMarkup(<NotePhotoButton lang="he" onText={() => {}} initialStatus={{ at: "reading" }} />))).toContain("קורא במכשיר הזה…");
  });

  it("after a read: check the words, remove other people's names, and the truncation line", () => {
    const done = text(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} initialStatus={{ at: "done", truncated: true }} />));
    expect(done).toContain("Remove other people's names you don't need.");
    expect(done).toContain("Only the first part was read.");
    expect(text(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} initialStatus={{ at: "done", truncated: false }} />))).not.toContain("Only the first part");
    const he = text(renderToStaticMarkup(<NotePhotoButton lang="he" onText={() => {}} initialStatus={{ at: "done", truncated: true }} />));
    expect(he).toContain("מחקו שמות של אנשים אחרים שלא צריך.");
    expect(he).toContain("רק החלק הראשון נקרא.");
  });

  it("has calm empty and failed states in both languages", () => {
    for (const lang of ["en", "he"] as const) {
      for (const at of ["empty", "failed"] as const) {
        const html = renderToStaticMarkup(<NotePhotoButton lang={lang} onText={() => {}} initialStatus={{ at }} />);
        expect(html).toContain('role="alert"');
        expect(text(html)).toMatch(lang === "en" ? /type the words/ : /הקלידו את המילים/);
      }
    }
  });

  it("is not shown in the native apps until the native spike passes", () => {
    for (const lang of ["en", "he"] as const) {
      expect(renderToStaticMarkup(<NotePhotoButton lang={lang} onText={() => {}} native />)).toBe("");
    }
    expect(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} native={false} />)).toContain("Photo or screenshot");
  });

  it("offers Stop while it reads, in both languages", () => {
    expect(text(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} initialStatus={{ at: "reading" }} />))).toContain("Stop");
    expect(text(renderToStaticMarkup(<NotePhotoButton lang="he" onText={() => {}} initialStatus={{ at: "reading" }} />))).toContain("עצירה");
    expect(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} />)).not.toContain("note-photo-cancel");
  });

  it("says the connection is slow or offline (not 'try a screenshot') when the engine could not get ready", () => {
    const en = text(renderToStaticMarkup(<NotePhotoButton lang="en" onText={() => {}} initialStatus={{ at: "network" }} />));
    expect(en).toContain("the connection is slow or offline");
    expect(en).not.toContain("screenshot instead");
    const he = text(renderToStaticMarkup(<NotePhotoButton lang="he" onText={() => {}} initialStatus={{ at: "network" }} />));
    expect(he).toContain("החיבור לאינטרנט איטי או מנותק");
    expect(he).not.toContain("נסו צילום מסך");
  });

  it("uses the opening's classes in the H09 opening", () => {
    const html = renderToStaticMarkup(<NotePhotoButton lang="en" variant="opening" onText={() => {}} />);
    expect(html).toContain("first-run-secondary");
    expect(html).toContain("first-run-hint");
  });
});

describe("readPickedNote", () => {
  const ok = (over: Partial<NoteReadResult> = {}): NoteReadResult => ({ outcome: "ok", text: "Trip on 14/03 at 08:15", truncated: false, langs: "heb+eng", ...over });

  it("hands the words to the caller and sends only {outcome, lang}", async () => {
    const onText = vi.fn();
    const status = await readPickedNote(file(), "en", async () => ok(), onText);
    expect(onText).toHaveBeenCalledWith("Trip on 14/03 at 08:15");
    expect(status).toEqual({ at: "done", truncated: false });
    expect(tracked).toEqual([{ event: "family_plan_photo_read", props: { outcome: "ok", lang: "heb+eng" } }]);
  });

  it("reports truncation", async () => {
    expect(await readPickedNote(file(), "he", async () => ok({ truncated: true, langs: "heb+eng" }), () => {})).toEqual({ at: "done", truncated: true });
    expect(tracked[0].props).toEqual({ outcome: "ok", lang: "heb+eng" });
  });

  it("leaves the text untouched when nothing was read or the read failed", async () => {
    const onText = vi.fn();
    expect(await readPickedNote(file(), "en", async () => ok({ outcome: "empty", text: "" }), onText)).toEqual({ at: "empty" });
    expect(await readPickedNote(file(), "en", async () => ok({ outcome: "failed", text: "" }), onText)).toEqual({ at: "failed" });
    expect(await readPickedNote(file(), "en", async () => { throw new Error("engine broke"); }, onText)).toEqual({ at: "failed" });
    expect(onText).not.toHaveBeenCalled();
    expect(tracked.map((e) => e.props.outcome)).toEqual(["empty", "failed", "failed"]);
    for (const e of tracked) expect(Object.keys(e.props).sort()).toEqual(["lang", "outcome"]);
  });
});

describe("readPickedNote: Stop and a full box", () => {
  const ok: NoteReadResult = { outcome: "ok", text: "Trip on 14/03 at 08:15", truncated: false, langs: "heb+eng" };
  it("puts nothing in the box when Stop was tapped as the read finished", async () => {
    const onText = vi.fn();
    const stop = new AbortController();
    const status = await readPickedNote(file(), "en", async () => { stop.abort(); return ok; }, onText, stop.signal);
    expect(onText).not.toHaveBeenCalled();
    expect(status).toEqual({ at: "idle" });
  });
  it("says only the first part was read when the box could not hold all the words", async () => {
    expect(await readPickedNote(file(), "en", async () => ok, () => true)).toEqual({ at: "done", truncated: true });
    expect(readTextCut("x".repeat(3990), "Trip on 14/03 at 08:15")).toBe(true);
    expect(readTextCut("Hello", "Trip on 14/03 at 08:15")).toBe(false);
    expect(withReadText("Hello", "Trip")).toBe("Hello\nTrip");
  });
});

describe("readPickedNote: connection and cancel", () => {
  it("shows the connection state for 'network' and goes back to idle on 'cancelled'", async () => {
    const onText = vi.fn();
    const res = (outcome: NoteReadResult["outcome"]): NoteReadResult => ({ outcome, text: "", truncated: false, langs: "heb+eng" });
    expect(await readPickedNote(file(), "en", async () => res("network"), onText)).toEqual({ at: "network" });
    expect(await readPickedNote(file(), "en", async () => res("cancelled"), onText)).toEqual({ at: "idle" });
    expect(onText).not.toHaveBeenCalled();
    expect(tracked.map((e) => e.props)).toEqual([{ outcome: "network", lang: "heb+eng" }, { outcome: "cancelled", lang: "heb+eng" }]);
  });

  it("says 'offline', not 'try a screenshot', when the reader's chunk can't load on a first offline pick", async () => {
    const onText = vi.fn();
    // Chromium, Safari and Firefox messages for a dynamic import that did not load.
    for (const message of ["Failed to fetch dynamically imported module: https://example.test/assets/readNoteImage-x.js", "Importing a module script failed.", "error loading dynamically imported module"]) {
      expect(await readPickedNote(file(), "he", async () => { throw new TypeError(message); }, onText)).toEqual({ at: "network" });
    }
    vi.stubGlobal("navigator", { onLine: false });
    try {
      expect(await readPickedNote(file(), "en", async () => { throw new Error("anything"); }, onText)).toEqual({ at: "network" });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(onText).not.toHaveBeenCalled();
    expect(tracked.map((e) => e.props.outcome)).toEqual(["network", "network", "network", "network"]);
  });

  it("passes the cancel signal to the reader", async () => {
    const controller = new AbortController();
    const read = vi.fn(async () => ({ outcome: "cancelled" as const, text: "", truncated: false, langs: "heb+eng" as const }));
    await readPickedNote(file(), "en", read, () => {}, controller.signal);
    expect(read).toHaveBeenCalledWith(expect.any(File), "en", controller.signal);
  });
});

describe("withReadText", () => {
  it("fills an empty box, or adds after what was typed, within 4000 characters", () => {
    expect(withReadText("", "read")).toBe("read");
    expect(withReadText("typed  \n", "read")).toBe("typed\nread");
    expect(withReadText("a".repeat(3999), "bbbb").length).toBe(4000);
  });
});
