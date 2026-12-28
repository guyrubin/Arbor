import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Captured = { type: unknown; props: Record<string, any> };
const state = vi.hoisted(() => ({
  lang: "en" as "en" | "he", chatInput: "", activeTab: "overview",
  nodes: [] as Captured[], comps: [] as Captured[], effects: [] as Array<() => void | (() => void)>, openCaptureSheet: vi.fn(), openHardMomentNow: vi.fn(),
  topic: null as null | { id: string; title: string },
}));
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  // The embedded conversation (lazy CoachTab) is out of scope here: an inert
  // stand-in keeps the open panel's own chrome renderable on the server.
  return { ...react, lazy: () => () => null, useEffect: (effect: () => void | (() => void)) => { state.effects.push(effect); } };
});
vi.mock("../../lib/kpiEvents", () => ({ trackCompanionPanelOpen: vi.fn() }));
// B-VOICE-08: the door's tap is observed at the one conversation seam.
vi.mock("../../lib/companionConversation", async (original) => ({
  ...(await original<typeof import("../../lib/companionConversation")>()),
  startConversationVoice: vi.fn(() => true),
  requestCompanionConversation: vi.fn(),
}));
// H03: the Line's search is the one result model; its rows are out of scope here.
vi.mock("../search/useSearchResults", () => ({ useSearchResults: () => ({ ordered: [], kindLabel: () => "" }) }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({
  ...state, childProfile: { id: "child-a", name: "Noa", age: 4 }, activeFamilyTopic: state.topic,
  setActiveTab: vi.fn(), setChatInput: vi.fn(),
}) }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ uiLang: state.lang, t: (key: string) => translate(state.lang, key) }) };
});
vi.mock("react/jsx-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-runtime")>();
  const capture = (type: unknown, props: unknown) => {
    if (typeof type === "string" && props) state.nodes.push({ type, props: props as Record<string, any> });
    else if (typeof type === "function" && props) state.comps.push({ type, props: props as Record<string, any> });
  };
  return {
    ...runtime,
    jsx: (...args: Parameters<typeof runtime.jsx>) => { capture(args[0], args[1]); return runtime.jsx(...args); },
    jsxs: (...args: Parameters<typeof runtime.jsxs>) => { capture(args[0], args[1]); return runtime.jsxs(...args); },
  };
});
vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<typeof import("react/jsx-dev-runtime")>();
  return { ...runtime, jsxDEV: (...args: Parameters<typeof runtime.jsxDEV>) => {
    if (typeof args[0] === "string" && args[1]) state.nodes.push({ type: args[0], props: args[1] as Record<string, any> });
    else if (typeof args[0] === "function" && args[1]) state.comps.push({ type: args[0], props: args[1] as Record<string, any> });
    return runtime.jsxDEV(...args);
  } };
});
import CompanionWorkspace from "./CompanionWorkspace";
import { trackCompanionPanelOpen } from "../../lib/kpiEvents";
import { translate } from "../../lib/i18n";
import { FAMILY_TOPIC_SHEET_EVENT } from "./familyTopicEvents";
import { requestCompanionConversation, startConversationVoice } from "../../lib/companionConversation";

const render = (kidLocked = false) => renderToStaticMarkup(<CompanionWorkspace kidLocked={kidLocked}><main>Page content</main></CompanionWorkspace>);
const button = (label: string) => state.nodes.find(n => n.type === "button" && React.Children.toArray(n.props.children).includes(label))!.props;

beforeEach(() => { vi.clearAllMocks(); state.nodes = []; state.comps = []; state.effects = []; state.lang = "en"; state.chatInput = ""; state.activeTab = "overview"; state.topic = null; });

afterEach(() => { vi.unstubAllGlobals(); });

// H03 re-pin (Arbor 2.0, D1): the capture dock (Ask · Talk · a hard moment · Keep) became the
// Arbor Line — one field that asks, searches and keeps, the Knows chip and the microphone. The
// three capture modes moved to the Line's quick rows (ArborLine.a11y.test pins them); the rules
// below are the dock's, carried to the Line.
const node = (testId: string) => state.nodes.find(n => n.props["data-testid"] === testId)?.props;

