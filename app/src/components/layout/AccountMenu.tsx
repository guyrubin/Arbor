import React, { useState, useRef, useEffect, useCallback, useId, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { Icon } from "../ui/Icon";
import { PlaceIcon, type PlaceGlyph } from "../ui/PlaceIcon";
import { useProfile } from "../../context/ProfileContext";
import { useLanguage } from "../../context/LanguageContext";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import { requestOpenSettings } from "./settingsBus";
import { isKidModeActive, subscribeKidMode } from "../../lib/kidModeGate";
import { Avatar } from "../ui/Avatar";
import AddChildModal from "../profile/AddChildModal";
import ProfileEditDrawer from "../profile/ProfileEditDrawer";
// B-INF-10: the ONE child-age formatter (months under 3, years from 3).
import { formatChildAge } from "../../lib/age/format";
import { childPicture } from "../../lib/childPicture";
import { homeIdForTab } from "../../lib/navigation";
import { CARE_DOOR } from "../../lib/companionPlaces";
import { scopeLabel, scopeShownFor } from "../../lib/scope";
import { useArborPause } from "../../lib/pauseArborStore";
import "./shellChrome.css";
import type { ChildProfile } from "../../types";

/**
 * B-DIST-01: the quiet "Demo" tag beside the demo family's child (invented
 * data). Parent register, neutral tokens only — a label, never a colour verdict.
 */
function DemoChip({ t }: { t: (key: string) => string }) {
  return (
    <span
      data-demo-chip
      aria-label={t("elev.demo.chipAria")}
      style={{
        flexShrink: 0,
        fontSize: "12px",
        fontWeight: 600,
        lineHeight: "16px",
        paddingInline: "6px",
        borderRadius: "999px",
        color: "var(--arbor-muted)",
        background: "var(--arbor-paper-deep)",
        border: "1px solid var(--arbor-rule)",
      }}
    >
      {t("elev.demo.chip")}
    </span>
  );
}

/**
 * P5-LOOP critic c2 r1 (overview design + product P1, carried r1 P1-2): in
 * the closed trigger the Demo tag is a 6 px dot (named for screen readers
 * and on hover) — the full "Demo" chip crossed the switcher border at 375
 * and took the width the child's name needed at 1280. The chip itself stays
 * in the open family list (SwitcherChildOption).
 */
function DemoDot({ t }: { t: (key: string) => string }) {
  return (
    <span
      data-demo-chip="dot"
      role="img"
      aria-label={t("elev.demo.chipAria")}
      title={t("elev.demo.chip")}
      style={{ flex: "0 0 auto", width: "6px", height: "6px", borderRadius: "999px", background: "var(--arbor-muted)" }}
    />
  );
}

/**
 * B-INF-10 — one child in the switcher list: picture · name · her own age
 * ("22 months" under three, "5 years" from three — lib/age/format, the one
 * formatter). Exported so the age line renders in a static test.
 */
export function SwitcherChildOption({
  p,
  active,
  t,
  onPick,
}: {
  p: ChildProfile;
  active: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  onPick: () => void;
}) {
  return (
    <button
      role="option"
      aria-selected={active}
      onClick={onPick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        width: "100%",
        padding: "8px 10px",
        borderRadius: "10px",
        textAlign: "start",
        background: active ? "var(--arbor-paper-deep)" : "transparent",
        border: "none",
        cursor: "pointer",
        minHeight: "44px",
      }}
    >
      <Avatar name={p.name} photoURL={childPicture(p).url} size={28} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <span
          dir="auto"
          style={{
            display: "block",
            fontSize: "var(--t-sm)",
            fontWeight: 700,
            color: "var(--arbor-ink)",
            /* B-SHELL-35: the chip ellipsizes a long name; the menu reads it in full. */
            overflowWrap: "anywhere",
          }}
        >
          {p.name}
        </span>
        {p.demo === true && <DemoChip t={t} />}
        <span data-switcher-age dir="auto" style={{ display: "block", fontSize: "12px", color: "var(--arbor-muted)" }}>
          {formatChildAge(p, t)}
        </span>
      </div>
      {active && (
        <Icon
          name="check"
          size={16}
          style={{ color: "var(--arbor-clay)", flexShrink: 0 }}
        />
      )}
    </button>
  );
}

