/**
 * Shell-chrome layout guards (visual-audit follow-ups).
 *
 * UC-8a — wide-desktop topbar title starvation.
 *   The topbar was a `flex-1 min-w-0` title zone against a `flex-shrink-0`
 *   control band. With the AI rail open on a 1920 desktop the band claimed
 *   ~740px of an 880px header and the page title collapsed to "T…" / "One …"
 *   (EN and HE). The band must therefore be shrinkable, the title must own a
 *   real minimum, and the shrinking must be paid for by ONE designated control
 *   (search) rather than by squeezing controls out of reach.
 *
 * UC-8b — sticky sub-tab row leaving a live sliver above it.
 *   <main> is the scroll container and carries a top padding, so the
 *   `sticky top-0` tablist parked one padding-height below the scrollport top;
 *   content scrolled through the gap and was clipped by the opaque band. The
 *   row cancels the inset with --arbor-main-pt, whose value must keep matching
 *   <main>'s Tailwind padding — that is what this test pins.
 */
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("RhythmCue — a LOG nudge opens the composer on arrival (lane T; the bell's contract, kept)", () => {
  it("the cue's action calls requestCapture(visible.capture) BEFORE setActiveTab", () => {
    const cue = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "coach", "RhythmCue.tsx"), "utf8");
    // B-PLAY-14: the BEDTIME cue's one-shot mode request rides the same seam, between the two.
    expect(cue).toMatch(/if \(visible\.capture\) requestCapture\(visible\.capture\);\s*\n(?:\s*\/\/[^\n]*\n)*\s*if \(visible\.tonightMode\) requestTonightMode\(visible\.tonightMode\);\s*\n\s*setActiveTab\(visible\.action\);/);
  });
});

/* ── B-SHELL-02 — the desktop bell is retired ─────────────────────────────── */
describe("B-SHELL-02 — no bell, no notification centre", () => {
  const SRC_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const e of readdirSync(dir)) {
      const full = path.join(dir, e);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (/\.(ts|tsx)$/.test(e)) out.push(full);
    }
    return out;
  };
  it("0 TopbarBell / useNotifications imports anywhere in src", () => {
    const offenders = walk(SRC_ROOT).filter((f) =>
      /import[^;]*from\s+["'][^"']*(TopbarBell|useNotifications)["']/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
    expect(existsSync(path.join(SRC_ROOT, "components", "layout", "TopbarBell.tsx"))).toBe(false);
    expect(existsSync(path.join(SRC_ROOT, "hooks", "useNotifications.ts"))).toBe(false);
  });
  // H07 / H13 / H03 re-pin: the band is the scope chip · offline · Kids Studio. Safety moved to
  // the rail's foot, search into the Arbor Line.
  // polish 2 Dec (AB-Now-D): the band holds the home's pills and Kids Studio; the scope chip opens
  // the page, above its title (Shell's scope line).
  it("the topbar band mounts the pills and Kids Studio and no Notifications control", () => {
    const band = stripComments(topbar);
    for (const c of ["{pills}", "<KidsStudioButton"]) expect(band).toContain(c);
    expect(stripComments(shell)).toMatch(/shell-scope-line[\s\S]{0,120}<AccountMenu placement="topbar" \/>/);
    expect(band).not.toContain("<TopbarSearch");
    expect(band).not.toContain("<SafetyRing");
    expect(band).not.toContain("KidModeButton");
    expect(band).not.toMatch(/TopbarBell|aria\.notifications|Notifications/);
  });
});

const here = path.dirname(fileURLToPath(import.meta.url));
const topbar = readFileSync(path.join(here, "Topbar.tsx"), "utf8");
const shell = readFileSync(path.join(here, "Shell.tsx"), "utf8");
const mobileNav = readFileSync(path.join(here, "MobileNav.tsx"), "utf8");
const safetyRing = readFileSync(path.join(here, "SafetyRing.tsx"), "utf8");
const childContextHeader = readFileSync(path.join(here, "ChildContextHeader.tsx"), "utf8");
const indexCss = readFileSync(path.join(here, "..", "..", "index.css"), "utf8");
const dsCss = readFileSync(path.join(here, "..", "..", "design", "ds.css"), "utf8");
// Drop comments so prose about a banned pattern cannot trip (or satisfy) a scan.
const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/* ── IA-01 / IA-18 / IA-25 (wave T) — Safety life-ring is canon chrome ───── */