describe("H03 · the single global entry is the Arbor Line", () => {
  it.each(["en", "he"] as const)("names the field, the Knows chip and the microphone in the reader's language (%s)", lang => {
    state.lang = lang;
    const html = render();
    const input = node("line-input")!;
    expect(input["aria-label"]).toBe(translate(lang, "companion.line.aria"));
    expect(input.placeholder).toBe(translate(lang, "companion.line.placeholder.now"));
    expect(node("line-knows")!["aria-label"]).toBe(translate(lang, "companion.line.knows-aria", { scope: "Noa" }));
    expect(node("line-voice")!["aria-label"]).toBe(translate(lang, "companion.line.talk-aria"));
    if (lang === "he") for (const v of [input["aria-label"], input.placeholder, node("line-voice")!["aria-label"]]) expect(v).not.toMatch(/[A-Za-z]/);
    // The dock's pieces are gone: no capture <details>, no Ask button, no Keep summary.
    expect(html).not.toContain("companion-capture-menu");
    expect(html).not.toContain("companion-launch-main");
    expect(state.nodes.some(n => n.type === "summary" || n.type === "details")).toBe(false);
    expect(html).not.toContain('data-testid="dock-talk"');
  });

  it("the field IS the draft (one draft); Kid Mode hides every Line control", () => {
    state.chatInput = "A question in progress";
    render();
    expect(node("line-input")!.value).toBe("A question in progress");
    state.nodes = [];
    const html = render(true);
    expect(html).not.toContain('data-testid="arbor-line"');
    expect(html).not.toContain('data-testid="line-input"');
    expect(html).not.toContain('data-testid="line-voice"');
  });

  it("keeps the rail outside main, so page controls cannot scroll behind it; hidden on Safety", () => {
    render();
    const workspace = state.nodes.find(n => String(n.props.className).startsWith("companion-workspace"))!;
    const children = React.Children.toArray(workspace.props.children) as React.ReactElement<any>[];
    expect(children.some(child => child.type === "main")).toBe(true);
    const rail = children.find(child => child.props["data-testid"] === "companion-launcher-rail");
    expect(rail).toBeDefined();
    expect(String(rail!.props.className)).toContain("companion-line-rail");
    expect(render(true)).not.toContain('data-testid="companion-launcher-rail"');
    // v10 COPY-RULES 8: Safety has no Line (Guy's call pending; safe default).
    state.activeTab = "safety";
    expect(render()).not.toContain('data-testid="arbor-line"');
  });

  it("Enter with words opens the conversation and asks it to send them once; an empty Enter only opens", () => {
    state.chatInput = "Why won't she nap?";
    render();
    const preventDefault = vi.fn();
    node("line-input")!.onKeyDown({ key: "Enter", preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(trackCompanionPanelOpen).toHaveBeenCalledExactlyOnceWith("line");
    expect(requestCompanionConversation).toHaveBeenCalledExactlyOnceWith({ source: "line", send: true });
    vi.clearAllMocks(); state.nodes = []; state.chatInput = "";
    render();
    node("line-input")!.onKeyDown({ key: "Enter", preventDefault });
    expect(trackCompanionPanelOpen).toHaveBeenCalledExactlyOnceWith("line");
    expect(requestCompanionConversation).not.toHaveBeenCalled();
    expect(state.openCaptureSheet).not.toHaveBeenCalled();
  });

  it.each(["en", "he"] as const)("keeps the hard-moment callback on secondary pages (%s)", lang => {
    state.lang = lang;
    state.activeTab = "milestones";
    const html = render();
    // S2 (SHELL-08): the resting Line draws no heart; the door waits beside Arbor's suggestion and
    // in the quick rows (ArborLine.states.test pins it). The workspace still hands the gate and the
    // one sheet to the Line on every page.
    expect(html).not.toContain('data-testid="launcher-hard-moment"');
    // Behaviour (critic S2-C1-05): the workspace hands the Line an open gate and a door that
    // opens the hard-moment sheet once; the Line's own row and suggestion call it
    // (ArborLine.crisis.test exercises those taps).
    const line = state.comps.find(c => typeof c.props.onHardMoment === "function" && "hardMomentDoor" in c.props);
    expect(line).toBeDefined();
    expect(line!.props.hardMomentDoor).toBe(true);
    line!.props.onHardMoment();
    expect(state.openHardMomentNow).toHaveBeenCalledOnce();
    expect(state.openCaptureSheet).not.toHaveBeenCalled();
  });

  it("remeasures the actual Line and nav boxes after wrapping, safe-area and viewport changes", () => {
    render();
    const workspace = state.nodes.find(n => String(n.props.className).startsWith("companion-workspace"))!.props;
    // Critic r1: the measured box is the whole Line wrap (the crisis helplines card sits above
    // the bar in it), not the bar alone, so the page reserves room for the card on a phone.
    const wrap = node("arbor-line-wrap")!;
    expect(node("arbor-line")!.ref).toBeUndefined();
    let launcherHeight = 54, navigationHeight = 65;
    const setProperty = vi.fn();
    const navElement = { getBoundingClientRect: () => ({ height: navigationHeight }) };
    const launchElement = { getBoundingClientRect: () => ({ height: launcherHeight }) };
    const querySelector = vi.fn(() => navElement);
    workspace.ref.current = { style: { setProperty }, closest: vi.fn(() => ({ querySelector })) };
    wrap.ref(launchElement); // ArborLine's wrap ref hands the element to the workspace's rootRef
    const addEventListener = vi.fn(), removeEventListener = vi.fn(), observe = vi.fn(), disconnect = vi.fn();
    let resized: () => void = () => {};
    vi.stubGlobal("window", { addEventListener, removeEventListener });
    vi.stubGlobal("document", { addEventListener, removeEventListener });
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: () => void) { resized = callback; }
      observe = observe;
      disconnect = disconnect;
    });
    const effect = state.effects.find(effect => String(effect).includes("--companion-launcher-height"));
    expect(effect).toBeDefined();
    const cleanup = effect!();
    expect(querySelector).toHaveBeenCalledWith(":scope > nav");
    expect(observe.mock.calls.map(([element]) => element)).toEqual([launchElement, navElement]);
    expect(setProperty).toHaveBeenCalledWith("--companion-launcher-height", "54px");
    expect(setProperty).toHaveBeenCalledWith("--companion-navigation-height", "65px");
    launcherHeight = 92;
    navigationHeight = 99; // Actual box includes a 34px safe-area inset.
    resized();
    expect(setProperty).toHaveBeenCalledWith("--companion-launcher-height", "92px");
    expect(setProperty).toHaveBeenCalledWith("--companion-navigation-height", "99px");
    launcherHeight = 64;
    navigationHeight = 0; // Nav is display:none at the desktop breakpoint.
    addEventListener.mock.calls.find(([event]) => event === "resize")![1]();
    expect(setProperty).toHaveBeenCalledWith("--companion-launcher-height", "64px");
    expect(setProperty).toHaveBeenCalledWith("--companion-navigation-height", "0px");
    if (typeof cleanup === "function") cleanup();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(removeEventListener.mock.calls.map(([event]) => event)).toEqual(["resize"]);
  });
});

