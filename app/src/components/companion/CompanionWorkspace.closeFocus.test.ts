import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";

/** The actual component, hooks and React commits run in the existing Node XML
 * host. This proves callback/ref lifecycle, not browser layout or focus order;
 * exact CI report-close-return remains the rendered acceptance gate. */
async function mountedCloseProof() {
  const fs = require("node:fs"), ts = require("typescript");
  const { DOMParser } = require("@xmldom/xmldom");
  const doc = new DOMParser().parseFromString('<html><head></head><body></body></html>', 'text/html');
  doc.body = doc.getElementsByTagName("body")[0]; doc.head = doc.getElementsByTagName("head")[0];
  const focusCalls = [];
  const attach = el => {
    el.addEventListener = el.removeEventListener = () => {};
    el.style = { setProperty() {}, removeProperty() {} };
    el.getRootNode = () => doc; el.ownerDocument = doc;
    el.closest = () => null;
    el.getBoundingClientRect = () => ({ height: 54 });
    el.focus = options => { doc.activeElement = el; focusCalls.push({ el, options }); };
    return el;
  };
  const create = doc.createElement.bind(doc), createNS = doc.createElementNS.bind(doc);
  doc.createElement = name => attach(create(name)); doc.createElementNS = (namespace, name) => attach(createNS(namespace, name));
  Array.from(doc.getElementsByTagName("*")).forEach(attach);
  doc.addEventListener = doc.removeEventListener = () => {};
  let wide = false, gate = false;
  const view = { document: doc, HTMLIFrameElement: class {}, HTMLElement: class {}, addEventListener() {}, removeEventListener() {}, navigator: { userAgent: "node-workspace-proof" }, location: { protocol: "http:" },
    matchMedia: () => ({ matches: wide, addEventListener() {}, removeEventListener() {} }) };
  const frames = new Map(); let nextFrame = 0;
  const door = { drops: 0, read: null };
  Object.assign(globalThis, { document: doc, window: view, requestAnimationFrame: callback => { const id = ++nextFrame; frames.set(id, callback); return id; }, cancelAnimationFrame: id => frames.delete(id) });
  doc.defaultView = view; doc.activeElement = doc.body;
  const React = require("react"), { createRoot } = require("react-dom/client"), { flushSync } = require("react-dom");
  const Context = React.createContext(null);
  const callbacks = { close: null, launch: null, menu: null };
  const react = { ...React, lazy: () => () => null, createElement: (type, props, ...children) => {
    if (type === "button" && props?.className === "companion-launch-main") callbacks.launch = props.onClick;
    if (type === "button" && props?.className === "companion-chrome-button" && props["aria-label"]?.includes("close-conversation")) callbacks.close = props.onClick;
    return React.createElement(type, props, ...children);
  } };
  const component = { exports: {} as { default: (props: any) => any } };
  const code = ts.transpileModule(fs.readFileSync("src/components/companion/CompanionWorkspace.tsx", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  new Function("require", "module", "exports", code)(name => {
    if (name === "react") return { __esModule: true, default: react, ...react };
    if (name === "../../context/ArborContext") return { useArbor: () => React.useContext(Context) };
    if (name === "../../context/LanguageContext") return { useLanguage: () => ({ uiLang: "en" }) };
    if (name === "../../hooks/useDialog") return { useDialog: () => ({ ref: React.useRef(null) }) };
    if (name === "../../hooks/useVisualViewportInset") return { useVisualViewportInset() {} };
    if (name === "../../design/useComposition") return { useComposition: () => (wide ? "desk" : "phone") };
    if (name === "../../lib/i18n") return { translate: (_lang, key) => key };
    if (name === "../../lib/kidModeGate") return { isKidModeActive: () => gate };
    // B-VOICE-08 round 3: the door seam records what the workspace reports.
    if (name === "../../lib/companionConversation") return { COMPANION_CONVERSATION_EVENT: "test-conversation",
      dropQueuedConversationVoice() { door.drops += 1; },
      registerConversationShown(read) { door.read = read; return () => { if (door.read === read) door.read = null; }; } };
    if (name === "../../lib/kpiEvents") return { trackCompanionPanelOpen() {} };
    // H03 · B-ASKJB-49: the Line's crisis card store (cleared on child switch and at Safety).
    if (name === "../../lib/lineCrisis") return { clearLineCrisis() {} };
    if (name === "../../lib/lineVoice") return { useLineVoice: () => ({ phase: "off", words: "" }), lineListening: () => false };
    if (name === "../../content/selectCards") return { availableHardMomentCards: () => [] };
    if (name === "../../lib/childAge") return { ageMonthsFromProfile: () => 48 };
    if (name === "./nowViewCopy") return { NOW_COPY: { en: { talk: "Ask", captureShort: "Keep" } } };
    if (name === "./familyTopicEvents") return { openFamilyTopicSheet() {} };
    // H03: the Arbor Line is the launcher. Its field is the focus-return target; an empty
    // Enter (onOpen) opens the conversation, as the dock's Ask did.
    if (name === "../line/ArborLine") return { __esModule: true, LINE_FOCUS_EVENT: "test-line-focus", requestLineFocus() {}, visibleAskButton: () => undefined, default: props => {
      callbacks.launch = props.onOpen;
      return React.createElement("div", { ref: props.rootRef }, React.createElement("input", { ref: props.inputRef, className: "arbor-line-input" }));
    } };
    if (name === "./CompanionPanelMenu") return { __esModule: true, default: props => { callbacks.menu = props.onSelect; return null; } };
    if (name === "../ui/Icon") return { __esModule: true, default: () => null };
    if (name === "../ui/ArborMark") return { ArborMark: () => null };
    if (name === "../ErrorBoundary") return { ErrorBoundary: props => props.children };
    // S6: the answer view's top row (only drawn over a settled answer).
    if (name === "../coach/answerViewCopy") return { answerViewCopy: () => ({ eyebrow: "Arbor's answer", back: place => `Back to ${place}` }) };
    if (name === "../../lib/formatDate") return { fmtDayTimeV10: () => "" };
    if (name === "../../lib/age/format") return { formatChildAge: () => "" };
    if (name === "../../lib/companionPlaces") return { homeForTab: () => ({ kind: "place", place: { en: "Now", he: "Now" } }) };
    if (name.endsWith(".css")) return {};
    throw new Error(`UNMOCKED_IMPORT:${name}`);
  }, component, component.exports);
  const paint = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback()); };
  // `kid` mounts with Kid Mode already open (the gate and the prop), as after
  // a reload; setActiveTab is frozen under the gate, as ArborContext's is.
  function mount(tab, isWide = false, kid = false) {
    wide = isWide; gate = kid; frames.clear(); focusCalls.length = 0;
    const container = doc.createElement("div"); doc.body.appendChild(container);
    const root = createRoot(container);
    let update, current;
    function Driver() {
      const [state, setState] = React.useState({ activeTab: tab, childProfile: { id: "child-a", name: "Noa", age: 4 }, kidLocked: kid });
      update = patch => setState(value => ({ ...value, ...patch })); current = state;
      const value = { ...state, activeFamilyTopic: null, chatInput: "", setActiveTab: activeTab => { if (!gate) update({ activeTab }); }, setChatInput() {}, openCaptureSheet() {}, openHardMomentNow() {} };
      return React.createElement(Context.Provider, { value }, React.createElement(component.exports.default, { kidLocked: state.kidLocked }, React.createElement("main", null, "Page")));
    }
    flushSync(() => root.render(React.createElement(Driver)));
    const launcher = () => Array.from(container.getElementsByTagName("input")).find((el: any) => el.getAttribute("class") === "arbor-line-input");
    return {
      update: patch => flushSync(() => update(patch)),
      close: () => flushSync(() => callbacks.close()), launch: () => flushSync(() => callbacks.launch()),
      tab: () => current.activeTab, launcher,
      panel: () => container.getElementsByTagName("aside").length > 0,
      clearFocus: () => { doc.activeElement = doc.body; focusCalls.length = 0; },
      focused: () => !!launcher() && doc.activeElement === launcher(),
      focusedWithoutScroll: () => !!launcher() && focusCalls.some(call => call.el === launcher() && call.options?.preventScroll === true),
      unmount: () => { flushSync(() => root.unmount()); doc.body.removeChild(container); },
    };
  }
  const returned = [];
  for (const route of ["coach", "scholar"]) for (const isWide of [false, true]) {
    const h = mount(route, isWide); h.clearFocus(); h.close();
    const beforePaint = h.focused(); paint();
    returned.push({ route, wide: isWide, target: h.tab(), beforePaint, focused: h.focused(), preventScroll: h.focusedWithoutScroll() }); h.unmount();
  }
  for (const mode of ["launcher", "sidebar"]) for (const isWide of [false, true]) {
    const h = mount("milestones", isWide);
    if (mode === "launcher") h.launch(); else { h.update({ activeTab: "coach" }); await new Promise(resolve => setImmediate(resolve)); }
    h.clearFocus(); h.close(); const scheduled = frames.size; const beforePaint = h.focused(); paint();
    returned.push({ route: mode, scheduled, launcher: !!h.launcher(), wide: isWide, target: h.tab(), beforePaint, focused: h.focused(), preventScroll: h.focusedWithoutScroll() }); h.unmount();
  }
  const cancelled = {};
  for (const reason of ["child", "kid", "gate", "reopen", "navigate", "unmount"]) for (const entry of ["coach", "launcher"]) {
    const h = mount(entry === "coach" ? "coach" : "milestones");
    if (entry === "launcher") h.launch();
    h.close(); h.clearFocus();
    const scheduled = frames.size > 0;
    if (reason === "child") h.update({ childProfile: { id: "child-b", name: "Other", age: 5 } });
    if (reason === "kid") h.update({ kidLocked: true });
    if (reason === "gate") gate = true; // Global gate can lead the prop commit.
    if (reason === "reopen") h.launch();
    if (reason === "navigate") h.update({ activeTab: "development" });
    if (reason === "unmount") h.unmount();
    paint(); cancelled[reason] = (cancelled[reason] ?? true) && scheduled && focusCalls.length === 0;
    if (reason !== "unmount") { h.update({ kidLocked: false }); h.clearFocus(); paint(); cancelled[reason] &&= focusCalls.length === 0; h.unmount(); }
  }
  const h = mount("milestones"); h.clearFocus(); h.update({ childProfile: { id: "child-b", name: "Other", age: 5 } }); paint();
  const noUnrequestedFocus = focusCalls.length === 0; h.unmount();
  // FEAT-01: the header menu's "What Arbor remembers" is a page. The panel
  // closes at every width and focus returns to the committed launcher.
  const memory = [];
  for (const entry of ["coach", "launcher"]) for (const isWide of [false, true]) {
    const m = mount(entry === "coach" ? "coach" : "milestones", isWide);
    if (entry === "launcher") m.launch();
    m.clearFocus(); flushSync(() => callbacks.menu("remembers"));
    const beforePaint = m.focused(); paint();
    memory.push({ entry, wide: isWide, target: m.tab(), launcher: !!m.launcher(), beforePaint, focused: m.focused(), preventScroll: m.focusedWithoutScroll() }); m.unmount();
  }
  // F-TALK-1 review r1: a reload on #/coach while Kid Mode is still open. The
  // route is held (navigation is frozen), nothing opens under the overlay, and
  // once the parent is back the address settles on the place, quietly.
  const k = mount("coach", false, true);
  const kidHeld: Record<string, unknown> = { held: k.tab(), panelWhileLocked: k.panel(), launcherWhileLocked: !!k.launcher() };
  gate = false; k.update({ kidLocked: false });
  Object.assign(kidHeld, { settled: k.tab(), launcher: !!k.launcher(), panel: k.panel() });
  k.unmount();
  // B-VOICE-08 round 4: a host route carries none of the conversation until it
  // is asked for: no idle mount, however long the page sits.
  const f = mount("overview");
  await new Promise(resolve => setTimeout(resolve, 1800));
  flushSync(() => {}); paint();
  const footprint: Record<string, unknown> = { beforeAnyTap: f.panel() };
  f.launch();
  footprint.afterTheLauncher = f.panel();
  f.unmount();
  // B-VOICE-08 round 3: an explicit close says "not shown" at once and drops
  // a door tap still queued, before anything repaints.
  const d = mount("milestones"); d.launch();
  const doorOnClose: Record<string, unknown> = { shownWhileOpen: door.read ? door.read() : null };
  const dropsBefore = door.drops;
  callbacks.close();
  doorOnClose.shownInsideTheClose = door.read ? door.read() : null;
  doorOnClose.droppedInsideTheClose = door.drops > dropsBefore;
  flushSync(() => {}); paint();
  doorOnClose.shownAfter = door.read ? door.read() : null;
  d.update({ kidLocked: true });
  doorOnClose.shownUnderKidMode = door.read ? door.read() : null;
  d.unmount();
  doorOnClose.readerAfterUnmount = door.read;
  process.stdout.write(JSON.stringify({ returned, cancelled, noUnrequestedFocus, memory, kidHeld, doorOnClose, footprint }));
}