describe("IA-01 / H07 — Safety is one tap from every screen, at both widths", () => {
  // H07 re-pin (Arbor 2.0, A-System §2): at lg Safety is pinned to the foot of the rail, on
  // every screen; below lg its ring stays in the phone header row (one tap reaches a human —
  // the design's avatar-menu placement would be two taps, so the ring stays: H07 risk 1).
  const sidebar = readFileSync(path.join(here, "Sidebar.tsx"), "utf8");
  // Critic r1: one predicate, run against the real rail AND against mutated copies (the
  // negative controls must fail it), so a broken guard cannot pass on its own.
  const safetyAtRailFoot = (source: string): boolean => {
    const rail = stripComments(source);
    const at = rail.indexOf('data-testid="sidebar-safety"');
    if (at < 0) return false;
    const open = rail.lastIndexOf("<button", at);
    const close = rail.indexOf("</button>", at);
    if (open < 0 || close < 0) return false;
    const button = rail.slice(open, close);
    // Safety's own route, the last button of the rail, inside the mt-auto foot row.
    return button.includes('go("safety")')
      && rail.indexOf("<button", close) < 0
      // polish 2 Dec: the foot is the Safety tile's own margin-block-start: auto (.rail-safety).
      && rail.slice(open, close).includes("rail-safety");
  };

  it("the rail's foot holds Safety; the phone strip mounts <SafetyRing; the band and the tabs do not repeat it", () => {
    expect(safetyAtRailFoot(sidebar)).toBe(true);
    expect(stripComments(shell)).toContain("<SafetyRing");
    expect(stripComments(topbar)).not.toContain("<SafetyRing");
    expect(stripComments(mobileNav)).not.toContain("<SafetyRing");
  });

  it("Shell: the ring is the strip's first action, before Kids Studio", () => {
    const strip = stripComments(shell.slice(shell.indexOf("actions={"), shell.indexOf("actions={") + 1800));
    expect(strip).toContain("<SafetyRing");
    expect(strip.indexOf("<SafetyRing")).toBeLessThan(strip.indexOf("<KidsStudioButton"));
  });

  it("NEGATIVE CONTROL: the same predicate fails a rail without Safety, with Safety routed elsewhere, or with a button below it", () => {
    expect(safetyAtRailFoot(sidebar.replace('data-testid="sidebar-safety"', 'data-testid="sidebar-other"'))).toBe(false);
    expect(safetyAtRailFoot(sidebar.replace('onClick={() => go("safety")}', 'onClick={() => go("overview")}'))).toBe(false);
    const tail = sidebar.lastIndexOf("</button>") + "</button>".length;
    expect(safetyAtRailFoot(sidebar.slice(0, tail) + '\n<button type="button">After</button>' + sidebar.slice(tail))).toBe(false);
    // polish 2 Dec: the foot is the rail-safety tile's own margin; without the class it is not at the foot.
    expect(safetyAtRailFoot(sidebar.replace("rail-place rail-safety", "rail-place"))).toBe(false);
  });

  it("the phone strip that holds the ring is outside <main>, so it never scrolls away", () => {
    const strip = shell.indexOf("<ChildContextHeader");
    expect(strip).toBeGreaterThan(-1);
    expect(strip).toBeLessThan(shell.indexOf('<main id="main"'));
  });

  it("SafetyRing: aria-label = nav.tab.safety, navigates to the safety route, ≥44px, hidden while kid-locked", () => {
    const src = stripComments(safetyRing);
    expect(src).toContain('t("nav.tab.safety")');
    expect(src).toContain('setActiveTab("safety")');
    expect(src).toMatch(/min-w-\[44px\] min-h-\[44px\]/);
    expect(src).toContain("useSyncExternalStore(subscribeKidMode, isKidModeActive)");
    expect(src).toMatch(/if \(kidLocked\) return null;/);
    // tokens only
    expect(src.match(/#[0-9a-fA-F]{3,6}\b/g) ?? []).toEqual([]);
  });
});

describe("IA-18 — the duplicate Ask Arbor strip door is gone", () => {
  it("AskArborButton.tsx no longer exists and has zero importers in src/", () => {
    expect(existsSync(path.join(here, "AskArborButton.tsx"))).toBe(false);
    const importers: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        if (statSync(p).isDirectory()) { if (name !== "node_modules") walk(p); continue; }
        if (!/\.(ts|tsx)$/.test(name) || /\.test\./.test(name)) continue;
        if (/AskArborButton/.test(readFileSync(p, "utf8"))) importers.push(path.relative(here, p));
      }
    };
    walk(path.join(here, "..", ".."));
    expect(importers).toEqual([]);
  });
});