// H03 (critic r1): search lives in the Line, and the Line is hidden while the conversation is
// shown. At >= 1280 px the panel docks beside the page and stays open across navigation, so the
// panel itself must carry a search entry, and Ctrl/Cmd-K must step it aside to the Line.
describe("H03 · search stays reachable while the conversation is shown (docked at lg)", () => {
  const searchEntries = (html: string) => (html.match(/data-testid="(?:line-input|conversation-search)"/g) || []).length;
  const wideWindow = () => vi.stubGlobal("window", { matchMedia: () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }) });

  it.each(["en", "he"] as const)("at lg the docked panel is a complementary region with a search door, and no Line (%s)", lang => {
    state.lang = lang;
    wideWindow();
    state.activeTab = "coach"; // a conversation route opens the panel; wide → docked, not modal
    const html = render();
    expect(html).toContain('role="complementary"');
    expect(html).not.toContain('data-testid="line-input"');
    expect(searchEntries(html)).toBeGreaterThanOrEqual(1);
    const door = node("conversation-search")!;
    expect(door["aria-label"]).toBe(translate(lang, "top.searchHint"));
    expect(door.onClick).toBeTypeOf("function");
  });

  it("NEGATIVE CONTROL: the same count finds no entry on a real render without either door (Kid Mode)", () => {
    wideWindow();
    state.activeTab = "coach";
    expect(searchEntries(render(true))).toBe(0);
  });

  it("Ctrl/Cmd-K and the old search doors step the panel aside and focus the Line once it mounts; never on Safety", () => {
    const source = readFileSync(new URL("./CompanionWorkspace.tsx", import.meta.url), "utf8");
    const listener = source.slice(source.indexOf("const toLine = () =>"), source.indexOf("window.removeEventListener(LINE_FOCUS_EVENT, toLine)"));
    expect(listener).toContain('activeTabRef.current === "safety") return;');
    expect(listener).toContain("lineFocusPending.current = true;");
    expect(listener).toContain("setOpen(false);");
    expect(listener).toContain("window.addEventListener(LINE_FOCUS_EVENT, toLine)");
    const refocus = source.slice(source.indexOf("if (visible || !lineFocusPending.current) return;"));
    expect(refocus.slice(0, 300)).toContain("requestLineFocus();");
    // Shell sends the hotkey and SEARCH_OPEN_EVENT / SEARCH_FIELD_FOCUS_EVENT to the same event.
    const shell = readFileSync(new URL("../layout/Shell.tsx", import.meta.url), "utf8");
    expect((shell.match(/requestLineFocus\(\);/g) || []).length).toBeGreaterThanOrEqual(2);
  });
});

