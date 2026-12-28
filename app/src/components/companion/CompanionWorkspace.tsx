import { translate as inputText } from "../../lib/i18n";
import React, { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useDialog } from "../../hooks/useDialog";
import { useVisualViewportInset } from "../../hooks/useVisualViewportInset";
import { lineListening, useLineVoice } from "../../lib/lineVoice";
import { COMPANION_CLOSE_EVENT, COMPANION_CONVERSATION_EVENT, dropQueuedConversationVoice, registerConversationShown, requestCompanionConversation, startConversationVoice, type CompanionConversationRequest } from "../../lib/companionConversation";
import { trackCompanionPanelOpen } from "../../lib/kpiEvents";
import { isKidModeActive } from "../../lib/kidModeGate";
import Icon from "../ui/Icon";
import { ArborMark } from "../ui/ArborMark";
import { ErrorBoundary } from "../ErrorBoundary";
import { availableHardMomentCards } from "../../content/selectCards";
import { ageMonthsFromProfile } from "../../lib/childAge";
import { openFamilyTopicSheet } from "./familyTopicEvents";
import CompanionPanelMenu, { type CompanionPanelAction } from "./CompanionPanelMenu";
import ArborLine, { LINE_FOCUS_EVENT, requestLineFocus } from "../line/ArborLine";
import { clearLineCrisis } from "../../lib/lineCrisis";
import { answerViewCopy } from "../coach/answerViewCopy";
import { fmtDayTimeV10 } from "../../lib/formatDate";
import { formatChildAge } from "../../lib/age/format";
import { homeForTab } from "../../lib/companionPlaces";
import "./companionWorkspace.css";

const CoachTab = lazy(() => import("../tabs/CoachTab"));
type SettledAnswerInfo = import("../tabs/CoachTab").SettledAnswerInfo;

/** The route segment of a place address: "#/language/said?x=1" -> "language".
 *  A sub-route (lib/routes SUB_ROUTES) is that route's own address, so it is
 *  kept and given back whole, not cut to the bare route. */