describe("IA-25 — no fake presence in the shell chrome", () => {
  it("no animate-pulse anywhere in Shell / Topbar / MobileNav", () => {
    for (const [name, src] of [["Shell", shell], ["Topbar", topbar], ["MobileNav", mobileNav]] as const) {
      expect(stripComments(src), `${name} carries a pulsing dot`).not.toContain("animate-pulse");
    }
  });

  it("negative control: the scan sees the pre-fix pattern", () => {
    const preFix = '<span className="w-2 h-2 rounded-full animate-pulse flex-shrink-0" />';
    expect(stripComments(preFix)).toContain("animate-pulse");
  });
});

describe("UC-8a → H07 — the topbar band: no title to starve; the scope chip at the start, the controls at the end", () => {
  const bandMatch = topbar.match(/<div className="flex min-w-0 ([a-z-]+) items-center gap-2\.5">/);

  it("the control band is found by the guard (guard stays honest)", () => {
    expect(bandMatch, "topbar control band not found — update this guard").toBeTruthy();
  });

  it("the control band can shrink, and sits at the inline end (the pills hold the start)", () => {
    expect(bandMatch![1]).toBe("shrink");
    expect(topbar).toMatch(/className="shell-band [^"]*justify-between/);
    expect(stripComments(topbar).indexOf("{pills}")).toBeLessThan(stripComments(topbar).indexOf("<OfflineChip"));
  });

  it("B-SHELL-35: the title zone is gone (the page's H1 says where you are)", () => {
    expect(stripComments(topbar)).not.toMatch(/Left zone|topbar-home-title|minInlineSize: "min\(11rem/);
  });

  it("Kids Studio keeps its size; the offline chip is the one that gives up width", () => {
    const kids = topbar.indexOf("<KidsStudioButton");
    expect(/flex-shrink-0|flex-none/.test(topbar.slice(Math.max(0, kids - 120), kids))).toBe(true);
    const offline = topbar.indexOf("<OfflineChip");
    expect(topbar.slice(Math.max(0, offline - 140), offline)).toMatch(/flex: "0 1 auto"/);
    expect(topbar).not.toMatch(/2xl:inline-flex[^"]*flex-shrink-0/);
  });
});

describe("UC-8b — the sticky sub-tab row is flush with the scrollport", () => {
  // IA-07 widened this band with a mask + snap declaration, so the window has
  // to reach past them to the sticky-inset lines this guard is about.
  const stickyRow = shell.slice(shell.indexOf('role="tablist"') - 400, shell.indexOf('role="tablist"') + 2600);

  // v10 re-pin: the row's layout moved to the design system (ds.css
  // .ds.ds-shellrow). Back never renders beside a pill row any more (Shell:
  // `back` is null when the row has more than one pill), so the row is the
  // first thing in <main> and can cancel <main>'s top padding: stuck, it is
  // flush with the scrollport and nothing slides through the gap above it.
  it("is sticky and flush with the scrollport, and Back never renders beside it", () => {
    const rule = /\.ds\.ds-shellrow \{([^}]*)\}/.exec(dsCss)?.[1] ?? "";
    expect(rule).toContain("position: sticky");
    expect(rule).toContain("top: calc(-1 * var(--arbor-main-pt, 0px))");
    expect(rule).toContain("margin-block: calc(-1 * var(--arbor-main-pt, 0px)) 14px");
    expect(rule).toContain("padding-block: calc(var(--arbor-main-pt, 0px) + 2px) 10px");
    expect(shell).toContain("const back = pillRow.length > 1 || isCompanionHome(activeTab) ? null : backTargetFor(activeTab);");
    expect(shell.indexOf("{back && <button")).toBeLessThan(shell.indexOf('className="ds ds-shellrow"'));
  });

  it("--arbor-main-pt matches <main>'s actual Tailwind top padding", () => {
    // F-02 added ref={mainRef} before className — match the tag, not an exact prop order.
    const mainClass = shell.match(/<main [^>]*className="(arbor-parent[^"]+)"/)?.[1];
    expect(mainClass, "<main> className not found — update this guard").toBeTruthy();

    // Tailwind spacing scale: n → n * 0.25rem.
    const base = mainClass!.match(/(?:^|\s)py-(\d+)/)?.[1] ?? mainClass!.match(/(?:^|\s)pt-(\d+)/)?.[1];
    const md = mainClass!.match(/\smd:py-(\d+)/)?.[1] ?? mainClass!.match(/\smd:pt-(\d+)/)?.[1];
    expect(base, "no base top padding found on <main>").toBeTruthy();
    expect(md, "no md: top padding found on <main>").toBeTruthy();

    const declared = [...indexCss.matchAll(/--arbor-main-pt:\s*([\d.]+)rem/g)].map((m) => Number(m[1]));
    expect(declared.length, "--arbor-main-pt must be declared for both breakpoints").toBe(2);
    expect(declared[0]).toBeCloseTo(Number(base) * 0.25, 5);
    expect(declared[1]).toBeCloseTo(Number(md) * 0.25, 5);
    // the md override must sit in a min-width:768px media query (Tailwind's md)
    expect(indexCss).toMatch(/@media \(min-width: 768px\)[\s\S]{0,160}--arbor-main-pt/);
  });
});

