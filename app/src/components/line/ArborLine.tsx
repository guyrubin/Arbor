import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useArbor } from "../../context/ArborContext";
import { translate } from "../../lib/i18n";
import { track } from "../../lib/analytics";
import { getAiLanguage } from "../../lib/api";
import { knowsScope, LINE_KNOWS_NAMES_PLACE, linePhonePlaceholder, lineScopeFor, useLineArea, type LinePlaceTopic } from "../../lib/lineScope";
import { areaGuess, shelfForArea } from "../../lib/areas/momentOffer";
import type { DomainId } from "../../lib/domains/registry";
import { useHashQuery } from "../../hooks/useHashQuery";
import { isolate, lineCopy, type LineCopyKey } from "./lineCopy";
import type { BehaviorLog } from "../../types";
import { placeForTab } from "../../lib/companionPlaces";
const placeForTabId = (tab: Parameters<typeof placeForTab>[0]) => placeForTab(tab).id;
import { clearLineCrisis, raiseLineCrisis, useLineCrisis } from "../../lib/lineCrisis";
import { lineKeepScreen } from "./lineKeepScreen";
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
/** The Ask button on screen now (the phone's tab bar or the page's foot). */
export function visibleAskButton(): HTMLElement | undefined {
  if (typeof document === "undefined" || !document.querySelectorAll) return undefined;
  return Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="ask-button-"]')).find((el) => el.getClientRects().length > 0);
}

export function requestLineFocus(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(LINE_FOCUS_EVENT));
}

type QuickRow = { id: "write" | "voice" | "photo" | "hard"; icon: string; label: string; go: () => void };

/** S2 (A-System §5): the bar's states after Ready. Listening is drawn from the conversation's
 *  microphone (`listening`); "suggest" and "kept" are the Line's own. */
type Phase =
  | { kind: "ready" }
  | { kind: "suggest"; words: string; area: DomainId | null }
  | { kind: "kept"; log: BehaviorLog; words: string; area: DomainId | null };

/** How long the Kept receipt stays in the bar before the Line is ready again. */
export const KEPT_RECEIPT_MS = 8000;

/**
 * H03 (Arbor 2.0, A-System §5; D1) — the Arbor Line: ONE bar at the foot of every adult
 * screen to ask, talk or keep something. It replaces the capture dock, the search door and
 * the Talk door (old Talk links open the conversation it opens).
 *
 * Anatomy, inline start to end: the sapphire spark · the field (the prompt in the place's
 * words) · the Knows chip (only what the request carries: the child, and an active family
 * question; below 1024 px it waits for a long press, A-System §3) · the photo door (secondary,
 * ringed; desktop) · the round microphone, its ONE filled button.
 *
 * S2 (A-System §5, "from words to kept"): four states in the bar. Ready; Listening; Arbor
 * suggests (the Keep row, or Enter on it: a dashed pencil bar "A moment for <area>" with ONE
 * Keep, the area guessed on the device from the parent's own words, lib/areas/momentOffer;
 * nothing is kept until the parent taps Keep; Edit opens the one capture sheet with the words,
 * and the hard-moment door waits there while its pilot gate shows it, B-ASKJB-39); and Kept
 * (the dark receipt "Kept on <area> · Undo"). An area name only: never a count or a verdict.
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
 *   The Line's own Keep runs the same crisis screen first (lineKeepScreen): crisis words are
 *   never suggested or kept in the bar; the helplines show instead (B-ASKJB-49).
 */
