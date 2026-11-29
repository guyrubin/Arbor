import React, { useState, useRef, useEffect, useCallback, useId, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { Icon } from "../ui/Icon";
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
export function ChildIdentity({ child, t }: { child: ChildProfile; t: (key: string, vars?: Record<string, string | number>) => string }) {
  const age = formatChildAge(child, t);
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
        style={{ fontSize: "var(--t-sm)", fontWeight: 700, color: "var(--arbor-ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: "4ch", maxWidth: "100%", flex: "0 1 auto" }}
      >
        {child.name}
      </span>
      {age && (
        <span data-age-unit className="max-lg:hidden" style={{ fontSize: "12px", color: "var(--arbor-muted)", whiteSpace: "nowrap", flex: "0 0 auto" }}>
          <span aria-hidden="true">·</span>{" "}
          <span dir="auto" data-identity-age>{age}</span>
        </span>
      )}
    </motion.span>
  );
}

/** One row of the avatar menu: glyph · label, a 44 px target, the inline-end chevron-free row. */
function MenuRow({ icon, label, onClick, row, tone = "ink" }: { icon: string; label: string; onClick: () => void; row: (typeof ACCOUNT_MENU_ROWS)[number]; tone?: "ink" | "muted" }) {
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
        color: tone === "muted" ? "var(--arbor-muted)" : "var(--arbor-ink)",
        minHeight: "44px",
        fontSize: "var(--t-sm)",
        fontWeight: 600,
      }}
    >
      <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "28px", height: "28px", borderRadius: "10px", background: "var(--arbor-paper-deep)", color: "var(--arbor-ink-soft)", flexShrink: 0 }}>
        <Icon name={icon} size={16} />
      </span>
      <span dir="auto" style={{ minWidth: 0, overflowWrap: "anywhere" }}>{label}</span>
    </button>
  );
}

/** The rows of the avatar menu, in the order B-SHELL-35 fixes: the children (switch) · Add a
 *  child · Edit {name}'s details · Reminders · Your plan · Your data · Settings · Sign out (only
 *  when signed in). Exported so the order renders in a static test. */
export const ACCOUNT_MENU_ROWS = ["add", "edit", "reminders", "plan", "data", "settings", "sign-out"] as const;

export function AccountMenuBody({
  profiles,
  activeChild,
  t,
  signedIn,
  onPick,
  onAction,
}: {
  profiles: ChildProfile[];
  activeChild: ChildProfile;
  t: (key: string, vars?: Record<string, string | number>) => string;
  signedIn: boolean;
  onPick: (id: string) => void;
  onAction: (row: (typeof ACCOUNT_MENU_ROWS)[number]) => void;
}) {
  const name = activeChild.name?.trim().split(/\s+/)[0] || activeChild.name;
  const ROW: Record<(typeof ACCOUNT_MENU_ROWS)[number], { icon: string; key: string; vars?: Record<string, string> }> = {
    add: { icon: "add", key: "nav.account.add" },
    edit: { icon: "edit", key: "nav.account.edit", vars: { name } },
    reminders: { icon: "notifications", key: "nav.account.reminders" },
    plan: { icon: "workspace_premium", key: "nav.account.plan" },
    data: { icon: "database", key: "nav.account.data" },
    settings: { icon: "settings", key: "nav.account.settings" },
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
      {ACCOUNT_MENU_ROWS.filter((row) => row !== "sign-out" || signedIn).map((row) => (
        <MenuRow
          key={row}
          row={row}
          icon={ROW[row].icon}
          label={t(ROW[row].key, ROW[row].vars)}
          tone={row === "sign-out" ? "muted" : "ink"}
          onClick={() => onAction(row)}
        />
      ))}
    </div>
  );
}

/**
 * B-SHELL-35 — the avatar menu. The ONE identity chip (picture · name · her own age, once per
 * screen: B-SHELL-38) opens everything personal: the children (switch), Add a child, Edit
 * {name}'s details, Reminders, Your plan, Your data, Settings and Sign out. Built from the old
 * child switcher's popover. At lg and up it is a popover under the sidebar chip; below lg the
 * phone strip's chip opens the same rows as a Sheet. Like SettingsModal, nothing of it is
 * mounted while Kid Mode is open (the module gate, read outside the KidModeProvider).
 *
 * Every row delegates to an existing home — no new data path: switching and adding go through
 * ProfileContext (AddChildModal), editing through ProfileEditDrawer, Reminders is the
 * #/smart-reminders route, and Your plan / Your data / Settings open Shell's one SettingsModal
 * through the settings bus (Your data lands on the data row and opens YourDataSheet there).
 * Sign out is the AuthContext call Settings also makes.
 *
 * RTL: logical properties only; no raw hex.
 */