/* ── IA-03 / IA-16 / MOB-26 · the mobile chrome stack fits its budget ────── */

/**
 * Measured at 390 (ledger-SHELL Screen A): 260 px of chrome stood between the
 * top of the scrollport and the hub's own h1 — a 34 px brand row, a 72 px
 * identity/accessory strip and an 80 px sticky pill row — on a 844 px screen.
 * The budget is 200. Two of the three rows were structural: the brand row said
 * "Arbor" to somebody already inside Arbor, and the strip stacked into two
 * boxes below `sm` because ChildContextHeader was `flex-col sm:flex-row`.
 *
 * This is a source guard on the STRUCTURE that produced the 260 (one row, no
 * brand row, mark folded in). The pixel re-measure is the orchestrator's.
 */
describe("IA-03 / MOB-26 — the mobile chrome is one strip, not three rows", () => {
  it("the standalone lg:hidden brand row is gone from Shell", () => {
    const src = stripComments(shell);
    expect(src).not.toMatch(/<div className="flex lg:hidden items-center gap-2\.5 mb-5">/);
    // …and the wordmark it carried does not reappear anywhere in the shell.
    expect(src).not.toMatch(/>Arbor</);
    // negative control: the scan does fire on the shipped markup.
    const preFix = '<div className="flex lg:hidden items-center gap-2.5 mb-5">\n <ArborMark size={34} />\n <span>Arbor</span>';
    expect(preFix).toMatch(/<div className="flex lg:hidden items-center gap-2\.5 mb-5">/);
  });

  it("B-SHELL-35: the mark left the strip too — the identity slot is the chip alone", () => {
    const src = stripComments(shell);
    const identity = src.slice(src.indexOf("identity={"), src.indexOf("actions={"));
    expect(identity.trim()).toMatch(/^identity=\{<AccountMenu placement="strip" \/>\}\s*place=\{<span className="strip-place"/);
    expect(src).not.toContain("<ArborMark");
  });

  it("ChildContextHeader renders ONE row at every width (it stacked below sm)", () => {
    const src = stripComments(childContextHeader);
    expect(src).toContain("flex flex-row items-center justify-between");
    expect(src).not.toContain("flex-col sm:flex-row");
    // negative control: the retired shape is what the scan is looking for.
    expect("flex flex-col sm:flex-row sm:items-center").toContain("flex-col sm:flex-row");
  });

  // H07 / H13 / H03 re-pin: the strip's accessories are Safety and the round Kids Studio
  // button; search folded into the Arbor Line (no magnifier); Settings is the chip's.
  it("the strip keeps exactly its two accessories — Safety and Kids Studio", () => {
    const src = stripComments(shell);
    const actions = src.slice(src.indexOf("actions={"), src.indexOf("}/>"));
    expect(actions).toContain("<SafetyRing />");
    expect(actions).toContain('<KidsStudioButton variant="round" source="strip" />');
    expect(actions).not.toContain("KidModeButton");
    expect(actions).not.toContain("requestOpenSearch");
    expect((actions.match(/<button\b/g) ?? []).length).toBe(0);
    expect(actions).not.toContain("setSettingsOpen(true)");
  });

  it("the sticky pill row spends 14 px below it, not a whole extra row of margin", () => {
    const rule = /\.ds\.ds-shellrow \{([^}]*)\}/.exec(dsCss)?.[1] ?? "";
    expect(rule).toMatch(/margin-block: [^;]* 14px/);
    expect(rule).not.toMatch(/margin-block: [^;]* 24px/);
  });
});

/* ── IA-04 / IA-17 · one child switcher per viewport ─────────────────────── */