/**
 * B-SHELL-38 — the ONE identity line: name · the child's own age ("22
 * months" under three, "5 years" from three — lib/age/format), ON ONE LINE
 * (P5 r1 pass A8, 6 Oct). On a child switch the line crossfades in 200 ms
 * (keyed on the child id): the one motion this item allows. Exported so the
 * line renders in a static test.
 *
 * P5-LOOP critic c2 r1 (P1, the render still showed "D.. · 3 yea"): the NAME
 * has priority. The line is a wrapping row clipped to its first line: the
 * name is the first item and keeps its whole width (it ellipsizes only when
 * the name alone is wider than the line, never under 4 characters); "· age"
 * is ONE nowrap unit that drops to the hidden second line when there is no
 * room, so it is either whole or absent — never clipped mid-word. Below lg
 * the age is not in the switcher at all (`max-lg:hidden`: the phone strip;
 * the page H1 carries it).
 */
export function ChildIdentity({ child, t, onDark = false }: { child: ChildProfile; t: (key: string, vars?: Record<string, string | number>) => string; onDark?: boolean }) {
  const age = formatChildAge(child, t);
  // H07: the scope chip on a child place is the dark ink chip; its words take the on-dark inks.
  const nameInk = onDark ? "var(--arbor-on-accent)" : "var(--arbor-ink)";
  const ageInk = onDark ? "var(--arbor-on-accent)" : "var(--arbor-muted)";
  return (
    <motion.span
      key={child.id}
      data-child-identity={child.id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: "4px", rowGap: "24px", height: "20px", minWidth: 0, overflow: "hidden", textAlign: "start", lineHeight: "20px" }}
    >
      <span
        dir="auto"
        data-identity-name
        style={{ fontSize: "var(--t-sm)", fontWeight: 700, color: nameInk, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: "4ch", maxWidth: "100%", flex: "0 1 auto" }}
      >
        {child.name}
      </span>
      {age && (
        <span data-age-unit className="max-lg:hidden" style={{ fontSize: "12px", color: ageInk, whiteSpace: "nowrap", flex: "0 0 auto" }}>
          <span aria-hidden="true">·</span>{" "}
          <span dir="auto" data-identity-age>{age}</span>
        </span>
      )}
    </motion.span>
  );
}

/** One row of the avatar menu: glyph · label, a 44 px target, the inline-end chevron-free row. */
function MenuRow({ icon, glyph, label, onClick, row, tone = "ink" }: { icon: string; glyph?: PlaceGlyph; label: string; onClick: () => void; row: AccountMenuRow; tone?: "ink" | "muted" | "safety" }) {
  return (
    <button
      type="button"
      data-testid={`account-menu-${row}`}
      data-account-row
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        width: "100%",
        padding: "8px 10px",
        borderRadius: "10px",
        textAlign: "start",
        background: "transparent",
        border: "none",
        cursor: "pointer",
        color: tone === "muted" ? "var(--arbor-muted)" : tone === "safety" ? "var(--arbor-peach-ink)" : "var(--arbor-ink)",
        minHeight: "44px",
        fontSize: "var(--t-sm)",
        fontWeight: 600,
      }}
    >
      <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "28px", height: "28px", borderRadius: "10px", background: "var(--arbor-paper-deep)", color: "var(--arbor-ink-soft)", flexShrink: 0 }}>
        {glyph ? <PlaceIcon name={glyph} size={17} /> : <Icon name={icon} size={16} />}
      </span>
      <span dir="auto" style={{ minWidth: 0, overflowWrap: "anywhere" }}>{label}</span>
    </button>
  );
}

/** Below md (768): the phone, where no rail shows, so the menu carries Care and Safety. A media
 *  QUERY like useCompactSurface; without matchMedia it reads false (the rail's rows are not doubled). */
