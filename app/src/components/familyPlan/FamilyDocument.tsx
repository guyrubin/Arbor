import React, { useEffect, useRef, useState } from "react";
import type { Lang } from "./format";

/** No URL, rendering, OCR upload or persistence. Keep extraction inside the message editor. */
async function textFromPdf(file: File, signal: AbortSignal) {
  const [pdf, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = pdf.getDocument({ data, disableFontFace: true, useWorkerFetch: false, useWasm: false, enableXfa: false, stopAtErrors: true });
  const stop = () => { void task.destroy().catch(() => {}); };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > 10) throw new Error("Long document");
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const words = content.items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
      if (!words) throw new Error("Image page");
      pages.push(words);
      page.cleanup();
    }
    return pages.join("\n");
  } finally {
    signal.removeEventListener("abort", stop);
    if (!signal.aborted) stop();
  }
}

export function FamilyDocument({ lang, disabled, onBusy, onText }: {
  lang: Lang; disabled: boolean; onBusy: (value: boolean) => void; onText: (words: string) => boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  const [state, setState] = useState<"idle" | "working" | "ready" | "cut" | "error">("idle");
  useEffect(() => () => { job.current?.abort(); }, []);
  const he = lang === "he";
  const read = async (file: File) => {
    if (disabled || job.current) return;
    const current = new AbortController();
    job.current = current;
    setState("working");
    onBusy(true);
    const timer = window.setTimeout(() => current.abort(), 20000);
    try {
      if (!file.size || file.size > 5_000_000) throw new Error("Size");
      const words = await textFromPdf(file, current.signal);
      current.signal.throwIfAborted();
      setState(onText(words) ? "cut" : "ready");
    } catch {
      if (job.current === current) setState("error");
    } finally {
      window.clearTimeout(timer);
      if (job.current === current) {
        job.current = null;
        onBusy(false);
      }
    }
  };
  return (
    <div>
      <input ref={input} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (file) void read(file);
      }} />
      <button type="button" className="btn ghost" disabled={disabled || state === "working"} onClick={() => input.current?.click()}>
        {state === "working" ? (he ? "בקריאה…" : "Reading…") : (he ? "הוספת טקסט מ־PDF" : "Add text from PDF")}
      </button>
      <p role="status" className="small">{{
        idle: he ? "במכשיר הזה בלבד · עד 10 עמודים ו־5MB" : "On this device · 10 pages, 5 MB max",
        working: "",
        ready: he ? "כדאי לבדוק את הטקסט לפני השליחה." : "Check the text before sending.",
        cut: he ? "חלק מהטקסט נחתך. יש לבדוק את ההודעה." : "Some text did not fit. Review the message.",
        error: he ? "לא ניתן לקרוא את הקובץ. אפשר להדביק טקסט או להוסיף צילום מסך." : "Couldn’t read this PDF. Paste the text or use a screenshot.",
      }[state]}</p>
    </div>
  );
}