const placeKey = (hash: string) => hash.replace(/^#\/?/, "").split("?")[0].split("/")[0];

/** Mounted above routes: changing a view must not restart a draft, turn or microphone session. */
export default function CompanionWorkspace({ children, kidLocked }: { children: React.ReactNode; kidLocked: boolean }) {
  const { activeTab, setActiveTab, childProfile, activeFamilyTopic, setChatInput, chatInput, openHardMomentNow, newConversation } = useArbor();
  const { uiLang, t } = useLanguage();
  // B-ASKJB-39: the hard-moment sheet is one tap from every parent screen. Same gate
  // as Now's door (a pilot guide fits this child and language); Now keeps its own door.
  const hardMomentDoor = useMemo(() => {
    const at = new Date();
    return availableHardMomentCards({ now: at, ageMonths: ageMonthsFromProfile(childProfile, at), locale: uiLang === "he" ? "he" : "en" }).length > 0;
  }, [childProfile, uiLang]);
  // F-TALK-1: Talk is a panel, never a page. A conversation route (#/coach,
  // #/scholar and their aliases) opens the panel over the last place and the
  // address goes back to that place; at >= 1280 px the panel docks beside it.
  const routeIsConversation = activeTab === "coach" || activeTab === "scholar";
  // Under Kid Mode a conversation route is held, never opened (see below).
  const [open, setOpen] = useState(routeIsConversation && !kidLocked);
  const [mounted, setMounted] = useState(routeIsConversation && !kidLocked);
  const [expanded, setExpanded] = useState(false);
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1280px)").matches);
  const previousChild = useRef(childProfile.id);
  const returnTab = useRef<"overview" | typeof activeTab>("overview");
  // The place under the panel: its page stays rendered while a conversation
  // route is replaced by it (no blank frame, no remount), and its own address,
  // query included, comes back.
  const placeChildren = useRef<React.ReactNode>(undefined);
  const placeHash = useRef<string | null>(null);
  const redirectTo = useRef<typeof activeTab | null>(null);
  // A conversation route that arrived while Kid Mode froze navigation.
  const heldByKid = useRef(false);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  if (!routeIsConversation) placeChildren.current = children;
  // H03: the Arbor Line's field — where focus returns after the conversation closes.
  const launchRef = useRef<HTMLInputElement>(null);
  // Painted home: the Line is out of sight at rest, so focus returns to the Ask button on screen.
  const askDoorRef = useRef<{ readonly current: HTMLElement | null }>({
    get current() {
      const doors = typeof document === "undefined" || !document.querySelectorAll ? [] : Array.from(document.querySelectorAll<HTMLElement>('[data-testid^="ask-button-"]'));
      return doors.find((el) => el.getClientRects().length > 0) ?? launchRef.current;
    },
  }).current;
  const closeFocus = useRef<{ childId: string; tab: typeof activeTab } | null>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLDivElement>(null);
  const visible = open && !kidLocked;
  // S6 (T-Answer-D, ANSWER-01/03): once the thread holds a settled answer the
  // conversation is the place's main view at every width: no drawer, no
  // full-screen overlay. The shell's rail, child row and phone tab bar stay;
  // the page underneath stays mounted (hidden) and comes back with "< Place".
  const [settled, setSettled] = useState<SettledAnswerInfo>(null);
  const answerView = visible && !expanded && settled !== null;
  const modal = visible && !answerView && (!wide || expanded);
  const lineVoice = useLineVoice();
  const lineHears = lineListening(lineVoice);
  const close = () => {
    closeFocus.current = { childId: childProfile.id, tab: activeTab };
    // B-VOICE-08: closed means closed, now: a door tap still queued for the
    // conversation is dropped and no voice start is accepted from here on.
    openRef.current = false;
    dropQueuedConversationVoice();
    setOpen(false);
  };
  // Replaces the conversation address with the place's own (replaceState, so
  // Back never lands on a conversation route again). A place address that is
  // more than the bare route (a query, #/development?view=program, or a
  // sub-route, #/language/said) is re-read by the app's own hash listener; a
  // plain one moves through setActiveTab.
  const returnToPlace = () => {
    const place = returnTab.current;
    redirectTo.current = place;
    const hash = placeHash.current;
    if (hash && hash !== `#/${place}`) {
      try {
        window.history.replaceState(window.history.state, "", hash);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        return;
      } catch { /* no history API: the plain path below still moves the route */ }
    }
    try { window.history.replaceState(window.history.state, "", `#/${place}`); } catch { /* no history API */ }
    setActiveTab(place);
  };
  // FEAT-01: the header menu reaches existing controls only. New conversation
  // is the history row's own handler (the question stays); history and tone
  // belong to the conversation, so they go through its one door.
  const panelAction = (action: CompanionPanelAction) => {
    if (action === "new") newConversation();
    else if (action === "history" || action === "tone") requestCompanionConversation({ panel: action, source: "panel-menu" });
    else if (action === "remembers") {
      // "What Arbor remembers" is a page, so the panel closes at every width
      // (thread and draft stay mounted; the launcher brings them back) and
      // focus lands on the launcher once the memory page has committed.
      closeFocus.current = { childId: childProfile.id, tab: "memory" };
      opener.current = null;
      setOpen(false);
      setActiveTab("memory");
    }
    else setExpanded(value => !value);
  };
  // Direct Coach/Scholar entry has no mounted launcher until close commits.
  // Restore only an explicit close, after route/dialog cleanup; newer context
  // owns focus and cancels this return rather than moving or scrolling it.
  // Layout timing keeps an older opening effect from consuming a newer close.
  useLayoutEffect(() => {
    const request = closeFocus.current;
    if (!request) return;
    if (open || kidLocked || childProfile.id !== request.childId || activeTab !== request.tab) {
      closeFocus.current = null;
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (closeFocus.current !== request) return;
      closeFocus.current = null;
      // v3 F-SHELL-3 (WCAG 2.4.3): a conversation a chrome door opened (the
      // phone dock's Talk, the sidebar's Talk) gives focus back to that door
      // while it is still on screen; otherwise to the launcher, as before.
      const door = opener.current;
      opener.current = null;
      if (!isKidModeActive()) (door?.isConnected && door.getClientRects().length ? door : askDoorRef.current)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, kidLocked, childProfile.id, activeTab]);
  const { ref: panelRef } = useDialog<HTMLElement>({ open: modal, onClose: close, returnFocusRef: askDoorRef, persistentLayer: true });
  // F-TALK-2 / MOB-03: full-screen on a phone, the composer stays above the keyboard.
  useVisualViewportInset(modal);
  useEffect(() => {
    if (visible && !modal) panelRef.current?.focus();
  }, [visible, modal, panelRef]);
  // A ref, not `open`: the seed listener's closure can be a render behind.
  const openRef = useRef(open);
  openRef.current = open;
  const kidLockedRef = useRef(kidLocked);
  kidLockedRef.current = kidLocked;
  // B-VOICE-08 / B-VOICE-02: a voice start (a door, a queued tap, the start
  // after a card's words) is accepted only while the conversation is shown or
  // opening inside this tap (show() sets the ref before the start runs); every
  // way it hides drops a tap still queued for it.
  useEffect(() => registerConversationShown(() => openRef.current && !kidLockedRef.current), []);
  useEffect(() => { if (!visible) dropQueuedConversationVoice(); }, [visible]);
  // v3 F-SHELL-3: the chrome door (outside the workspace: the phone dock, the
  // sidebar) that opened the conversation, so an explicit close returns to it.
  const opener = useRef<HTMLElement | null>(null);
  const show = (via: "line" | "seed" | "route") => {
    if (!openRef.current && via !== "seed") opener.current = null;
    if (!openRef.current) trackCompanionPanelOpen(via);
    openRef.current = true;
    setMounted(true); setOpen(true);
  };
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1280px)");
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  // Layout timing: the conversation route is replaced before paint, so the
  // address and the page underneath never show a conversation "page".
  // F-TALK-1 (review r1): Kid Mode freezes parent navigation (setActiveTab and
  // the hash listener are both gated), so a conversation route that arrives
  // under it (a reload on #/coach with Kid Mode still open) is held, not half
  // converted; the unlock effect below returns it to the place. The gate is
  // read too, because it can lead the kidLocked prop by a commit.
  useLayoutEffect(() => {
    if (routeIsConversation) { if (kidLocked || isKidModeActive()) heldByKid.current = true; else { show("route"); setExpanded(false); returnToPlace(); } }
    else {
      returnTab.current = activeTab; setExpanded(false);
      try {
        const hash = window.location.hash;
        placeHash.current = placeKey(hash) === activeTab ? hash : null;
      } catch { placeHash.current = null; }
      // Arriving back at the place from a conversation route keeps the panel open.
      const arrived = redirectTo.current === activeTab;
      redirectTo.current = null;
      // An answer's own action (Plan, Teacher note, Specialist, Manage memory)
      // moved the page. Below 1280px the panel is full-screen and would hide
      // the page the parent just asked for, so it steps aside; the draft and
      // thread stay mounted and the launcher brings them back. Wide screens
      // keep it docked beside the page.
      if (!arrived && !wide) setOpen(false);
    }
  }, [activeTab]);
  // A query change inside the same place (#/development to ?view=program) is
  // the place's address too.
  useEffect(() => {
    const remember = () => {
      try {
        const hash = window.location.hash;
        if (placeKey(hash) === activeTabRef.current) placeHash.current = hash;
      } catch { /* no location */ }
    };
    window.addEventListener("hashchange", remember);
    return () => window.removeEventListener("hashchange", remember);
  }, []);
  useEffect(() => {
    const receive = (event: Event) => {
      if (kidLocked) return;
      const detail = (event as CustomEvent<CompanionConversationRequest>).detail;
      if (typeof detail?.prompt === "string") setChatInput(current => current.trim() && current.trim() !== detail.prompt?.trim() ? `${current}\n\n${detail.prompt}` : detail.prompt ?? current);
      if (!openRef.current) {
        const from = document.activeElement as HTMLElement | null;
        opener.current = from && from !== document.body && !workspaceRef.current?.contains(from) ? from : null;
      }
      show("seed");
    };
    window.addEventListener(COMPANION_CONVERSATION_EVENT, receive);
    return () => window.removeEventListener(COMPANION_CONVERSATION_EVENT, receive);
  }, [kidLocked, setChatInput]);
  useEffect(() => {
    const stepAside = () => {
      // The destination owns focus. Keep the thread and draft mounted, while
      // giving its reviewed Care packet the full available reading width.
      closeFocus.current = null;
      opener.current = null;
      openRef.current = false;
      setOpen(false);
    };
    window.addEventListener(COMPANION_CLOSE_EVENT, stepAside);
    return () => window.removeEventListener(COMPANION_CLOSE_EVENT, stepAside);
  }, []);
  // H03 (critic r1): search lives in the Line, and the Line is mounted only while the
  // conversation is hidden. Ctrl/Cmd-K, every old search door (Shell re-dispatches them as
  // requestLineFocus) and the docked panel's own search button therefore step the panel
  // aside (thread and draft stay mounted, as for "What Arbor remembers") and focus the Line
  // once it has mounted. Safety has no Line (COPY-RULES 8): the hotkey is a no-op there.
  const lineFocusPending = useRef(false);
  useEffect(() => {
    const toLine = () => {
      if (kidLockedRef.current || !openRef.current || activeTabRef.current === "safety") return;
      closeFocus.current = null;
      opener.current = null;
      openRef.current = false;
      lineFocusPending.current = true;
      setOpen(false);
    };
    window.addEventListener(LINE_FOCUS_EVENT, toLine);
    return () => window.removeEventListener(LINE_FOCUS_EVENT, toLine);
  }, []);
  useEffect(() => {
    if (visible || !lineFocusPending.current) return;
    lineFocusPending.current = false;
    // The Line's own listener registered in its mount effect (children first), so it hears this.
    if (!kidLocked && activeTab !== "safety") requestLineFocus();
  }, [visible, kidLocked, activeTab]);
  useEffect(() => {
    if (previousChild.current === childProfile.id) return;
    previousChild.current = childProfile.id;
    // H03 (line.md Risks): a Line send or voice tap still waiting for the conversation is
    // dropped explicitly on a child switch and on Kid Mode, even if the panel was already hidden.
    dropQueuedConversationVoice();
    // H03 · B-ASKJB-49 (line.md PR-C): the helplines card is cleared on a child switch.
    clearLineCrisis();
    setOpen(false); setMounted(false); setExpanded(false); setSettled(null);
  }, [childProfile.id]);
  // H03 · B-ASKJB-49: arriving at Safety by any route (the card's own door, the rail, a deep
  // link) clears the card: Safety carries the helplines itself.
  useEffect(() => { if (activeTab === "safety") clearLineCrisis(); }, [activeTab]);
  useEffect(() => { if (kidLocked) { dropQueuedConversationVoice(); setOpen(false); } }, [kidLocked]);
  // B-VOICE-08 round 4: the conversation is NOT mounted ahead of a tap. A page
  // the parent has not asked to talk on carries none of its DOM (no module or
  // primary-move stamp, nothing to count or focus): the one-primary-move law.
  // A voice door tap before it exists is queued (lib/companionConversation)
  // and runs when the conversation mounts and registers its start.
  // The parent is back: a held conversation route goes quietly to the place
  // (the launcher is there; nothing opens on the child's last screen).
  useLayoutEffect(() => {
    if (kidLocked || !heldByKid.current) return;
    heldByKid.current = false;
    if (activeTabRef.current === "coach" || activeTabRef.current === "scholar") returnToPlace();
  }, [kidLocked]);

  // The launcher owns an intrinsic-height row outside the main scrollport.
  // Measure translated/wrapped chrome for keyboard clearance and the actual
  // fixed mobile nav (its buttons can be taller than the old --mobile-nav-h).
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const launcher = launcherRef.current;
    const navigation = workspace.closest(".arbor-app")?.querySelector<HTMLElement>(":scope > nav");
    const measure = () => {
      workspace.style.setProperty("--companion-launcher-height", `${launcher?.getBoundingClientRect().height ?? 0}px`);
      if (navigation) workspace.style.setProperty("--companion-navigation-height", `${navigation.getBoundingClientRect().height}px`);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (launcher) observer?.observe(launcher);
    if (navigation) observer?.observe(navigation);
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [visible, kidLocked, uiLang, activeTab, chatInput]);

  // B-VOICE-08: one tap into a spoken conversation. The Line's microphone opens the panel and
  // starts its ONE Talk path in the same call stack (the iOS microphone rule): no await, no
  // timer before it. H03: one source for every screen, "line-voice".
  const talkNow = () => {
    startConversationVoice({ source: "line-voice" });
  };
  const openQuestion = () => openFamilyTopicSheet();
  const topicTitle = activeFamilyTopic?.title ?? "";
  // S6 (T-Answer-D): the answer view's top row, "< Place · <child>, <age> · ARBOR'S ANSWER · <when>".
  const view = answerViewCopy(uiLang);
  const home = homeForTab(activeTab);
  const homeName = (home.kind === "place" ? home.place : home.door)[uiLang === "he" ? "he" : "en"];
  const childFirstName = (childProfile.name || "").split(" ")[0] || childProfile.name || "";
  const childChip = [childFirstName, formatChildAge(childProfile, t)].filter(Boolean).join(", ");
  const answerWhen = settled?.at ? fmtDayTimeV10(settled.at, uiLang === "he" ? "he" : "en") : "";
  const answerTop = answerView && (
    <header className="answer-top" data-testid="answer-top">
      <button type="button" className="answer-top__back" data-testid="answer-back" onClick={close} aria-label={view.back(homeName)}>
        <Icon name="chevron_left" size={18} className="rtl:-scale-x-100" />{homeName}
      </button>
      <span className="answer-top__child" data-testid="answer-child">
        {childProfile.photoUrl
          ? <img src={childProfile.photoUrl} alt="" width={22} height={22} />
          : <span className="answer-top__initial" aria-hidden="true">{childFirstName.charAt(0)}</span>}
        <bdi>{childChip}</bdi>
      </span>
      <p id="companion-conversation-title" className="answer-top__eyebrow" role="heading" aria-level={2}>{view.eyebrow}{answerWhen && <span className="answer-top__when"> · {answerWhen}</span>}</p>
      <span className="answer-top__end">
        <CompanionPanelMenu uiLang={uiLang === "he" ? "he" : "en"} panelVisible={visible} wide={false} expanded={false} onSelect={panelAction} />
      </span>
    </header>
  );
  return <div ref={workspaceRef} className={`companion-workspace${visible ? " is-open" : ""}${expanded ? " is-expanded" : ""}${answerView ? " is-answer-view" : ""}`}>
    {routeIsConversation && placeChildren.current !== undefined ? placeChildren.current : children}
    <div className="companion-panel-layer" data-arbor-dialog-layer>
    {modal && <button type="button" tabIndex={-1} className="companion-workspace-backdrop" aria-label={inputText(uiLang, "companion.input.close-conversation")} onClick={close} />}
    {mounted && !kidLocked && <aside ref={panelRef} tabIndex={-1} hidden={!visible} className="arbor-parent companion-conversation" role={modal ? "dialog" : answerView ? "region" : "complementary"} aria-modal={modal || undefined} aria-labelledby="companion-conversation-title">
      {answerView ? answerTop : <header className="companion-conversation-heading">
        <ArborMark size={30} />
        <div className="companion-conversation-identity">
          <h2 id="companion-conversation-title">{inputText(uiLang, "companion.door.talk")}</h2>
          {/* FEAT-05 / F-TALK-1: the active question opens the question sheet; text
              only, never a count or dot. Beside a wide page it is the chip alone;
              below 1280 px it is one muted line, "<child> · <question>". Without
              a question the header names the child. */}
          <div className="companion-conversation-context">
            {!activeFamilyTopic ? <span className="companion-conversation-name">{inputText(uiLang, "companion.conversation.about", { name: (childProfile.name || "").split(" ")[0] || childProfile.name })}</span>
              : wide ? <button type="button" className="companion-topic-chip" data-testid="conversation-topic-chip" aria-haspopup="dialog" aria-label={inputText(uiLang, "companion.topic-chip.open", { value0: topicTitle })} onClick={openQuestion}>
                <span className="companion-topic-chip-pill"><Icon name="bookmark" size={16} className="companion-topic-chip-icon" /><span className="companion-topic-chip-text" dir="auto">{topicTitle}</span></span>
              </button>
              : <button type="button" className="companion-topic-line" data-testid="conversation-topic-chip" aria-haspopup="dialog" aria-label={inputText(uiLang, "companion.topic-chip.open", { value0: topicTitle })} onClick={openQuestion}>
                <span className="companion-topic-line-text"><bdi dir="auto">{childProfile.name}</bdi> · <bdi dir="auto">{topicTitle}</bdi></span>
              </button>}
          </div>
        </div>
        {/* H03 (critic r1): while the conversation is shown the Line is not, so search keeps a
            door here at every width (docked at >= 1280 px included). It steps the panel aside
            and focuses the Line; Ctrl/Cmd-K does the same. */}
        {activeTab !== "safety" && <button type="button" className="companion-chrome-button" data-testid="conversation-search" onClick={requestLineFocus} aria-label={inputText(uiLang, "top.searchHint")} title={inputText(uiLang, "top.searchHint")}><Icon name="search" size={22} /></button>}
        <CompanionPanelMenu uiLang={uiLang === "he" ? "he" : "en"} panelVisible={visible} wide={wide} expanded={expanded} onSelect={panelAction} />
        <button type="button" className="companion-chrome-button" onClick={close} aria-label={inputText(uiLang, "companion.input.close-conversation-and-return-to-the-page")}><Icon name="close" size={22} /></button>
      </header>}
      <ErrorBoundary><Suspense fallback={<p className="companion-loading" role="status">{inputText(uiLang, "companion.input.opening-your-conversation")}</p>}>
        <CoachTab key={childProfile.id} embedded visible={visible} answerView={answerView} onSettledAnswer={setSettled} />
      </Suspense></ErrorBoundary>
    </aside>}
    </div>
    {/* v10 (COPY-RULES 8): Safety & urgent help has no Line: under stress the page is
        the one thing on screen, and its own escalation paths are there.
        H03 (Arbor 2.0, D1): the Arbor Line replaces the capture dock, the search door and
        the Talk door. It shows only while the conversation is hidden, so its field and the
        composer (the same draft) are never on screen together. The rail keeps its testid
        for one release (companion-launcher-rail). */}
    {/* Polish 2 Dec (A-System §5.2): while the docked conversation listens, the Line comes
        back beside it in its listening state (bars and the words as heard, no field). */}
    {(!visible || (lineHears && !modal)) && !kidLocked && activeTab !== "safety" && <div className="arbor-parent companion-launcher-rail companion-line-rail" data-testid="companion-launcher-rail">
      <ArborLine
        uiLang={uiLang === "he" ? "he" : "en"}
        rootRef={launcherRef}
        inputRef={launchRef}
        hardMomentDoor={hardMomentDoor}
        onOpen={() => show("line")}
        onSend={() => { show("line"); requestCompanionConversation({ source: "line", send: true }); }}
        onVoice={talkNow}
        onHardMoment={() => openHardMomentNow()}
        onKnows={() => { closeFocus.current = { childId: childProfile.id, tab: "memory" }; opener.current = null; setActiveTab("memory"); }}
        listening={visible && lineHears ? { words: lineVoice.words } : null}
      />
    </div>}
  </div>;
}
