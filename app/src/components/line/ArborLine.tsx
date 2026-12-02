import React, { useEffect, useId, useRef, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { translate } from "../../lib/i18n";
import { track } from "../../lib/analytics";
import { getAiLanguage } from "../../lib/api";
import { knowsScope, lineScopeFor } from "../../lib/lineScope";
import { placeForTab } from "../../lib/companionPlaces";
const placeForTabId = (tab: Parameters<typeof placeForTab>[0]) => placeForTab(tab).id;
import { clearLineCrisis, useLineCrisis } from "../../lib/lineCrisis";
import { useSearchResults, type SearchRow } from "../search/useSearchResults";
import { CRUMB_SPOKEN_SEPARATOR, glyphMirror, searchSections } from "../search/searchSections";
import { UrgentSupport } from "../safety/UrgentSupport";
import { NOW_COPY } from "../companion/nowViewCopy";
import Icon from "../ui/Icon";
import { useOnline } from "../../hooks/useSyncStatus";
import { useComposition } from "../../design/useComposition";
import { nowHour } from "../companion/hour/nowHour";
import "./arborLine.css";

/** H03 — focus the Line and open its results (Ctrl/Cmd-K and every old search door). */
export const LINE_FOCUS_EVENT = "arbor:line:focus";
export function requestLineFocus(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LINE_FOCUS_EVENT));
}

type QuickRow = { id: "write" | "voice" | "photo"; icon: string; label: string; go: () => void };

/**
 * H03 (Arbor 2.0, A-System §5; D1) — the Arbor Line: ONE bar at the foot of every adult
 * screen to ask, talk or keep something. It replaces the capture dock, the search door and
 * the Talk door (old Talk links open the conversation it opens).
 *
 * Anatomy, inline start to end: the sapphire spark · the field (the prompt in the place's
 * words) · the Knows chip (what the request actually carries: the child) · the hard-moment
 * door while its pilot gate shows it (B-ASKJB-39) · the photo door (secondary, ringed; polish
 * 2 Dec) · the round microphone, its ONE filled button.
 *
 * - The field IS the conversation's draft (ArborContext chatInput): never a second draft. It is
 *   mounted only while the conversation panel is hidden, so it and the composer never coexist.
 * - Typing searches on the device (the one result model, useSearchResults: places, records,
 *   guides, Keep, Ask); an empty, focused field offers Write · Say it · Photo, which open the one
 *   capture sheet (Arbor suggests in pencil there; kept, then Undo). No AI runs while typing.
 * - Enter with no row chosen asks: the conversation opens and sends these words once
 *   (`send: true`, the Line's alone). An empty Enter just opens it.
 * - The microphone starts the ONE Talk path inside the tap (startConversationVoice: the iOS
 *   microphone rule; the provider notice and the words-as-heard overlay are that path's).
 * - After a crisis stop the helplines wait above the bar, in the request's language (lineCrisis).
 */