function proof() {
  const output = execFileSync(process.execPath, ["--input-type=commonjs", "-e", `(${mountedCloseProof.toString()})()`], {
    cwd: process.cwd(), env: { ...process.env, NODE_ENV: "production", MODEL_PROVIDER: "mock", MEMORY_ADAPTER: "local" }, timeout: 10_000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(output);
}

describe("CompanionWorkspace explicit close focus after real React commits", () => {
  const result = proof();
  it.each(result.returned.map(row => [row.route, row.wide, row]))("restores the committed launcher from %s (wide=%s), without scrolling", (_route, _wide, row) => {
    expect(result.returned).toHaveLength(8);
    expect(row, JSON.stringify(row)).toMatchObject({ target: ["coach", "scholar"].includes(row.route) ? "overview" : "milestones", beforePaint: false, focused: true, preventScroll: true });
  });
  it("cancels pending returns for newer navigation, reopening, child changes, Kid Mode or unmount", () => {
    expect(result.cancelled).toEqual({ child: true, kid: true, gate: true, reopen: true, navigate: true, unmount: true });
    expect(result.noUnrequestedFocus).toBe(true);
  });
  it("FEAT-01: 'What Arbor remembers' closes the panel at every width, opens the memory page and returns focus to the launcher", () => {
    expect(result.memory).toHaveLength(4);
    for (const row of result.memory) expect(row, JSON.stringify(row)).toMatchObject({ target: "memory", launcher: true, beforePaint: false, focused: true, preventScroll: true });
  });
  it("B-VOICE-08 round 4: Now carries no conversation (no panel, so no coach module or primary-move stamp) until it is opened", () => {
    expect(result.footprint).toEqual({ beforeAnyTap: false, afterTheLauncher: true });
  });
  it("B-VOICE-08 round 3: closing reports the conversation hidden inside the close and drops a queued door tap", () => {
    expect(result.doorOnClose).toEqual({ shownWhileOpen: true, shownInsideTheClose: false, droppedInsideTheClose: true, shownAfter: false, shownUnderKidMode: false, readerAfterUnmount: null });
  });
  it("F-TALK-1 review r1: #/coach under Kid Mode is held, then settles on the place when the parent is back", () => {
    // Before the fix the route effect called the frozen setActiveTab, so the
    // tab stayed "coach" (no page under the overlay) after Kid Mode closed.
    expect(result.kidHeld).toEqual({ held: "coach", panelWhileLocked: false, launcherWhileLocked: false, settled: "overview", launcher: true, panel: false });
  });
});