describe("B-VOICE-08 → H03 — the Line's microphone is one tap into a spoken conversation", () => {
  const door = () => state.nodes.find(n => n.type === "button" && n.props["data-testid"] === "line-voice")?.props;

  it.each(["en", "he"] as const)("the microphone is the Line's last control, named for what it does (%s)", lang => {
    state.lang = lang;
    const html = render();
    expect(door()).toBeDefined();
    expect(door()!["aria-label"]).toBe(translate(lang, "companion.line.talk-aria"));
    expect(React.Children.toArray(door()!.children).some((c: any) => c?.props?.name === "mic")).toBe(true);
    expect(door()!.className).toBe("arbor-line-voice");
    expect(html.indexOf('data-testid="line-voice"')).toBeGreaterThan(html.indexOf('data-testid="line-input"'));
  });

  it("the tap opens the conversation and starts Talk inside the same call (no await, no timer)", () => {
    render();
    door()!.onClick();
    expect(startConversationVoice).toHaveBeenCalledExactlyOnceWith({ source: "line-voice" });
    expect(state.openCaptureSheet).not.toHaveBeenCalled();
  });

  it("every parent place carries the microphone, with the Line's one source", () => {
    for (const tab of ["overview", "development", "together", "journal", "milestones", "consult", "family-plan", "masterclasses"]) {
      state.nodes = [];
      state.activeTab = tab;
      render();
      expect(door(), tab).toBeDefined();
      door()!.onClick();
      expect(startConversationVoice).toHaveBeenLastCalledWith({ source: "line-voice" });
    }
    // NEGATIVE CONTROL: Kid Mode has no Line, so no microphone either.
    state.nodes = [];
    state.activeTab = "overview";
    expect(render(true)).not.toContain('data-testid="line-voice"');
  });

  it("no !important in the workspace or Line styles", () => {
    expect(readFileSync(new URL("./companionWorkspace.css", import.meta.url), "utf8")).not.toContain("!important");
    // polish 2 Dec: ONE exception — index.css paints every .arbor-app input with !important, and the
    // Line's field is the bar itself (AB-Now-D), so its fill must answer in kind
    // (painted home, 28 Dec 2026: open, the same rule takes the sheet's field paint from a token).
    const line = readFileSync(new URL("../line/arborLine.css", import.meta.url), "utf8");
    const important = line.split("\n").filter((row) => row.includes("!important"));
    expect(important).toEqual([".arbor-line .arbor-line-input, .arbor-parent .arbor-line .arbor-line-input { background: var(--line-field, transparent) !important; box-shadow: var(--line-ring, none) !important; border: 0 !important; padding-inline: var(--line-pad, 0); }"]);
  });

  it("round 4: nothing of the conversation mounts ahead of a tap (no idle mount, no host-route footprint)", () => {
    const html = render();
    expect(html).not.toContain("companion-conversation");
    expect(html).not.toMatch(/data-module="coach-/);
    expect(html).not.toContain('data-primary-move="ask"');
    expect(state.effects.some(effect => /requestIdleCallback|setMounted\(true\)/.test(String(effect)))).toBe(false);
    const source = readFileSync(new URL("./CompanionWorkspace.tsx", import.meta.url), "utf8");
    expect(source).not.toContain("requestIdleCallback");
    // It mounts only through show() (a door, the Line, a conversation route).
    expect((source.match(/setMounted\(true\)/g) || []).length).toBe(1);
    expect(source).toMatch(/const show = [^\n]*\n(?:[^\n]*\n){0,4}\s*setMounted\(true\); setOpen\(true\);/);
  });
});

describe("FEAT-05 — the question chip in the conversation header", () => {
  const MORNINGS = { id: "topic-a", title: "How could mornings feel easier?" };
  const chip = () => state.nodes.find(n => n.type === "button" && n.props["data-testid"] === "conversation-topic-chip");
  const chipMarkup = (html: string) => html.match(/<button[^>]*data-testid="conversation-topic-chip"[\s\S]*?<\/button>/)?.[0] ?? "";

  // F-TALK-1 re-pin: beside a wide page (>= 1280 px) the header carries the
  // chip alone; below it, one muted tappable line "<child> · <question>".
  it.each(["en", "he"] as const)("beside a wide page the active question is the chip alone (%s)", lang => {
    state.lang = lang; state.activeTab = "coach"; state.topic = MORNINGS;
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    const html = render();
    expect(html).not.toContain('class="companion-conversation-name"');
    expect(html).not.toContain("companion-topic-line");
    expect(chip()!.props.className).toBe("companion-topic-chip");
    expect(chipMarkup(html).replace(/<[^>]+>/g, "")).toBe(`bookmark${MORNINGS.title}`);
    expect(chip()!.props["aria-label"]).toBe(translate(lang, "companion.topic-chip.open", { value0: MORNINGS.title }));
  });

  it.each(["en", "he"] as const)("below 1280 px the question is one muted line '<child> · <question>', and tapping it asks for the question sheet (%s)", lang => {
    state.lang = lang; state.activeTab = "coach"; state.topic = MORNINGS;
    const html = render();
    expect(html).not.toContain('class="companion-conversation-name"');
    expect(html).not.toContain("companion-topic-chip");
    const props = chip()!.props;
    expect(props.className).toBe("companion-topic-line");
    expect(props.type).toBe("button");
    expect(props["aria-haspopup"]).toBe("dialog");
    expect(props["aria-label"]).toBe(translate(lang, "companion.topic-chip.open", { value0: MORNINGS.title }));
    expect(props["aria-label"]).toContain(MORNINGS.title);
    expect(props["aria-label"]).not.toMatch(/^companion\./);
    // Text only: the child, a middle dot, the question; no glyph, count or state.
    expect(chipMarkup(html).replace(/<[^>]+>/g, "")).toBe(`Noa · ${MORNINGS.title}`);
    const sheet = new EventTarget();
    const heard = vi.fn();
    sheet.addEventListener(FAMILY_TOPIC_SHEET_EVENT, heard);
    vi.stubGlobal("window", sheet);
    props.onClick();
    expect(heard).toHaveBeenCalledOnce();
    // A plain open: no new-question request rides along.
    expect((heard.mock.calls[0][0] as CustomEvent).detail).toBeNull();
    expect(state.openCaptureSheet).not.toHaveBeenCalled();
  });

  it("renders no chip and no empty pill without an active question: the header names the child", () => {
    state.activeTab = "coach";
    const html = render();
    expect(html).toContain('class="companion-conversation-name"');
    expect(html).toContain("Noa");
    expect(html).not.toContain("companion-topic-chip");
    expect(html).not.toContain("companion-topic-line");
    expect(chip()).toBeUndefined();
  });

  it("never renders the chip in Kid Mode", () => {
    state.activeTab = "coach"; state.topic = MORNINGS;
    expect(render(true)).not.toContain('data-testid="conversation-topic-chip"');
  });

  it("keeps a 44 px hit area around a compact pill, with logical properties only", () => {
    const css = readFileSync(new URL("./companionWorkspace.css", import.meta.url), "utf8");
    const chipRule = /\.companion-topic-chip \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(chipRule).toMatch(/min-block-size: 44px/);
    expect(chipRule).not.toMatch(/(?:^|;)\s*(?:height|max-height):/);
    // F-TALK-1: the phone line keeps the same 44 px floor and ends in an ellipsis.
    expect(/\.companion-topic-line \{([^}]*)\}/.exec(css)?.[1] ?? "").toMatch(/min-block-size: 44px/);
    expect(css).toMatch(/\.companion-topic-line-text \{[^}]*text-overflow: ellipsis/);
    expect(css).toMatch(/\.companion-conversation-context \.companion-topic-chip-text \{[^}]*text-overflow: ellipsis/);
    const feat = css.slice(css.indexOf(".companion-conversation-context {"), css.indexOf(".companion-chrome-button {"));
    expect(feat.length).toBeGreaterThan(0);
    expect(feat).not.toMatch(/\b(?:left|right|margin-left|margin-right|padding-left|padding-right)\s*:/);
    expect(feat).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  it("Shell holds the event's one listener, behind the Kid Mode gate; every door only dispatches", () => {
    const shellSource = readFileSync(new URL("../layout/Shell.tsx", import.meta.url), "utf8");
    expect(shellSource).toContain("window.addEventListener(FAMILY_TOPIC_SHEET_EVENT, open);");
    expect(shellSource).toContain("window.removeEventListener(FAMILY_TOPIC_SHEET_EVENT, open);");
    const listener = shellSource.slice(shellSource.indexOf("const open = (event: Event) => {"), shellSource.indexOf("window.addEventListener(FAMILY_TOPIC_SHEET_EVENT, open);"));
    expect(listener).toMatch(/^const open = \(event: Event\) => \{\s*if \(isKidModeActive\(\)\) return;/);
    const src = fileURLToPath(new URL("../../", import.meta.url));
    const listeners: string[] = [];
    (function walk(dir: string) {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
          const code = readFileSync(file, "utf8");
          if (/addEventListener\(\s*(?:FAMILY_TOPIC_SHEET_EVENT|["']arbor:open-family-topic-sheet["'])/.test(code)) listeners.push(path.relative(src, file).split(path.sep).join("/"));
        }
      }
    })(src);
    expect(listeners).toEqual(["components/layout/Shell.tsx"]);
  });
});

const css = readFileSync(new URL("./companionWorkspace.css", import.meta.url), "utf8");
const shell = readFileSync(new URL("../layout/Shell.tsx", import.meta.url), "utf8");
const rule = (source: string, selector: string) => source.slice(source.indexOf(selector + " {")).split("}")[0];
const separateScrollport = (source: string) =>
  /grid-template-rows: minmax\(0,1fr\) auto/.test(rule(source, ".companion-workspace")) &&
  /overflow-y: auto/.test(rule(source, ".companion-workspace > main")) &&
  /grid-row: 1/.test(rule(source, ".companion-workspace > main")) &&
  /grid-row: 2/.test(rule(source, ".companion-launcher-rail")) &&
  // H03 re-pin: the Line's rail is the in-flow row (it was the launcher's box).
  /position: relative/.test(rule(source, ".companion-line-rail")) &&
  !/position: (fixed|absolute)/.test(rule(source, ".companion-line-rail"));

describe("launcher non-overlap layout contract (rendered acceptance remains required)", () => {
  it("uses independent content and intrinsic launcher rows without sidebar-offset guesses", () => {
    expect(separateScrollport(css)).toBe(true);
    expect(rule(css, ".companion-launcher-rail")).not.toMatch(/(?:block-size|height):/);
    expect(css).not.toContain("--companion-launcher-offset");
    expect(css).not.toMatch(/inset-inline-start:\s*(264|296)px/);
    expect(css).toContain("var(--companion-navigation-height, calc(65px + env(safe-area-inset-bottom)))");
    expect(css).toMatch(/@media \(min-width: 1024px\) \{ \.companion-workspace \{ padding-block-end: 0;/);
    expect(css).toContain("scroll-padding-block-end: calc(var(--companion-launcher-height) + 24px)");
    // H03: the Line's rows keep the 44 px floor (the old capture rows' 48 px moved to the Line's 44 px rows).
    expect(readFileSync(new URL("../line/arborLine.css", import.meta.url), "utf8")).toMatch(/\.arbor-line-row \{[^}]*min-block-size: 44px/);
  });

  it("rejects the shipped fixed overlay plus bottom-padding workaround and missing scroll boundary", () => {
    const original = `.companion-workspace { display: grid; grid-template-columns: minmax(0,1fr); }
.companion-workspace > main { padding-block-end: calc(var(--companion-launcher-height) + var(--companion-launcher-offset) + 24px); }
.companion-launcher { position: fixed; inset-block-end: var(--companion-launcher-offset); }`;
    expect(separateScrollport(original)).toBe(false);
    expect(separateScrollport(css.replace("position: relative; z-index: 30", "position: fixed; z-index: 30"))).toBe(false);
    expect(separateScrollport(css.replace("grid-row: 2", "grid-row: 1"))).toBe(false);
    expect(separateScrollport(css.replace("overflow-y: auto", "overflow-y: visible"))).toBe(false);
    expect(separateScrollport(css.replace("grid-template-rows: minmax(0,1fr) auto", "grid-template-rows: auto"))).toBe(false);
  });

  it("keeps the sidebar within the dynamic-height parent track with its own scrolling", () => {
    const sidebar = readFileSync(new URL("../layout/Sidebar.tsx", import.meta.url), "utf8");
    const sidebarIsBounded = (source: string) => {
      const classes = /<aside[\s\S]*?className="([^"]+)"/.exec(source)?.[1] ?? "";
      return /\bh-full\b/.test(classes) && /\bmin-h-0\b/.test(classes) &&
        /\boverflow-y-auto\b/.test(classes) && !/\bh-screen\b/.test(classes);
    };
    expect(sidebarIsBounded(sidebar)).toBe(true);
    // The shipped 100vh sidebar can exceed the shell's 100dvh grid row.
    expect(sidebarIsBounded(sidebar.replace("h-full min-h-0", "h-screen"))).toBe(false);
    expect(sidebarIsBounded(sidebar.replace("h-full min-h-0", "h-full min-h-0 lg:h-screen"))).toBe(false);
    expect(sidebarIsBounded(sidebar.replace("min-h-0", ""))).toBe(false);
    expect(sidebarIsBounded(sidebar.replace("overflow-y-auto", "overflow-y-visible"))).toBe(false);
  });

  it("bounds the Shell at phone and desktop widths and keeps dock/modal geometry intact", () => {
    const shellIsBounded = (source: string) =>
      /className="arbor-app h-dvh [^"]*overflow-hidden/.test(source) &&
      /className="page-shell [^"]*grid-rows-\[minmax\(0,1fr\)\] h-full min-h-0/.test(source) &&
      /className="flex flex-col min-h-0 min-w-0 h-full overflow-hidden"/.test(source);
    expect(shellIsBounded(shell)).toBe(true);
    expect(shellIsBounded(shell.replace("arbor-app h-dvh", "arbor-app min-h-screen"))).toBe(false);
    expect(shellIsBounded(shell.replace("min-w-0 h-full", "min-w-0 lg:h-screen"))).toBe(false);
    expect(css).toContain(".companion-workspace.is-open:not(.is-expanded) { grid-template-columns: minmax(0,1fr) minmax(440px,46%);");
    expect(css).toContain(".companion-conversation { grid-row: 1; grid-column: 2; position: relative;");
    expect(css).toContain(".companion-workspace.is-expanded .companion-conversation { position: fixed;");
    expect(rule(css, ".companion-workspace")).not.toMatch(/(?:z-index|transform|isolation|contain):/);
  });
});