export default function ArborLine({
  uiLang,
  rootRef,
  inputRef,
  hardMomentDoor,
  onOpen,
  onSend,
  onVoice,
  onHardMoment,
  onKnows,
  listening = null,
}: {
  uiLang: "en" | "he";
  /** The measured box: the whole Line (crisis card + bar), for the page's clearance. */
  rootRef?: React.Ref<HTMLDivElement>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  hardMomentDoor: boolean;
  /** Open the conversation over the page (an empty Enter). */
  onOpen: () => void;
  /** Open the conversation and send the draft once (Enter, or the Ask row). */
  onSend: () => void;
  onVoice: () => void;
  onHardMoment: () => void;
  /** Open "What Arbor uses" (the coach's data contract, in its one home). */
  onKnows: () => void;
  /** Polish 2 Dec (A-System §5.2): while the conversation's microphone is open the Line
   *  draws "Listening" — the bars and the parent's own words as heard. Presentation only:
   *  the conversation owns the microphone; there is no field here, so no second draft. */
  listening?: { words: string } | null;
}) {
  const { activeTab, childProfile, chatInput, setChatInput, openCaptureSheet, setActiveTab, activeFamilyTopic } = useArbor();
  const t = (key: string, vars?: Record<string, string | number>) => translate(uiLang, key, vars);
  // FEAT-01 folded into the Knows chip: the active question rides with the child, because /chat
  // carries it (its topicId); words in their own bdi so a Latin title keeps its order in Hebrew.
  const scope = lineScopeFor({ tab: activeTab, childName: childProfile.name, topicTitle: activeFamilyTopic?.title });
  const knows = scope.knows || childProfile.name || "";
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement | null>(null);
  // Critic r1: rootRef is the whole wrap (the crisis card above the bar included), so the
  // workspace's --companion-launcher-height reserves room for the helplines too. The results
  // list is absolutely positioned and never adds to it.
  const setWrap = (el: HTMLDivElement | null) => {
    boxRef.current = el;
    if (typeof rootRef === "function") rootRef(el);
    else if (rootRef) (rootRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
  };
  const listId = useId().replace(/:/g, "") + "-line-results";
  const crisis = useLineCrisis(childProfile.id);
  const copy = NOW_COPY[uiLang];

  const term = chatInput;
  const typing = term.trim().length > 0;
  // The draft is searched only while the results are open: a closed Line never walks the records.
  const { ordered, kindLabel } = useSearchResults(open ? term : "", { enabled: open && typing, catalogLimit: 12, recordLimit: 12 });
  const sections = typing ? searchSections(ordered) : [];
  const results: SearchRow[] = sections.flatMap((s) => s.rows);
  const quick: QuickRow[] = [
    { id: "write", icon: "edit_note", label: copy.write, go: () => openCaptureSheet({ mode: "text" }) },
    { id: "voice", icon: "mic", label: copy.dictate, go: () => openCaptureSheet({ mode: "voice" }) },
    { id: "photo", icon: "photo_camera", label: copy.photo, go: () => openCaptureSheet({ mode: "photo" }) },
  ];
  const count = typing ? results.length : quick.length;

  // Analytics: one search_open per closed → open transition; the surface only, never words.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) track("search_open", { surface: "line" });
    wasOpen.current = open;
  }, [open]);
  useEffect(() => { setActive(-1); }, [term, open]);
  // The page changed: the results close (the draft stays).
  useEffect(() => { setOpen(false); }, [activeTab, childProfile.id]);

  // Ctrl/Cmd-K and every old search door land here.
  useEffect(() => {
    const focus = () => { setOpen(true); inputRef.current?.focus(); inputRef.current?.select(); };
    window.addEventListener(LINE_FOCUS_EVENT, focus);
    return () => window.removeEventListener(LINE_FOCUS_EVENT, focus);
  }, [inputRef]);

  // Close the results on a press outside the Line.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (boxRef.current && event.target instanceof Node && !boxRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const runSearchRow = (row: SearchRow) => {
    track("search_result_tap", { kind: row.kind });
    setOpen(false);
    if (row.kind === "ask") { onSend(); return; }
    row.go();
    // The words were a search or a kept moment, not a draft to send later.
    setChatInput("");
    inputRef.current?.blur();
  };
  const runQuick = (row: QuickRow) => {
    setOpen(false);
    row.go();
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      if (open) { event.stopPropagation(); setOpen(false); }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!open) { setOpen(true); return; }
      if (!count) return;
      event.preventDefault();
      setActive((i) => event.key === "ArrowDown" ? Math.min(i + 1, count - 1) : Math.max(i - 1, -1));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (open && active >= 0) {
        if (typing) { if (results[active]) runSearchRow(results[active]); }
        else if (quick[active]) runQuick(quick[active]);
        return;
      }
      setOpen(false);
      if (typing) onSend(); else onOpen();
    }
  };

  const optionId = (i: number) => `${listId}-${i}`;
  // H31 (CAP-Device): with no signal the Line says so in one line; keeping still works.
  const online = useOnline();
  // Polish 2 Dec (AB-Now-D): Now's desktop Line speaks to the hour; the phone keeps the short prompt.
  const desk = useComposition() === "desk";
  const key = desk && scope.placeholderKey === "companion.line.placeholder.now" && placeForTabId(activeTab) === "now"
    ? `companion.line.placeholder.now.${nowHour(new Date(), { lookBack: true })}` : scope.placeholderKey;
  const placeholder = online ? t(key, scope.vars) : t("elev.sync.answersOffline");
  return (
    <div ref={setWrap} className="arbor-line-wrap" data-testid="arbor-line-wrap" dir={uiLang === "he" ? "rtl" : "ltr"}>
      {crisis && (
        <div className="arbor-line-crisis" data-testid="line-crisis">
          <UrgentSupport
            testId="line-urgent-support"
            className="arbor-line-crisis-lines"
            requestLang={crisis.requestLang || getAiLanguage()}
            lead={t("elev.safety.paused")}
            onSafety={() => { clearLineCrisis(); setActiveTab("safety"); }}
          />
          <button type="button" className="arbor-line-crisis-close" data-testid="line-crisis-close" onClick={clearLineCrisis} aria-label={t("companion.line.crisis-close")}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
      {open && (
        <div id={listId} role="listbox" aria-label={t("companion.line.results")} className="arbor-line-results" data-testid="line-results">
          {!typing ? (
            <div role="group" aria-label={t("companion.line.quick")}>
              <p className="arbor-line-results-head" aria-hidden="true">{t("companion.line.quick")}</p>
              {quick.map((row, i) => (
                <div key={row.id} id={optionId(i)} role="option" aria-selected={i === active} data-line-quick={row.id}
                  className={`arbor-line-row${i === active ? " is-active" : ""}`}
                  onPointerDown={(e) => e.preventDefault()} onClick={() => runQuick(row)} onMouseEnter={() => setActive(i)}>
                  <Icon name={row.icon} size={20} className="arbor-line-row-icon" />
                  <span className="arbor-line-row-text"><b>{row.label}</b></span>
                </div>
              ))}
            </div>
          ) : results.length === 0 ? (
            <p className="arbor-line-results-empty">{t("sm.noMatches")}</p>
          ) : sections.map((section) => (
            <div key={section.key} role={section.group ? "group" : undefined} aria-label={section.group?.label}>
              {section.group && (
                <p className="arbor-line-results-head" aria-hidden="true"><Icon name={section.group.icon} size={16} />{section.group.label}</p>
              )}
              {section.rows.map((row) => {
                const i = results.indexOf(row);
                return (
                  <div key={row.kind + ":" + row.id} id={optionId(i)} role="option" aria-selected={i === active}
                    data-testid={row.kind === "ask" ? "line-ask-row" : row.kind === "keep" ? "line-keep-row" : undefined}
                    className={`arbor-line-row${i === active ? " is-active" : ""}`}
                    onPointerDown={(e) => e.preventDefault()} onClick={() => runSearchRow(row)} onMouseEnter={() => setActive(i)}>
                    <Icon name={row.icon} size={18} className={`arbor-line-row-icon ${glyphMirror(row.icon) ?? ""}`.trim()} style={{ color: row.color }} />
                    <span className="arbor-line-row-text">
                      <b dir="auto">{row.label}</b>
                      {(row.crumb || row.sub) && <span>{row.crumb ? row.crumb.map((part, n) => <span key={n}>{n > 0 && <span className="sr-only">{CRUMB_SPOKEN_SEPARATOR}</span>}{n > 0 && <Icon name="chevron_right" size={14} className="rtl:-scale-x-100" />}{part}</span>) : row.sub}</span>}
                    </span>
                    {row.kind !== "jump" && <span className="arbor-line-row-kind">{kindLabel(row.kind)}</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {listening ? (
        <div className="arbor-line is-listening" data-testid="arbor-line" data-state="listening">
          <span className="arbor-line-bars" aria-hidden="true"><i /><i /><i /><i /></span>
          <p className="arbor-line-heard" role="status" aria-live="polite" data-testid="line-heard">
            {listening.words.trim()
              ? <span dir="auto">“{listening.words.trim()}…”</span>
              : <span className="arbor-line-heard-hint">{t("companion.line.listening")}</span>}
          </p>
        </div>
      ) : <div className={`arbor-line${open ? " is-open" : ""}`} data-testid="arbor-line">
        <span className="arbor-line-spark" aria-hidden="true"><Icon name="auto_awesome" size={18} /></span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          data-testid="line-input"
          className="arbor-line-input"
          aria-label={t("companion.line.aria")}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
          autoComplete="off"
          enterKeyHint="send"
          dir="auto"
          value={chatInput}
          placeholder={placeholder}
          onChange={(e) => { setChatInput(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {/* H31: offline nothing is asked, so the Line drops what a request would carry (CAP-Device). */}
        {knows && online && (
          <button type="button" className="arbor-line-knows" data-testid="line-knows" onClick={onKnows}
            aria-label={t("companion.line.knows-aria", { scope: knowsScope({ knows, topic: scope.topic }) })}>
            <span className="arbor-line-knows-pill">{t("companion.line.knows", { scope: "" }).trim()} <bdi dir="auto">{knows}</bdi>{scope.topic && <> · <bdi dir="auto" className="arbor-line-knows-topic">{scope.topic}</bdi></>}</span>
          </button>
        )}
        {hardMomentDoor && (
          <button type="button" className="arbor-line-hard" data-testid="launcher-hard-moment" onClick={onHardMoment} aria-label={translate(uiLang, "companion.input.hard-moment-aria")} title={translate(uiLang, "companion.input.hard-moment")}>
            {/* Polish 2 Dec (A-System §5, AB-Now-D): the boards draw the Line as spark · words ·
                Knows · photo · microphone. The pilot's hard-moment door stays while its gate shows
                it, as the heart alone at every width; its name is its label and its tooltip. */}
            <Icon name="favorite" size={20} />
          </button>
        )}
        <button type="button" className="arbor-line-photo" data-testid="line-photo" onClick={() => { setOpen(false); openCaptureSheet({ mode: "photo" }); }} aria-label={t("companion.line.photo-aria")} title={t("companion.line.photo-aria")}>
          <Icon name="photo_camera" size={21} />
        </button>
        <button type="button" className="arbor-line-voice" data-testid="line-voice" onClick={onVoice} aria-label={t("companion.line.talk-aria")} title={t("companion.line.talk-aria")}>
          <Icon name="mic" size={22} fill={1} />
        </button>
      </div>}
    </div>
  );
}