describe("IA-04 / IA-17 → H07 — exactly one identity chip (the scope chip) at every width", () => {
  it("the mobile strip's identity slot IS the chip", () => {
    const src = stripComments(shell);
    expect(src).toContain('import AccountMenu from "./AccountMenu";');
    const identity = src.slice(src.indexOf("identity={"), src.indexOf("actions={"));
    expect(identity).toContain('<AccountMenu placement="strip" />');
    // the read-only "Caring for {name}" line it replaced is gone
    expect(src).not.toContain('t("top.caringFor")');
  });

  it("the mobile mount is lg:hidden and the desktop mount is the lg-only band — never both", () => {
    const src = stripComments(shell);
    const header = src.slice(src.indexOf("<ChildContextHeader"), src.indexOf("}/>"));
    expect(header).toContain('className="lg:hidden"');
    const band = stripComments(topbar);
    expect(band).toMatch(/className="shell-band [^"]*hidden lg:flex/);
    // polish 2 Dec: the desktop chip is the scope line's, mounted only for the desk composition.
    expect(band).not.toContain("<AccountMenu");
    expect(src.match(/<AccountMenu placement="topbar" \/>/g)).toHaveLength(1);
    expect(src).toMatch(/composition === "desk" && \(\s*<div className="shell-scope-line"/);
    const sidebar = stripComments(readFileSync(path.join(here, "Sidebar.tsx"), "utf8"));
    expect(sidebar).not.toContain("<AccountMenu");
    expect(existsSync(path.join(here, "..", "profile", "ProfileSwitcher.tsx"))).toBe(false);
    expect(existsSync(path.join(here, "..", "profile", "FamilyGlanceCard.tsx"))).toBe(false);
  });

  it("the chip's menu holds switching, adding and editing — no second popover over the same context", () => {
    const chip = stripComments(readFileSync(path.join(here, "AccountMenu.tsx"), "utf8"));
    expect(chip).toContain("setActiveChild(id); close();");
    expect(chip).toContain("<AddChildModal");
    expect(chip).toContain("<ProfileEditDrawer");
    const sidebar = stripComments(readFileSync(path.join(here, "Sidebar.tsx"), "utf8"));
    expect(sidebar).not.toContain("setActiveChild");
    expect(sidebar).not.toContain("AddChildModal");
    expect(sidebar).not.toContain("<FamilyGlanceCard");
  });
});

/* ── IA-21 · the hub one-liner reaches the phone ─────────────────────────── */

describe("hub context belongs to the desktop topbar, not a duplicate page preamble", () => {
  it("Shell leaves the page’s own introduction to describe its purpose", () => {
    expect(stripComments(shell)).not.toContain('t("nav.sub." + hubSubKey');
  });

  // v3 F-SHELL-2 re-pin (critic ruling 6): the header title is the route's
  // home name (place or door) on every route, and the nav.sub.<hub> subtitle
  // is deleted everywhere, so the topbar no longer prints a hub sentence at all.
  it("the topbar prints no title and no hub sentence (B-SHELL-35: the page's H1 says where you are)", () => {
    const bare = stripComments(topbar);
    expect(bare).not.toContain("homeForTab");
    expect(bare).not.toContain("nav.sub.");
    expect(bare).not.toContain("nav.title.");
    expect(bare).not.toContain("hubSubKey");
  });

  it("EN and HE exist for all ten hubs, so nothing falls back to a raw key", () => {
    const i18n = readFileSync(path.join(here, "..", "..", "lib", "i18n.ts"), "utf8");
    const nav = readFileSync(path.join(here, "..", "..", "lib", "navigation.ts"), "utf8");
    const hubs = [...nav.matchAll(/^\s{4}id: "([a-z-]+)",$/gm)].map((m) => m[1]);
    expect(hubs).toHaveLength(10);
    for (const hub of hubs) {
      expect((i18n.match(new RegExp('"nav\\.sub\\.' + hub + '":', "g")) ?? []).length, hub).toBe(2);
    }
  });
});

/* ── OBJ-SHELL-01 · the last English literal in the strip ────────────────── */