const PHONE_QUERY = "(max-width: 767.98px)";
const subscribePhone = (onChange: () => void) => {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const readPhone = () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(PHONE_QUERY).matches;
export function usePhoneSurface(): boolean {
  return useSyncExternalStore(subscribePhone, readPhone, () => false);
}

/** The rows of the avatar menu, in the order H07 fixes (from B-SHELL-35): the children (switch) ·
 *  Add a child · Edit {name}'s details · Care and Safety (phone only, below md: A-System §3
 *  callout 4, "Care, Safety, settings in the avatar menu"; the rail holds both from md, 768) ·
 *  People and sharing (CARE-02, DS-Objects "Menu › People and sharing") · Records (CARE-02: the
 *  parent's full record and its export, #/reports, once the Care pill row is gone) · Reminders ·
 *  Your plan · Your data ·
 *  Settings · Pause Arbor (moved here from the retired Menu) · Sign out (only when signed in).
 *  Exported so the order renders in a static test. */
export const ACCOUNT_MENU_ROWS = ["add", "edit", "care", "safety", "sharing", "records", "reminders", "plan", "data", "settings", "pause", "sign-out"] as const;
/** The rows only the phone menu carries (the rail holds them from md, 768 px). */
export const COMPACT_ONLY_ROWS: ReadonlySet<AccountMenuRow> = new Set<AccountMenuRow>(["care", "safety"]);
export type AccountMenuRow = (typeof ACCOUNT_MENU_ROWS)[number];

export function AccountMenuBody({
  profiles,
  activeChild,
  t,
  signedIn,
  compact = false,
  paused = false,
  onPick,
  onAction,
}: {
  profiles: ChildProfile[];
  activeChild: ChildProfile;
  t: (key: string, vars?: Record<string, string | number>) => string;
  signedIn: boolean;
  /** Below md (the phone): the menu also holds Care and Safety (the rail holds them from md). */
  compact?: boolean;
  /** Pause Arbor's row reads "Arbor is paused" while it is. */
  paused?: boolean;
  onPick: (id: string) => void;
  onAction: (row: AccountMenuRow) => void;
}) {
  const name = activeChild.name?.trim().split(/\s+/)[0] || activeChild.name;
  const ROW: Record<AccountMenuRow, { icon: string; glyph?: PlaceGlyph; key: string; vars?: Record<string, string> }> = {
    add: { icon: "add", key: "nav.account.add" },
    edit: { icon: "edit", key: "nav.account.edit", vars: { name } },
    care: { icon: CARE_DOOR.icon, glyph: CARE_DOOR.glyph, key: "nav.account.care" },
    safety: { icon: "gpp_maybe", glyph: "safety", key: "nav.account.safety" },
    sharing: { icon: "share", key: "nav.account.sharing" },
    records: { icon: "description", key: "nav.account.records" },
    reminders: { icon: "notifications", key: "nav.account.reminders" },
    plan: { icon: "workspace_premium", key: "nav.account.plan" },
    data: { icon: "database", key: "nav.account.data" },
    settings: { icon: "settings", key: "nav.account.settings" },
    pause: { icon: "pause", key: paused ? "companion.pause.moreOn" : "companion.pause.more" },
    "sign-out": { icon: "logout", key: "nav.account.signOut" },
  };
  return (
    <div data-testid="account-menu-rows">
      {/* 1 · the children: picking one switches child (ProfileContext.setActiveChild, no data write). */}
      <div role="listbox" aria-label={t("nav.account.children")} data-testid="switcher-list">
        {profiles.map((p) => (
          <SwitcherChildOption key={p.id} p={p} active={p.id === activeChild.id} t={t} onPick={() => onPick(p.id)} />
        ))}
      </div>
      <div style={{ borderTop: "1px solid var(--arbor-rule)", marginBlock: "4px" }} />
      {ACCOUNT_MENU_ROWS.filter((row) => (row !== "sign-out" || signedIn) && (!COMPACT_ONLY_ROWS.has(row) || compact)).map((row) => (
        <MenuRow
          key={row}
          row={row}
          icon={ROW[row].icon}
          glyph={ROW[row].glyph}
          label={t(ROW[row].key, ROW[row].vars)}
          tone={row === "sign-out" ? "muted" : row === "safety" ? "safety" : "ink"}
          onClick={() => onAction(row)}
        />
      ))}
    </div>
  );
}

/**
 * H07 (Arbor 2.0; from B-SHELL-35's avatar menu) — the SCOPE CHIP. One per viewport: the desktop
 * band's inline start (above every title) at lg and up, the phone header row's inline start below
 * lg. It names the screen's one scope (lib/scope): the child in view ("Dylan · 3 years", the dark
 * ink chip that switches the child), the family ("Family · Dylan and Leni") or the parent ("You ·
 * Maya"). A2-03 opened the honesty gate (LIVE_SCOPE): the family plan is the household's and the
 * parent's reads are their own, so Family carries the family marker and For you the You
 * marker; the child places keep the dark child chip. A2-03 review (F): Now and coach/Ask keep
 * the dark child chip too (every /chat request carries one child), so Family is the Family place's
 * (and Safety's) marker only. Every marker opens the same menu. It is "the one place the child is
 * switched; the markers open it": the children (switch), Add a child, Edit {name}'s details, Care
 * (phone; the rail holds it from md), People and sharing, Records, Reminders, Your plan, Your data, Settings, Pause Arbor and
 * Sign out. At lg it is a popover under the chip; below lg the same rows as a Sheet. Like
 * SettingsModal, nothing of it is mounted while Kid Mode is open.
 *
 * Every row delegates to an existing home — no new data path: switching and adding go through
 * ProfileContext (AddChildModal), editing through ProfileEditDrawer, Care is the consult route,
 * Reminders is #/smart-reminders, Your plan / Your data / Settings / Pause Arbor open Shell's one
 * SettingsModal through the settings bus. Sign out is the AuthContext call Settings also makes.
 *
 * CLINICAL FIREWALL: the chip carries names and an age only — never a count or a verdict.
 * RTL: logical properties only; no raw hex.
 */
export default function AccountMenu({ placement }: { placement: "topbar" | "strip" }) {
  const { profiles, activeChild, setActiveChild } = useProfile();
  const { activeTab, setActiveTab } = useArbor();
  const { user, signOut, firebaseEnabled } = useAuth();
  const { t, uiLang } = useLanguage();
  const compact = useCompactSurface();
  const phone = usePhoneSurface();
  const kidLocked = useSyncExternalStore(subscribeKidMode, isKidModeActive, isKidModeActive);
  const arborPause = useArborPause();
  const [open, setOpen] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const asSheet = compact;
  const menuId = useId();
  const lang = uiLang === "he" ? "he" : "en";
  // H07: the screen's one scope marker (A2-03: Family on Family, You on For you; the child on Now and coach).
  // Rule 3: with one child the family marker IS the child chip (exactly today's app).
  const designed = scopeShownFor(homeIdForTab(activeTab ?? "overview"), activeTab);
  const scope = designed === "family" && profiles.length < 2 ? "child" : designed;
  const scopeText = scope === "child" ? "" : scopeLabel(scope, {
    profiles, childLine: activeChild.name, parentName: user?.displayName ?? null, lang, t,
  });
  const dark = scope === "child";
  // A2-03 / NOW-05 (AB-Phone screen 1): the phone strip draws the compact "Family ▾" chip, so the
  // PLACE › VIEW crumb beside it stays readable; the full "Family · Dylan and Leni" is its name.
  const chipText = scope === "family" && placement === "strip" ? t("scope.family.bare") : scopeText;

  // KID-LOCK: a menu left open when Kid Mode engages must not reappear over the kid surface.
  useEffect(() => {
    if (kidLocked) { setOpen(false); setShowAdd(false); setShowEdit(false); }
  }, [kidLocked]);

  // The popover closes on an outside click and on Escape (the Sheet owns both itself).
  const handleOutside = useCallback((e: MouseEvent) => {
    if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
  }, []);
  useEffect(() => {
    if (!open || asSheet) return;
    document.addEventListener("mousedown", handleOutside);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, asSheet, handleOutside]);

  const close = () => setOpen(false);
  const onAction = (row: AccountMenuRow) => {
    close();
    if (row === "add") setShowAdd(true);
    else if (row === "edit") setShowEdit(true);
    else if (row === "care") setActiveTab(CARE_DOOR.tab);
    else if (row === "safety") setActiveTab("safety");
    else if (row === "sharing") setActiveTab("sharing");
    else if (row === "records") setActiveTab("reports");
    else if (row === "reminders") setActiveTab("smart-reminders");
    else if (row === "plan") requestOpenSettings({ focus: "plan" });
    else if (row === "data") requestOpenSettings({ focus: "data" });
    else if (row === "settings") requestOpenSettings();
    else if (row === "pause") requestOpenSettings({ focus: "pause-arbor" });
    else if (row === "sign-out") void signOut();
  };
  const body = (
    <AccountMenuBody
      profiles={profiles}
      activeChild={activeChild}
      t={t}
      signedIn={Boolean(firebaseEnabled && user)}
      compact={phone}
      paused={arborPause.paused}
      onPick={(id) => { setActiveChild(id); close(); }}
      onAction={onAction}
    />
  );

  return (
    <div ref={containerRef} data-placement={placement} style={{ position: "relative", flex: "0 1 auto", minWidth: 0 }}>
      {/* The scope chip — on a child place the dark chip: picture · name · age (B-SHELL-38); the
          name ellipsizes here and reads in full in the menu. */}
      <button
        ref={triggerRef}
        type="button"
        data-testid="account-menu-trigger"
        data-scope-chip
        data-scope={scope}
        className={dark ? "scope-chip is-dark" : "scope-chip"}
        onClick={() => setOpen((o) => !o)}
        /* Below lg the menu is a Sheet (a dialog); at lg it is a disclosure popover the chip
           controls, not a modal — so it says so instead of claiming a dialog. */
        aria-haspopup={asSheet ? "dialog" : undefined}
        aria-controls={asSheet ? undefined : menuId}
        aria-expanded={open}
        aria-label={t("nav.account.aria", { name: scope === "child" ? activeChild.name : scopeText })}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          paddingBlock: "4px",
          paddingInlineStart: "4px",
          paddingInlineEnd: "10px",
          borderRadius: "999px",
          cursor: "pointer",
          minWidth: "44px",      /* WCAG AA touch target */
          minHeight: "44px",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        {/* A2-03: the marker's picture follows its scope — the child's picture, the children's
            initials stacked for the family (from two children), the parent's for You. */}
        {scope === "family" && profiles.length > 1
          ? (
            <span className="scope-faces" aria-hidden="true" data-scope-faces>
              {profiles.slice(0, 3).map((p) => <Avatar key={p.id} name={(p.name ?? "").trim().split(/\s+/)[0]} size={placement === "topbar" ? 24 : 22} />)}
            </span>
          )
          : scope === "you"
            ? <Avatar name={(user?.displayName ?? "").trim().split(/\s+/)[0] || t("scope.you.bare")} photoURL={user?.photoURL ?? null} size={placement === "topbar" ? 30 : 28} />
            : <Avatar name={activeChild.name} photoURL={childPicture(activeChild).url} size={placement === "topbar" ? 30 : 28} />}
        <span data-identity-slot style={{ flex: "1 1 auto", minWidth: "4ch", overflow: "hidden", display: "flex" }}>
          {scope === "child"
            ? <ChildIdentity child={activeChild} t={t} onDark={dark} />
            : <span dir="auto" data-scope-label style={{ fontSize: "var(--t-sm)", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{chipText}</span>}
        </span>
        {activeChild.demo === true && <DemoDot t={t} />}
        <Icon
          name="expand_more"
          size={16}
          chrome
          style={{ transition: "transform 150ms ease", transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      {!kidLocked && !asSheet && open && (
        <div id={menuId} role="group" aria-label={t("nav.account.title")} data-testid="account-menu" style={SWITCHER_LIST_STYLE}>
          {body}
        </div>
      )}
      {!kidLocked && asSheet && (
        <Sheet open={open} onClose={close} title={t("nav.account.title")} returnFocusRef={triggerRef}>
          <div data-testid="account-menu">{body}</div>
        </Sheet>
      )}

      {/* Existing AddChildModal and ProfileEditDrawer — no logic change; never mounted in Kid Mode. */}
      {!kidLocked && <AddChildModal open={showAdd} onClose={() => setShowAdd(false)} />}
      {!kidLocked && <ProfileEditDrawer open={showEdit} onClose={() => setShowEdit(false)} />}
    </div>
  );
}

/**
 * B-SHELL-42 r3 — the open family list fits its row. H07: the chip sits at the band's inline
 * START (the desktop scope chip; the phone strip's chip opens the same rows as a Sheet), so the
 * popover hangs from the chip's START edge and grows toward the inline end, inside the band. The
 * old end-edge anchor (from the old top-right chip) pushed a 200 px list past the screen edge
 * from a narrow chip at the start: off the right edge in Hebrew, the left in English. The max
 * width keeps it inside the 16 px gutters whatever the chip's width.
 * Exported so the layout guard reads the shipped style, not a copy.
 */
export const SWITCHER_LIST_MIN_WIDTH_PX = 260;
export const SWITCHER_LIST_STYLE: React.CSSProperties = Object.freeze({
  position: "absolute",
  top: "calc(100% + 8px)",
  /* logical property: hangs from the chip's start edge under both LTR and RTL */
  insetInlineStart: 0,
  zIndex: 50,
  minWidth: `${SWITCHER_LIST_MIN_WIDTH_PX}px`,
  /* H07: the menu reads a long name in full; it is never narrower than its rows need. */
  width: "max-content",
  maxWidth: "min(360px, calc(100vw - 32px))",
  boxSizing: "border-box",
  borderRadius: "16px",
  padding: "6px",
  background: "var(--arbor-paper-elevated)",
  border: "1px solid var(--arbor-rule)",
  boxShadow: "0 12px 32px color-mix(in srgb, var(--arbor-ink) 12%, transparent)",
});
