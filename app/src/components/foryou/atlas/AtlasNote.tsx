import React, { useEffect, useRef, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import type { DomainId } from "../../../lib/domains/registry";
import { Icon } from "../../ui/Icon";
import { handoffCopy } from "./atlasHandoffCopy";
import { areaNotes, resolveNote, type NoteRef } from "./atlasHandoffModel";

type Props = { area: DomainId; lang: "en" | "he" };

function useAreaNotes(area: DomainId) {
  const { childProfile, memoryReviewLoaded, memoryReviewItems, memoryReviewError, isMemoryUpdating } = useArbor();
  return memoryReviewLoaded && !memoryReviewError && !isMemoryUpdating
    ? areaNotes(memoryReviewItems, childProfile.id, area)
    : [];
}

export function AtlasNoteHint({ area, lang }: Props) {
  const notes = useAreaNotes(area);
  return notes.length ? <p className="atl-p">{handoffCopy[lang].notesHint}</p> : null;
}

/** Never project the whole record. A note is a temporary view alongside the
 * idea, with no route, persistence, analytics or composer output. */
export function AtlasNote({ area, lang }: Props) {
  const { childProfile, refreshMemoryReview } = useArbor();
  const c = handoffCopy[lang];
  const notes = useAreaNotes(area);
  const [selected, setSelected] = useState<NoteRef | null>(null);
  const [mode, setMode] = useState<"closed" | "loading" | "choosing" | "error">("closed");
  const generation = useRef(0);
  const note = resolveNote(notes, selected);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    generation.current++;
    setMode("closed");
    setSelected(null);
  };
  useEffect(() => {
    const hide = () => { if (document.hidden) close(); };
    document.addEventListener("visibilitychange", hide);
    return () => { generation.current++; document.removeEventListener("visibilitychange", hide); };
  }, []);
  useEffect(() => {
    if ((selected && !note) || (!notes.length && mode === "choosing")) close();
  }, [selected, note, notes.length, mode]);

  // Re-read before revealing any text, including after another adult's edit.
  const check = async (choice?: NoteRef) => {
    const ticket = ++generation.current;
    setMode("loading");
    try {
      const current = areaNotes(await refreshMemoryReview(), childProfile.id, area);
      if (ticket !== generation.current) return;
      if (!current.length || (choice && !resolveNote(current, choice))) {
        setMode("error");
        return;
      }
      setSelected(choice ?? null);
      setMode("choosing");
    } catch { if (ticket === generation.current) setMode("error"); }
  };
  if (!notes.length && mode === "closed") return null;
  const open = mode !== "closed";
  return (
    <div className="atl-note-reader">
      <button ref={trigger} type="button" className="atl-btn" aria-expanded={open}
        data-testid={note ? "atlas-remove-note" : "atlas-use-note"} onClick={() => open ? close() : void check()}>
        <Icon name={open ? "close" : "description"} size={16} />{note ? c.remove : open ? c.removeAll : c.note}
      </button>
      {mode === "loading" && <p role="status" className="atl-p">{c.checking}</p>}
      {mode === "error" && <p role="status" className="atl-p">{c.noteError}</p>}
      {mode === "choosing" && (note ? (
        <div className="atl-note-selected">
          <span className="atl-eyebrow">{c.yourNote}</span>
          <p dir="auto" className="atl-p">{note.fact}</p>
        </div>
      ) : (
        <>
          <p className="atl-p">{c.chooseNote}</p>
          <div className="atl-row-wrap">
            {notes.map(({ memoryId, latestEventId, createdAt }, i) => (
              <button type="button" className="atl-btn" key={memoryId} data-testid="atlas-select-note"
                onClick={() => { trigger.current?.focus(); void check({ memoryId, latestEventId }); }}>
                <bdi>{i + 1} · {new Date(createdAt).toLocaleDateString(lang === "he" ? "he-IL" : "en-GB")}</bdi>
              </button>
            ))}
          </div>
        </>
      ))}
    </div>
  );
}