describe("OBJ-SHELL-01 — the focus label is a key, not an English literal", () => {
  // v3 F-SHELL-3 (IA-03) re-pin — was "Shell reads elev.shell.focus.multilingual"
  // (toContain): the strip's Working on button is gone, so Shell prints no focus
  // label at all, neither as a key nor as an English literal.
  it("Shell prints no focus label, as a key or as a literal", () => {
    const src = stripComments(shell);
    expect(src).not.toContain('"Language transition"');
    expect(src).not.toContain('t("elev.shell.focus.multilingual")');
    expect(src).not.toContain('data-testid="strip-working-on"');
    expect(src).not.toContain('t("top.focus")');
  });

  it("v3 F-SHELL-3: the phone header sits above the workspace, outside <main>, so it never scrolls away", () => {
    const src = stripComments(shell);
    const header = src.indexOf("<ChildContextHeader");
    expect(header).toBeGreaterThan(src.indexOf("<Topbar "));
    expect(header).toBeLessThan(src.indexOf("<CompanionWorkspace"));
    expect(header).toBeLessThan(src.indexOf('<main id="main"'));
    expect(src.match(/<ChildContextHeader/g) ?? []).toHaveLength(1);
  });

  it("the key lands in BOTH locales", () => {
    const foundation = readFileSync(path.join(here, "..", "..", "lib", "i18nElevation", "foundation.ts"), "utf8");
    expect((foundation.match(/"elev\.shell\.focus\.multilingual":/g) ?? []).length).toBe(2);
    const he = foundation.slice(foundation.indexOf("export const he"));
    expect(he).toContain('"elev.shell.focus.multilingual":');
    // the Hebrew is transcreated, not the English string in Hebrew quotes
    expect(he.slice(he.indexOf('"elev.shell.focus.multilingual":'), he.indexOf('"elev.shell.focus.multilingual":') + 120))
      .toMatch(/[\u0590-\u05FF]/);
  });
});

/* ── TJB-25 / RUN-07 / IA-07 · no pill is unreachable ────────────────────── */

/**
 * MEASURED at 390 (ledger-TJB Screen 1): Today's four pills sat in an 80 px
 * sticky band and the fourth was off-screen in BOTH scroll directions — with
 * no fade, no snap and no shadow saying anything was there. A parent could not
 * discover the Weekly Report from Today at all.
 *
 * Three separate fixes, one row: the band fades at both edges (the affordance),
 * it snaps so a scroll lands ON a pill, and the ACTIVE pill is scrolled into
 * view after every navigation — arriving by deep link, sidebar or bottom nav.
 * Guy default #16 additionally collapses Today to Overview + Weekly Report
 * below `md`; the two settings-grade panels keep their routes and their doors.
 */