export default function ArborLine({
  uiLang,
  rootRef,
  inputRef,
  hardMomentDoor,
  onOpen,
  onSend,
  onVoice,
  onHardMoment: openHardMoment,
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
  const { activeTab, childProfile, chatInput, setChatInput, openCaptureSheet, setActiveTab, activeFamilyTopic, saveMoment, deleteLog } = useArbor();
  const t = (key: string, vars?: Record<string, string | number>) => translate(uiLang, key, vars);
  const lc = (key: LineCopyKey, vars?: Record<string, string>) => lineCopy(uiLang, key, vars);
  const areaWords = (area: DomainId) => translate(uiLang, `elev.domains.${area}.short`);
  // FEAT-01 folded into the Knows chip: the active question rides with the child, because /chat
  // carries it (its topicId); words in their own bdi so a Latin title keeps its order in Hebrew.
  // H03 honesty gate (critic S2-C1-03): the place word joins the chip only once /chat carries it.
  const openArea = useLineArea();
  const familyView = useHashQuery().get("view");
  const scope = lineScopeFor({ tab: activeTab, childName: childProfile.name, topicTitle: activeFamilyTopic?.title, area: openArea, familyView });
  const knows = scope.knows || childProfile.name || "";
  const placeWords = (place: LinePlaceTopic | null): string => !place ? ""
    : place.kind === "area" ? areaWords(place.area)
      : place.place === "family" ? lc("topic.family")
        : t(`companion.place.${place.place}`);
  const topicWords = scope.topic || (LINE_KNOWS_NAMES_PLACE ? placeWords(scope.place) : "");
  const [phase, setPhase] = useState<Phase>({ kind: "ready" });
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState("");
  // A-System §3: on the phone the Knows chip waits for a long press (or focus).
  const [knowsShown, setKnowsShown] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const undoRef = useRef<HTMLButtonElement | null>(null);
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
  // S2: the Arbor suggests and Kept states. The hard-moment door (B-ASKJB-39) moved out of the
  // resting bar: it is a quick row and an option beside the suggestion, behind the same gate.
  const onHardMoment = () => { setPhase({ kind: "ready" }); openHardMoment(); };
  // B-ASKJB-49 (critic S2-C1-01): the Line's Keep runs the crisis screen the sheet's
  // /extract-log runs. Words that need a person now are never suggested or kept in the bar:
  // the suggestion goes, the words stay in the draft, and the helplines wait above the bar.
  const stopForCrisis = (words: string): boolean => {
    if (!lineKeepScreen(words)) return false;
    setOpen(false);
    setPhase({ kind: "ready" });
    setAnnounce("");
    raiseLineCrisis({ childId: childProfile.id, requestLang: getAiLanguage() });
    return true;
  };
  const suggest = (words: string) => {
    const w = words.trim();
    if (!w) return;
    if (stopForCrisis(w)) return;
    // (lineSuggestion: the words' own area first, else the area the page has open.)
    setOpen(false);
    setAnnounce("");
    // The area the words sound like (on the device, parent's words only); else the open area.
    setPhase({ kind: "suggest", ...lineSuggestion(w, openArea) });
  };
  const keep = async () => {
    if (phase.kind !== "suggest" || busy) return;
    const { words, area } = phase;
    if (stopForCrisis(words)) return; // never written by the bar
    setBusy(true);
    try {
      // The parent's tap is the consent: kept as written, filed on the area shown.
      const log = await saveMoment(words, lineKeepOptions(words, area));
      if (!log) return; // the one failure toast is saveMoment's; the suggestion stays.
      track("line_keep", { area: area ?? "none" });
      setChatInput("");
      setPhase({ kind: "kept", log, words, area });
    } finally { setBusy(false); }
  };
  const undo = async () => {
    if (phase.kind !== "kept") return;
    const { log, words } = phase;
    try { await deleteLog(log.id); } catch { return; }
    setChatInput(words);
    setPhase({ kind: "ready" });
    setAnnounce(lc("kept.undone"));
    inputRef.current?.focus();
  };
  const edit = () => {
    if (phase.kind !== "suggest") return;
    const { words } = phase;
    setPhase({ kind: "ready" });
    openCaptureSheet({ mode: "text", initialText: words, initialTextParentWritten: true });
  };
  const dismiss = () => { setPhase({ kind: "ready" }); inputRef.current?.focus(); };
  useEffect(() => { if (phase.kind === "suggest") keepRef.current?.focus(); if (phase.kind === "kept") undoRef.current?.focus(); }, [phase.kind]);
  useEffect(() => {
    if (phase.kind !== "kept") return;
    const id = setTimeout(() => setPhase({ kind: "ready" }), KEPT_RECEIPT_MS);
    return () => clearTimeout(id);
  }, [phase]);
  // Another child or another page: the suggestion is dropped (the words stay in the draft).
  useEffect(() => { setPhase((p) => (p.kind === "suggest" ? { kind: "ready" } : p)); }, [activeTab]);
  useEffect(() => { setPhase({ kind: "ready" }); setAnnounce(""); }, [childProfile.id]);
  const pressStart = (event: React.PointerEvent) => {
    if (event.pointerType === "mouse") return;
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => setKnowsShown(true), 500);
  };
  const pressEnd = () => { if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null; } };
  useEffect(() => {
    if (!knowsShown) return;
    const id = setTimeout(() => setKnowsShown(false), 5000);
    return () => clearTimeout(id);
  }, [knowsShown]);
  useEffect(() => () => pressEnd(), []);

  const quick: QuickRow[] = [
    { id: "write", icon: "edit_note", label: copy.write, go: () => openCaptureSheet({ mode: "text" }) },
    { id: "voice", icon: "mic", label: copy.dictate, go: () => openCaptureSheet({ mode: "voice" }) },
    { id: "photo", icon: "photo_camera", label: copy.photo, go: () => openCaptureSheet({ mode: "photo" }) },
    ...(hardMomentDoor ? [{ id: "hard" as const, icon: "favorite", label: lc("quick.hard"), go: () => onHardMoment() }] : []),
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
    // flushSync: the field is on screen before it takes focus, inside the same tap (the iOS keyboard rule).
    const focus = () => { flushSync(() => setOpen(true)); inputRef.current?.focus(); inputRef.current?.select(); };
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
    // S2: Keep is Arbor's suggestion in the bar, not the long form (Edit still opens it).
    if (row.kind === "keep") { suggest(term); return; }
    row.go();
    // The words were a search or a kept moment, not a draft to send later.
    setChatInput("");
    inputRef.current?.blur();
  };
  const runQuick = (row: QuickRow) => {
    // flushSync: focus is back on the Ask button before a sheet opens, so closing the sheet returns there.
    flushSync(() => setOpen(false));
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
  // SHELL-05 (critic S2-C1-02): the phone draws each place's short prompt, so it fits at 390 px.
  const key = desk && scope.placeholderKey === "companion.line.placeholder.now" && placeForTabId(activeTab) === "now"
    ? `companion.line.placeholder.now.${nowHour(new Date(), { lookBack: true })}`
    : desk ? scope.placeholderKey : linePhonePlaceholder(scope.placeholderKey);
  // HEBREW-01: a name or area sits in its own isolate inside the sentence.
  const vars: Record<string, string> = {};
  if (scope.vars.name) vars.name = isolate(scope.vars.name);
  if (scope.vars.area) vars.area = isolate(areaWords(scope.vars.area as DomainId));
  const placeholder = !online ? t("elev.sync.answersOffline")
    : key.startsWith("line:") ? lc(key.slice(5) as LineCopyKey, vars) : t(key, vars);
  // Painted home (28 Dec 2026): the Line is out of sight until it is wanted (the Ask button, Ctrl/Cmd-K,
  // a search door), and stays while it has something to say: results, a suggestion, a receipt, helplines.
  const asking = open || !!crisis || !!listening || phase.kind !== "ready" || typing;
  // The bar goes out of sight when it is done: focus it held goes back to the Ask button, never to nowhere.
  const wasAsking = useRef(false);
  useLayoutEffect(() => {
    const closed = wasAsking.current && !asking;
    wasAsking.current = asking;
    if (closed && boxRef.current?.contains(document.activeElement)) visibleAskButton()?.focus({ preventScroll: true });
  }, [asking]);
  return (
    <div ref={setWrap} className={`arbor-line-wrap${asking ? " is-asking" : ""}`} data-testid="arbor-line-wrap" dir={uiLang === "he" ? "rtl" : "ltr"}>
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
            <div role="group" aria-label={t("companion.line.quick")} className="arbor-line-quick">
              <p className="arbor-line-results-head" aria-hidden="true">{t("companion.line.quick")}</p>
              {quick.map((row, i) => (
                <div key={row.id} id={optionId(i)} role="option" aria-selected={i === active} data-line-quick={row.id}
                  className={`arbor-line-row${i === active ? " is-active" : ""}`}
                  onPointerDown={(e) => e.preventDefault()} onClick={() => runQuick(row)} onMouseEnter={() => setActive(i)}>
                  <Icon name={row.icon} size={24} className="arbor-line-row-icon" />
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
                    <Icon name={row.icon} size={22} className={`arbor-line-row-icon ${glyphMirror(row.icon) ?? ""}`.trim()} style={{ color: row.color }} />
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
      ) : phase.kind === "suggest" ? (
        <LineSuggest uiLang={uiLang} area={phase.area} busy={busy} hardMomentDoor={hardMomentDoor} keepRef={keepRef}
          onKeep={() => { void keep(); }} onEdit={edit} onHardMoment={onHardMoment} onDismiss={dismiss} />
      ) : phase.kind === "kept" ? (
        <LineKept uiLang={uiLang} area={phase.area} undoRef={undoRef} onUndo={() => { void undo(); }} />
      ) : <div className={`arbor-line${open ? " is-open" : ""}${knowsShown ? " is-knows" : ""}`} data-testid="arbor-line" data-state="ready"
          onPointerDown={pressStart} onPointerUp={pressEnd} onPointerLeave={pressEnd} onPointerCancel={pressEnd}>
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
          // HEBREW-01: an empty field takes the interface's direction, so the Hebrew prompt
          // starts beside the spark; the parent's own words then set their own.
          dir={chatInput ? "auto" : uiLang === "he" ? "rtl" : "ltr"}
          value={chatInput}
          placeholder={placeholder}
          onChange={(e) => { setChatInput(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {/* H31: offline nothing is asked, so the Line drops what a request would carry (CAP-Device). */}
        {knows && online && (
          <button type="button" className="arbor-line-knows" data-testid="line-knows" onClick={onKnows}
            aria-label={t("companion.line.knows-aria", { scope: knowsScope({ knows, topic: topicWords }) })}>
            <span className="arbor-line-knows-pill">{t("companion.line.knows", { scope: "" }).trim()} <bdi dir="auto">{knows}</bdi>{topicWords && <> · <bdi dir="auto" className="arbor-line-knows-topic">{topicWords}</bdi></>}</span>
          </button>
        )}
        <button type="button" className="arbor-line-photo" data-testid="line-photo" onClick={() => { setOpen(false); openCaptureSheet({ mode: "photo" }); }} aria-label={t("companion.line.photo-aria")} title={t("companion.line.photo-aria")}>
          <Icon name="photo_camera" size={21} />
        </button>
        <button type="button" className="arbor-line-voice" data-testid="line-voice" onClick={onVoice} aria-label={t("companion.line.talk-aria")} title={t("companion.line.talk-aria")}>
          <Icon name="mic" size={22} fill={1} />
        </button>
      </div>}
      <p className="sr-only" role="status" aria-live="polite" data-testid="line-announce">{announce}</p>
    </div>
  );
}

/** S2: Arbor's suggestion for the parent's words: the area they sound like (on the device,
 *  lib/areas/momentOffer, the parent's own words only), else the area the page has open,
 *  else none ("A moment to keep"). An area id only: never a count or a verdict. */
export function lineSuggestion(words: string, openArea: DomainId | null): { words: string; area: DomainId | null } {
  const w = words.trim();
  return { words: w, area: areaGuess(w) ?? openArea ?? null };
}

/** The moment Keep writes: the parent's words as written, on the area's shelf when there is one. */
export function lineKeepOptions(words: string, area: DomainId | null): { shelf?: ReturnType<typeof shelfForArea> } {
  return area ? { shelf: shelfForArea(area, words) } : {};
}

const areaShort = (uiLang: "en" | "he", area: DomainId) => translate(uiLang, `elev.domains.${area}.short`);

/** A-System §5.3 "Arbor suggests": the dashed pencil bar with ONE Keep; Edit, the hard-moment
 *  door (behind its pilot gate) and Not now wait quietly above it. */
export function LineSuggest({ uiLang, area, busy, hardMomentDoor, keepRef, onKeep, onEdit, onHardMoment, onDismiss }: {
  uiLang: "en" | "he"; area: DomainId | null; busy: boolean; hardMomentDoor: boolean;
  keepRef?: React.Ref<HTMLButtonElement>;
  onKeep: () => void; onEdit: () => void; onHardMoment: () => void; onDismiss: () => void;
}) {
  const lc = (key: LineCopyKey, vars?: Record<string, string>) => lineCopy(uiLang, key, vars);
  const what = area ? lc("suggest.area", { area: areaShort(uiLang, area) }) : lc("suggest.none");
  const [before, after = ""] = lc("suggest.area").split("{area}");
  return (<>
    <div className="arbor-line-more" data-testid="line-suggest-more">
      <button type="button" className="arbor-line-more-btn" data-testid="line-suggest-edit" onClick={onEdit}>{lc("suggest.edit")}</button>
      {hardMomentDoor && (
        <button type="button" className="arbor-line-hard" data-testid="launcher-hard-moment" onClick={onHardMoment} aria-label={translate(uiLang, "companion.input.hard-moment-aria")}>
          {translate(uiLang, "companion.input.hard-moment")}
        </button>
      )}
      <button type="button" className="arbor-line-more-btn" data-testid="line-suggest-dismiss" onClick={onDismiss}>{lc("suggest.dismiss")}</button>
    </div>
    <div className="arbor-line is-suggest" data-testid="arbor-line" data-state="suggest" role="group" aria-label={lc("suggest.label")}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onDismiss(); } }}>
      <p className="arbor-line-suggest" data-testid="line-suggest">
        <span className="sr-only">{lc("suggest.label")}: </span>
        {area ? <>{before}<b><bdi>{areaShort(uiLang, area)}</bdi></b>{after}</> : lc("suggest.none")}
      </p>
      <button ref={keepRef} type="button" className="arbor-line-keep" data-testid="line-keep" onClick={onKeep} disabled={busy}
        aria-label={lc("suggest.keep-aria", { what })}>
        {lc("suggest.keep")}
      </button>
    </div>
  </>);
}

/** A-System §5.4 "Kept": one dark receipt, always with Undo. */
export function LineKept({ uiLang, area, undoRef, onUndo }: {
  uiLang: "en" | "he"; area: DomainId | null; undoRef?: React.Ref<HTMLButtonElement>; onUndo: () => void;
}) {
  const words = area ? lineCopy(uiLang, "kept.area", { area: isolate(areaShort(uiLang, area)) }) : lineCopy(uiLang, "kept.none");
  return (
    <div className="arbor-line is-kept" data-testid="arbor-line" data-state="kept">
      <Icon name="check_circle" size={20} className="arbor-line-kept-icon" />
      <p className="arbor-line-kept" role="status" aria-live="polite" data-testid="line-kept">{words}</p>
      <button ref={undoRef} type="button" className="arbor-line-undo" data-testid="line-undo" onClick={onUndo}
        aria-label={lineCopy(uiLang, "kept.undo-aria", { what: words })}>{lineCopy(uiLang, "kept.undo")}</button>
    </div>
  );
}