export default function AccountMenu({ placement }: { placement: "sidebar" | "strip" }) {
  const { profiles, activeChild, setActiveChild } = useProfile();
  const { setActiveTab } = useArbor();
  const { user, signOut, firebaseEnabled } = useAuth();
  const { t } = useLanguage();
  const compact = useCompactSurface();
  const kidLocked = useSyncExternalStore(subscribeKidMode, isKidModeActive, isKidModeActive);
  const fullWidth = placement === "sidebar";
  const [open, setOpen] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const asSheet = compact;
  const menuId = useId();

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
  const onAction = (row: (typeof ACCOUNT_MENU_ROWS)[number]) => {
    close();
    if (row === "add") setShowAdd(true);
    else if (row === "edit") setShowEdit(true);
    else if (row === "reminders") setActiveTab("smart-reminders");
    else if (row === "plan") requestOpenSettings({ focus: "plan" });
    else if (row === "data") requestOpenSettings({ focus: "data" });
    else if (row === "settings") requestOpenSettings();
    else if (row === "sign-out") void signOut();
  };
  const body = (
    <AccountMenuBody
      profiles={profiles}
      activeChild={activeChild}
      t={t}
      signedIn={Boolean(firebaseEnabled && user)}
      onPick={(id) => { setActiveChild(id); close(); }}
      onAction={onAction}
    />
  );

  return (
    <div ref={containerRef} style={fullWidth ? { position: "relative" } : { position: "relative", flex: "0 1 auto", minWidth: 0 }}>
      {/* The identity chip — picture · name · age (B-SHELL-38); the name ellipsizes here and
          reads in full in the menu. */}
      <button
        ref={triggerRef}
        type="button"
        data-testid="account-menu-trigger"
        onClick={() => setOpen((o) => !o)}
        /* Below lg the menu is a Sheet (a dialog); at lg it is a disclosure popover the chip
           controls, not a modal — so it says so instead of claiming a dialog. */
        aria-haspopup={asSheet ? "dialog" : undefined}
        aria-controls={asSheet ? undefined : menuId}
        aria-expanded={open}
        aria-label={t("nav.account.aria", { name: activeChild.name })}
        style={{
          display: fullWidth ? "flex" : "inline-flex",
          width: fullWidth ? "100%" : undefined,
          alignItems: "center",
          gap: "6px",
          padding: "4px 10px",
          borderRadius: "12px",
          background: "var(--arbor-paper-elevated)",
          border: "1px solid var(--arbor-rule)",
          cursor: "pointer",
          color: "var(--arbor-muted)",
          minWidth: "44px",      /* WCAG AA touch target */
          minHeight: "44px",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <Avatar name={activeChild.name} photoURL={childPicture(activeChild).url} size={fullWidth ? 32 : 24} />
        <span data-identity-slot style={{ flex: "1 1 auto", minWidth: "4ch", overflow: "hidden", display: "flex" }}>
          <ChildIdentity child={activeChild} t={t} />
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
 * B-SHELL-42 r3 — the open family list fits its row. B-SHELL-35: the popover is the lg+
 * sidebar's (the phone strip's chip opens the same rows as a Sheet); it hangs from the
 * chip's START edge and spans the chip. The
 * old end-edge anchor (from the old top-right chip) pushed a 200 px list past the
 * screen edge from a narrow chip at the start: off the right edge in Hebrew, the left in
 * English. The max width keeps it inside the 16 px gutters whatever the chip's width.
 * Exported so the layout guard reads the shipped style, not a copy.
 */
export const SWITCHER_LIST_MIN_WIDTH_PX = 200;
export const SWITCHER_LIST_STYLE: React.CSSProperties = Object.freeze({
  position: "absolute",
  top: "calc(100% + 8px)",
  /* logical property: hangs from the chip's start edge under both LTR and RTL */
  insetInlineStart: 0,
  /* B-SHELL-35: as wide as the sidebar chip it hangs from, so it never leaves the sidebar. */
  insetInlineEnd: 0,
  zIndex: 50,
  minWidth: `${SWITCHER_LIST_MIN_WIDTH_PX}px`,
  maxWidth: "calc(100vw - 32px)",
  boxSizing: "border-box",
  borderRadius: "16px",
  padding: "6px",
  background: "var(--arbor-paper-elevated)",
  border: "1px solid var(--arbor-rule)",
  boxShadow: "0 12px 32px color-mix(in srgb, var(--arbor-ink) 12%, transparent)",
});