describe("IA-07 — the hub pill row tells you it scrolls, and lands on a pill", () => {
  const bare = stripComments(shell);
  // polish 2 Dec: the desktop band carries its own copy of the pills (deskPills); the phone row is the last tablist.
  const row = bare.slice(bare.lastIndexOf('role="tablist"') - 200, bare.indexOf("</div>", bare.lastIndexOf('role="tablist"')));

  it("both edges fade, symmetrically (so RTL reads the same)", () => {
    expect(bare).toContain("const PILL_EDGE_FADE =");
    expect(bare).toMatch(/maskImage: PILL_EDGE_FADE/);
    expect(bare).toMatch(/WebkitMaskImage: PILL_EDGE_FADE/);
    const fade = bare.slice(bare.indexOf("const PILL_EDGE_FADE ="), bare.indexOf("const PILL_EDGE_FADE =") + 240);
    expect(fade).toContain("transparent 0");
    expect(fade).toContain("transparent 100%");
    // a mask reads alpha only — no raw hex may creep in behind that fact
    expect(fade).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  // v10 re-pin: the band's scroll behaviour lives in the design system; the
  // phone row scrolls (desktop wraps, so nothing is ever scrolled past there).
  it("the phone band snaps on the inline axis and every pill declares an anchor", () => {
    expect(dsCss).toMatch(/\.ds\.ds-shellrow\[data-composition="phone"\] \.ds-pillrow \{[^}]*scroll-snap-type: x mandatory/);
    expect(dsCss).toMatch(/\.ds\.ds-shellrow\[data-composition="phone"\] \.ds-pillrow \.pill \{[^}]*scroll-snap-align: start/);
    expect(row).toContain('composition === "phone" ? { maskImage: PILL_EDGE_FADE, WebkitMaskImage: PILL_EDGE_FADE } : undefined');
  });

  it("the active pill is scrolled into view on every tab change", () => {
    expect(bare).toContain("const activePillRef = useRef<HTMLButtonElement>(null);");
    expect(row).toContain("ref={on ? activePillRef : undefined}");
    expect(bare).toMatch(/pill\.scrollIntoView\(\{ block: "nearest", inline: "nearest" \}\);/);
    // …keyed on the route, not on every render
    expect(bare).toMatch(/pill\.scrollIntoView[\s\S]{0,80}\}, \[activeTab\]\);/);
    // …and it must not fight the tab-swap scroll reset (vertical stays put)
    expect(bare).not.toMatch(/scrollIntoView\(\{ block: "start"/);
  });

  it("W2-SHELLPLAY r2: no pill sits under the fade at rest — inline padding and scroll-padding equal the 14 px fade", () => {
    const fade = bare.slice(bare.indexOf("const PILL_EDGE_FADE ="), bare.indexOf("const PILL_EDGE_FADE =") + 240);
    expect(fade).toContain("black 14px");
    expect(fade).toContain("black calc(100% - 14px)");
    expect(dsCss).toMatch(/\.ds\.ds-shellrow\[data-composition="phone"\] \{[^}]*margin-inline: -14px/);
    expect(dsCss).toMatch(/\.ds\.ds-shellrow\[data-composition="phone"\] \.ds-pillrow \{[^}]*scroll-padding-inline: 14px; padding-inline: 14px/);
    // NEGATIVE CONTROL: the r2 band (4 px padding under a 14 px fade) is caught
    expect('className="sticky z-20 flex gap-2 overflow-x-auto mb-4 -mx-1 px-1 pb-2 no-scrollbar"').not.toContain("px-[14px]");
  });

  it("negative control: the shipped row had no fade, no snap and no ref", () => {
    const preFix = 'className="sticky z-20 flex gap-2 overflow-x-auto mb-6 -mx-1 px-1 pb-2 no-scrollbar"';
    expect(preFix).not.toContain("scrollSnap");
    expect(preFix).not.toContain("maskImage");
    expect(preFix).not.toContain("activePillRef");
  });
});

describe("TJB-25 — Today collapses to the Weekly Report below md", () => {
  const bare = stripComments(shell);

  it("the compact set is declared in navigation.ts, for Today only", () => {
    const nav = readFileSync(path.join(here, "..", "..", "lib", "navigation.ts"), "utf8");
    const map = nav.slice(nav.indexOf("export const COMPACT_HIDDEN_TOOLS"), nav.indexOf("export function isCompactHiddenTool"));
    expect(map).toContain('today: ["day-windows", "smart-reminders"],');
    expect(map.match(/^\s{2}[a-z-]+: \[/gm) ?? []).toHaveLength(1);
  });

  it("Today's remaining mobile pills are exactly Overview and Weekly Report", () => {
    const nav = readFileSync(path.join(here, "..", "..", "lib", "navigation.ts"), "utf8");
    const today = nav.slice(nav.indexOf('id: "today"'), nav.indexOf('id: "journal"'));
    const pills = [...today.matchAll(/\{ tab: "([a-z-]+)"/g)].map((m) => m[1]);
    const hidden = new Set(["day-windows", "smart-reminders"]);
    expect([...new Set(pills)].filter((p) => !hidden.has(p))).toEqual(["overview", "weekly"]);
  });

  // v10 re-pin: Day windows and Reminders left Now's row (they fold into
  // Weekly report and Gentle reminders), so the row is the same at every width
  // and Shell hides no pill by breakpoint.
  it("Shell maps the home's whole row at every width — no pill is hidden by breakpoint", () => {
    expect(bare).not.toContain("isCompactHiddenTool");
    expect(bare).not.toContain('"hidden md:inline-flex"');
    expect(bare).toContain("{pillRow.map((it) => {");
  });

  it("law 6 — both collapsed routes keep a door that is NOT the pill", () => {
    const settings = stripComments(readFileSync(path.join(here, "SettingsModal.tsx"), "utf8"));
    expect(settings).toContain('setActiveTab("smart-reminders")');
    expect(settings).toContain('setActiveTab("day-windows")');
    // Day Windows had exactly ONE door in the whole app before this commit.
    expect(settings).toContain('data-testid="settings-open-day-windows"');
    // …opened with its own shipped keys, not a minted string
    expect(settings).toContain('t("dw.cta")');
  });
});

/* ── R5 (item 9 subset) · the Settings panel meets the 44 px floor ───────── */

/**
 * MEASURED at 1280 (ledger-SHELL Screen D): Cancel 60×32, Save language 99×30,
 * Set PIN 62×30, Open reminders 106×30, Read it 59×30, Open profile 88×30, the
 * AI-language switch 42×23, the monthly/annual toggle 24 px tall and the two
 * upgrade buttons 32. DESIGN.md sets `--touch-min` at 44 px. Settings is where
 * a parent goes to change their language, set the PIN that gates Kid Mode, and
 * buy the product — every one of those was a sub-floor target.
 *
 * Source ratchet, like touchFloor.journalPlans and touchFloor.learnCare: there
 * is no jsdom here, so this pins the DECLARED floor per control and the rendered
 * sweep stays the orchestrator's. Adding a control to this file means adding it
 * to this list — the list may grow, the floor may not fall.
 */
describe("R5 — every Settings control declares the 44 px floor", () => {
  const FLOOR = /min-h-11\b|min-h-\[4[4-9]px\]|touch-target|var\(--touch-min\)/;
  const settings = readFileSync(path.join(here, "SettingsModal.tsx"), "utf8");
  const gate = readFileSync(path.join(here, "ParentalGatePanel.tsx"), "utf8");

  /** The element opening-tag that contains `near`. */
  const shellAround = (source: string, near: string) => {
    const at = source.indexOf(near);
    expect(at, `anchor not found: ${near}`).toBeGreaterThan(-1);
    const open = source.lastIndexOf("<", at);
    return source.slice(open, at + 400);
  };

  const CONTROLS: [string, () => string, string][] = [
    ["Cancel language", () => settings, 't("set.language.cancel")'],
    ["Save language", () => settings, 't("set.language.save")'],
    ["Open reminders", () => settings, 'data-testid="settings-open-smart-reminders"'],
    ["Day Windows", () => settings, 'data-testid="settings-open-day-windows"'],
    ["Read it (The Science)", () => settings, 'data-testid="settings-open-science"'],
    ["Open Your data (B-CAREPRO-35)", () => settings, 'data-testid="settings-open-your-data"'],
    ["Support link", () => settings, 'data-testid="settings-support-link"'],
    ["AI-language switch", () => settings, 't("set.aiLang.toggle")'],
    ["cadence toggle", () => settings, "onClick={() => setCadence(c)}"],
    ["upgrade to Plus", () => settings, 'startCheckout("plus", cadence, "settings")'],
    ["manage plan", () => settings, "void openPortal()"],
    ["restore purchases", () => settings, "void restorePurchases()"],
    ["retry entitlement", () => settings, "void retryEntitlement()"],
    ["sign out", () => settings, "void signOut()"],
    ["delete account", () => settings, "setDeleteOpen(true)"],
    ["open admin", () => settings, "setAdminOpen(true)"],
    ["Set PIN — unlock", () => gate, "onClick={unlock}"],
    ["Set PIN — save", () => gate, "onClick={save}"],
  ];

  for (const [id, source, near] of CONTROLS) {
    it(`${id} declares a 44 px floor`, () => {
      expect(shellAround(source(), near)).toMatch(FLOOR);
    });
  }

  it("the theme picker too, when a second theme brings the row back", () => {
    expect(shellAround(settings, "handleThemeChange(theme)")).toMatch(FLOOR);
  });

  it("negative control: the shipped shapes fail the same matcher", () => {
    for (const preFix of [
      'className="text-xs font-bold rounded-xl px-3 py-2"',
      'className="px-3 py-1 rounded-lg text-xs font-bold transition"',
      'className="w-11 h-6 rounded-full transition relative"',
    ]) {
      expect(FLOOR.test(preFix), preFix).toBe(false);
    }
  });

  it("the retired sub-44 shapes stay out of both files", () => {
    for (const [name, source] of [["SettingsModal", settings], ["ParentalGatePanel", gate]] as const) {
      expect(stripComments(source), `${name}: a sub-44 pill returned`).not.toContain('rounded-xl px-3 py-2"');
      expect(stripComments(source), `${name}: a 24 px switch returned`).not.toContain("w-11 h-6 rounded-full transition relative");
    }
  });

  it("the switches keep their 24 px TRACK — the floor is the target, not the look", () => {
    // B-SHELL-01: the AI-rail switch went with the rail — one switch remains.
    expect((settings.match(/w-11 h-6 rounded-full transition block/g) ?? [])).toHaveLength(1);
    // …and the thumb now actually travels end-to-end (it read end-[22px] on a
    // 44 px track, which lands 2 px from the START — the same place as "off").
    expect(settings).not.toContain("end-[22px]");
    expect((settings.match(/end-\[2px\]/g) ?? [])).toHaveLength(1);
    expect((settings.match(/start-\[2px\]/g) ?? [])).toHaveLength(1);
  });
});
