import React, { useEffect, useState } from "react";
import ToneSheet, { toneLabel } from "../coach/ToneSheet";
// S1 (surfacing) 4(a): the owner-only Everyday Plans tooling, behind the
// server's visibility flag (never a family's).
import { usePlanVisibility } from "../../lib/plans/usePlanVisibility";
import { planString } from "../../lib/plans/planStrings";
import OwnerTools from "../plans/OwnerTools";
import { Icon } from "../ui/Icon";
import { APP_BUILD } from "../../lib/buildVersion";
import { Modal } from "../ui/Modal";
// MOB-28 / CR-22: below `lg` this dialog is a bottom SHEET, not a centred
// card. Same contract, same dialogStack ownership — only the box moves.
import { Sheet, useCompactSurface } from "../ui/Sheet";
import AdminDashboard from "./AdminDashboard";
import ParentalGatePanel from "./ParentalGatePanel";
import { consumeSettingsFocus, SETTINGS_FOCUS_ANCHOR } from "./settingsBus";
import PauseArborControl from "../trust/PauseArborControl";
import PhoneSettingsSection from "./PhoneSettingsSection";
import { loadPrefs, shownNudgesToday } from "../../growth/jitaiPrefs";
import { NOW_V10_COPY } from "../companion/now10/nowV10Copy";
import { clock24 } from "../companion/now10/dayArcModel";
import DeleteAccountModal from "./DeleteAccountModal";
import YourDataSheet from "./YourDataSheet";
import { AnalyticsOptOutRow } from "../privacy/AnalyticsOptOutRow";
import { PlanPrices } from "../billing/PlanPrices";
import { DEFAULT_CADENCE, offeringGate, type Cadence } from "../billing/paywallModel";
import { plusTitleKey, trialStatusCopy } from "../billing/trialNotice";
import { useNativeOffering } from "../../hooks/useNativePrices";
import { isNativePlatform, nativePlatform } from "../../lib/runtime";
import { LegalLinks } from "../billing/LegalLinks"; // MOB-01: Privacy · Terms · Support in the footer
import { Skeleton } from "../ui/Skeleton";
import { PlanBadge } from "../ui/PlanBadge";
import OfferCodeField from "../referral/OfferCodeField";
import { useLanguage, type AiLang } from "../../context/LanguageContext";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Receipt, ReceiptNoteLine, useReceiptNote } from "../ui/Receipt";
import { useEntitlement } from "../../hooks/useEntitlement";
import { useCheckout } from "../../hooks/useCheckout";
import { T } from "../../lib/tokens";
import { ACCENT_THEMES, getSavedTheme, setTheme, type AccentTheme } from "../../lib/theme";
import { resolveKidTheme, selectableThemes } from "../../lib/kidThemeManifest";
import { BEDTIME_TIMES, validBedtime } from "../../lib/library/readMode";
import { translate, type UiLang } from "../../lib/i18n";
import { fmtDay } from "../../lib/formatDate";
import { DsRoot } from "../../design/primitives";
import { settingsCopy } from "./settingsViewCopy";
import "./settingsV10.css";

/** Lightweight app settings — wired to real app state (app language, trust panels,
 *  notifications, billing, and account). */
export default function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { uiLang, aiLang, setUiLang, setAiLang, t } = useLanguage();
  // V73-V77: the Gentle reminders row shows the reminders' state (the same line
  // Now prints: how many were shown today and when quiet hours start); the
  // controls live only on the Gentle reminders page.
  const reminderState = NOW_V10_COPY[uiLang === "he" ? "he" : "en"].remindersSub(shownNudgesToday().length, clock24(loadPrefs().quietStart * 60));
  const { setActiveTab, pendingMemoryItems, approvedMemoryItems, selectedLens, setSelectedLens, childProfile, updateChild, openPaywall } = useArbor();
  // B-KID-70 (R-5): the active child's Kid Mode look; the row exists only when
  // more than one theme covers every slot the app renders (the lib/theme.ts rule).
  const kidLooks = selectableThemes();
  const kidLook = resolveKidTheme(childProfile?.kidTheme);
  // B-PLAY-21: the ONE tone sheet, opened from section 1 (same store as Ask).
  const [toneOpen, setToneOpen] = useState(false);
  // B-SHELL-13: the "What Arbor remembers" row counts pending + approved facts.
  const memoryCount = (pendingMemoryItems?.length ?? 0) + (approvedMemoryItems?.length ?? 0);
  const { user, signOut, firebaseEnabled } = useAuth();
  const { toast } = useToast();
  // B-STATUS-01: the saved language answers with ONE receipt line in its own row.
  const langReceipt = useReceiptNote();
  // MOB-08: `loading` → skeleton row (never "Free" while unsure); `isFallback`
  // → "couldn't verify — showing last known · Retry" line.
  const { entitlement, loading: entitlementLoading, isFallback: entitlementUnverified, retry: retryEntitlement } = useEntitlement();
  // BD-53: a running trial reads as Plus but is not a subscription — it shows
  // the trial line and the subscribe controls, never "Manage subscription".
  const isTrial = entitlement.source === "trial";
  const trialEnded = entitlement.accessEnded === true;
  const isPaid = entitlement.plan !== "free" && !isTrial;
  const isBeta = isPaid && !entitlement.enforced;
  const coachLimit = entitlement.limits.coachMessagesPerDay;
  // B-GA-12: annual is the accepted initial cadence (DEFAULT_CADENCE, shared
  // with PaywallModal); an explicit tap wins thereafter.
  const [cadence, setCadence] = useState<Cadence>(DEFAULT_CADENCE);
  // B-GROWTH-43: a typed invite code added a month (the answer outlives the field).
  const [codeGranted, setCodeGranted] = useState(false);
  const nativeOffering = useNativeOffering();
  const [adminOpen, setAdminOpen] = useState(false);
  const planVisibility = usePlanVisibility();
  const [deleteOpen, setDeleteOpen] = useState(false);
  // B-CAREPRO-35: Settings › Your data — export / delete child / delete account.
  const [dataOpen, setDataOpen] = useState(false);
  // STORE-2: all checkout/manage/restore actions go through the ONE platform-
  // gated hook — no inline `/api/billing/…` calls in this file (guard-tested).
  const { busy, checkoutError, startCheckout, openPortal, restorePurchases, isNative, receipt: planReceipt, manageNotice } = useCheckout();
  // B-GA-12: on native, no upgrade button without a store price for this cadence;
  // the notice tells loading from a failed/missing offering apart.
  const offer = offeringGate({ isNative: isNativePlatform, status: nativeOffering.status, nativePrices: nativeOffering.prices, plan: "plus", cadence, platform: nativePlatform, t });
  const [accentTheme, setAccentTheme] = useState<AccentTheme>(getSavedTheme);
  const [draftUiLang, setDraftUiLang] = useState<UiLang>(uiLang);
  // LANG-ADV-OVERRIDE: bilingual parents (e.g. Hebrew interface, English clinical
  // guidance) can opt the AI response language away from the app language. When the
  // toggle is off, the AI language follows the app language (the default cascade).
  const [draftAiDifferent, setDraftAiDifferent] = useState<boolean>(aiLang !== uiLang);
  const [draftAiLang, setDraftAiLang] = useState<AiLang>(aiLang);
  const effectiveAiLang: AiLang = draftAiDifferent ? draftAiLang : draftUiLang;
  const languageDirty = draftUiLang !== uiLang || effectiveAiLang !== aiLang;

  useEffect(() => {
    if (open) {
      setDraftUiLang(uiLang);
      setDraftAiDifferent(aiLang !== uiLang);
      setDraftAiLang(aiLang);
    }
  }, [open, uiLang, aiLang]);

  // B-PLAY-06: a caller that opened Settings for one row (Practice's "Set a
  // PIN") lands with that row in view. Two frames: the sheet mounts, then lays out.
  useEffect(() => {
    if (!open) { setDataOpen(false); return; } // a closed Settings never reopens on the sheet
    const focus = consumeSettingsFocus();
    // B-CAREPRO-35: "Export or delete" from any surface opens the sheet itself.
    if (focus === "data") setDataOpen(true);
    if (!focus || typeof window === "undefined") return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        document
          .querySelector(`[data-testid="${SETTINGS_FOCUS_ANCHOR[focus]}"]`)
          ?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [open]);

  // A closed Settings session must never reopen the destructive confirmation.
  useEffect(() => {
    if (!open || !firebaseEnabled || !user) setDeleteOpen(false);
  }, [open, firebaseEnabled, user?.uid]);

  const handleSaveLanguage = () => {
    setUiLang(draftUiLang); // sets uiLang AND aiLang := draftUiLang (whole-app cascade)
    if (effectiveAiLang !== draftUiLang) setAiLang(effectiveAiLang); // override AI only when it should differ
    // OBJ-SHELL-02: `t` is bound to the OUTGOING language for this render, so
    // the confirmation of a switch to Hebrew arrived in English — the one
    // string in the app whose language IS the thing being confirmed. Translated
    // against the incoming language explicitly.
    langReceipt.show({ text: translate(draftUiLang, "set.language.saved") });
  };

  const handleCancelLanguage = () => {
    setDraftUiLang(uiLang);
    setDraftAiDifferent(aiLang !== uiLang);
    setDraftAiLang(aiLang);
  };

  const planLabel = isBeta
    ? t("set.plan.beta")
    : trialEnded
      ? t("set.plan.trialEnded")
      : entitlement.plan === "family"
      ? t("set.plan.family")
      : entitlement.plan === "plus"
        ? t("set.plan.plus")
        : t("set.plan.free");
  const planDesc = isTrial
    ? t("set.plan.trialDesc")
    : trialEnded
      ? t("set.plan.trialEndedDesc")
      : entitlement.plan === "family"
    ? t("set.plan.familyDesc")
    : entitlement.plan === "plus"
      ? t("set.plan.plusDesc")
      : t("set.plan.freeDesc");

  // F-09: explicit-month app-locale date, never the browser's numeric default.
  const fmtDate = (iso?: string | null) => fmtDay(iso, uiLang);
  // The status line under a paid plan: trial / renews / ends / payment issue.
  const statusLine = (() => {
    if ((!isPaid && !isTrial) || isBeta) return null;
    const date = fmtDate(entitlement.currentPeriodEnd);
    if (entitlement.status === "grace_period") return t("set.plan.grace");
    if (entitlement.status === "in_trial") {
      // BD-53 follow-up: "N days left, ends {date}" on every trial day.
      const copy = trialStatusCopy(entitlement.trialEndsAt ?? entitlement.currentPeriodEnd, Date.now(), fmtDate);
      if (copy) return t(copy.key, copy.vars);
    }
    if (entitlement.willRenew === false && date) return t("set.plan.renewOff", { date });
    if (date) return t("set.plan.renews", { date });
    return null;
  })();

  const handleThemeChange = (theme: AccentTheme) => {
    setTheme(theme);
    setAccentTheme(theme);
  };

  const Surface = useCompactSurface() ? Sheet : Modal;
  // The same answer as the Surface pick: a phone composition inside the sheet.
  const compact = useCompactSurface();

  return (
    <>
    <Surface open={open && !deleteOpen} onClose={onClose} title={t("set.title")}>
      {/* v10.1 (N-Settings boards): two columns on a wide screen — how Arbor
          works with you and Kid Mode, then the subscription, your data and the
          account — and one column on a phone in the SAME order. */}
      <DsRoot composition={compact ? "phone" : "desk"} className="ds-settings">
      <p className="set-lead">{settingsCopy(uiLang).lead}</p>
      <div className="set-cols">
      <div className="set-col">
        {/* B-SHELL-13: section 1 is how Arbor works with you — language, AI
            language, reminders (moved here, not duplicated) and what Arbor
            remembers. Order: companion → Kid Mode & PIN → plan → your data →
            account (pinned by settingsOrder.test.ts). */}
        <Section title={t("set.section.companion")} sub={t("set.section.companionSub")}>
        {/* App language */}
        <Row icon={<Icon name="language" size={18} />} title={t("set.language.title")} sub={t("set.language.sub")}>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-1 rounded-xl p-1" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
              {([["en", "EN"], ["he", "עב"]] as const).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setDraftUiLang(k)}
                  aria-pressed={draftUiLang === k}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-lg text-xs font-bold transition"
                  style={draftUiLang === k ? { background: "var(--arbor-clay)", color: T.onAccent } : { color: "var(--arbor-muted)" }}
                >
                  {label}
                </button>
              ))}
            </div>
            {/* V77 (N-Settings): Cancel / Save show only while a language choice waits to be saved. */}
            {languageDirty && <div className="flex items-center gap-2">
              <button
                onClick={handleCancelLanguage}
                disabled={!languageDirty}
                className="text-xs font-bold rounded-xl px-3 min-h-11 disabled:opacity-40"
                style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-muted)", border: "1px solid var(--arbor-rule)" }}
              >
                {t("set.language.cancel")}
              </button>
              <button
                onClick={handleSaveLanguage}
                disabled={!languageDirty}
                className="text-xs font-bold rounded-xl px-3 min-h-11 disabled:opacity-40"
                style={{ background: "var(--arbor-clay)", color: T.onAccent }}
              >
                {t("set.language.save")}
              </button>
            </div>}
          </div>
          <ReceiptNoteLine note={langReceipt.note} testId="settings-language-receipt" size="sm" className="mt-2" />
        </Row>

        {/* LANG-ADV-OVERRIDE: advanced — let the AI answer in a different language than the UI */}
        <Row icon={<Icon name="language" size={18} />} title={t("set.aiLang.title")} sub={t("set.aiLang.sub")}>
          <div className="flex flex-col items-end gap-2">
            {/* R5: the switch measured 42x23. The TRACK stays 44x24 — that is
                the right visual — and the button around it is the 44 px target
                the finger needs. */}
            <button
              onClick={() => setDraftAiDifferent((v) => !v)}
              aria-pressed={draftAiDifferent}
              aria-label={t("set.aiLang.toggle")}
              className="w-11 min-h-11 h-11 flex items-center justify-center relative"
            >
              <span className="w-11 h-6 rounded-full transition block" style={{ background: draftAiDifferent ? "var(--arbor-clay)" : "var(--arbor-rule-strong)" }} />
              <span className={`absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white transition-all ${draftAiDifferent ? "end-[2px]" : "start-[2px]"}`} />
            </button>
            {draftAiDifferent && (
              <div className="flex items-center gap-1 rounded-xl p-1" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
                {([["en", "EN"], ["he", "עב"]] as const).map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => setDraftAiLang(k)}
                    aria-pressed={draftAiLang === k}
                    className="min-h-[44px] min-w-[44px] px-3 rounded-lg text-xs font-bold transition"
                    style={draftAiLang === k ? { background: "var(--arbor-clay)", color: T.onAccent } : { color: "var(--arbor-muted)" }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Row>

        {/* B-PLAY-21: how Arbor talks with you — the same sheet as Ask and Family. */}
        <Row icon={<Icon name="tune" size={18} />} title={t("coach.tone.title")} sub={toneLabel(selectedLens, t)}>
          <button
            onClick={() => setToneOpen(true)}
            className="set-act min-h-11"
            data-testid="settings-tone-row"
            aria-label={t("coach.tone.change")}
          >
            {/* V77 (N-Settings): the short "Change", as the board draws it; the full sentence stays the button's name. */}
            {t("elev.coachcontract.notice.change")}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
          </button>
        </Row>
        <ToneSheet open={toneOpen} onClose={() => setToneOpen(false)} selectedLens={selectedLens} onSelect={setSelectedLens} t={t} />

        {/* AP-052: Accent theme picker — rendered ONLY when there is a real
            choice. It shipped offering three options whose palettes were
            byte-identical after the CR-01 retint. Restoring a second theme to
            ACCENT_THEMES brings this row back automatically. */}
        {ACCENT_THEMES.length > 1 && (
        <Row icon={<Icon name="palette" size={18} />} title={t("set.theme.title")} sub={t("set.theme.sub")}>
          <div className="flex items-center gap-1 rounded-xl p-1" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
            {(ACCENT_THEMES as readonly AccentTheme[]).map((theme) => (
              <button
                key={theme}
                onClick={() => handleThemeChange(theme)}
                aria-pressed={accentTheme === theme}
                className="px-3 min-h-11 rounded-lg text-xs font-bold transition"
                style={accentTheme === theme ? { background: "var(--arbor-clay)", color: T.onAccent } : { color: "var(--arbor-muted)" }}
              >
                {t(`set.theme.${theme}`)}
              </button>
            ))}
          </div>
        </Row>
        )}

        {/* AP-058: Smart Reminders — parent nudge preferences over existing JITAI */}
        <Row icon={<Icon name="notifications" size={18} />} title={t("sr.title")} sub={reminderState}>
          <button
            onClick={() => { onClose(); setActiveTab("smart-reminders"); }}
            className="set-act min-h-11"
            data-testid="settings-open-smart-reminders"
          >
            {/* OBJ-SHELL-07: this row reused `set.data.open` — "Open profile" —
                on the Gentle Reminders row. Its own key, its own sentence. */}
            {t("elev.sr.open")}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
          </button>
        </Row>

        {/* TJB-25 / IA-07 + B-TODAY-13 → v4: Day windows left Now's pill row
            at every width (a setting, not a reading of Now), so this row,
            beside Reminders, is its home; the rhythm line's "See the hours"
            link stays its other door when a PREP or CALM cue shows. Same open
            pattern, its own shipped keys (dw.title / dw.subtitle / dw.cta, EN + HE). */}
        <Row icon={<Icon name="schedule" size={18} />} title={t("dw.title")} sub={t("dw.subtitle")}>
          <button
            onClick={() => { onClose(); setActiveTab("day-windows"); }}
            className="set-act min-h-11"
            data-testid="settings-open-day-windows"
          >
            {t("dw.cta")}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
          </button>
        </Row>

        {/* B-SHELL-13: What Arbor remembers — a plain count of the facts the
            parent has approved plus the ones awaiting their review; opens the
            memory ledger (Profile band 3 once lane-CAREPRO retires memory). */}
        <Row
          icon={<Icon name="psychology" size={18} />}
          title={t("set.memory.title")}
          sub={memoryCount > 0 ? t(memoryCount === 1 ? "set.memory.sub.one" : "set.memory.sub.many", { n: memoryCount }) : t("set.memory.sub.none")}
        >
          <button
            onClick={() => { onClose(); setActiveTab("memory"); }}
            className="set-act min-h-11"
            data-testid="settings-open-memory"
          >
            {t("set.memory.open")}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
          </button>
        </Row>

        {/* Pause Arbor: new suggestions and new things to keep wait. The notebook stays. */}
        <PauseArborControl />

        </Section>

        <Section title={t("set.section.kidModePin")} sub={t("set.section.kidModePinSub")}>
        {/* V77 (N-Settings): the lock leads its section (Parental gate, then the looks and books). */}
        <div className="pt-1" data-testid="settings-pin-row">
          <Row icon={<Icon name="lock" size={18} />} title={t("elev.gate.set.title")} sub={t("elev.gate.set.sub")}>
            <span />
          </Row>
          <ParentalGatePanel />
        </div>

        {/* B-SHELL-01: the AI-rail switch is gone with the rail; Privacy &
            trust is the PIN row only. */}
        {/* STORE-3: parent PIN management — the ONLY setup surface (the kid-mode
            challenge card can no longer mint the PIN). */}
        {kidLooks.length > 1 && childProfile && (
        <div data-testid="settings-kid-look">
        <Row icon={<Icon name="palette" size={18} />} title={t("set.kidLook.title", { name: childProfile.name?.split(" ")[0] ?? "" })} sub={t("set.kidLook.sub")}>
          <div role="radiogroup" aria-label={t("set.kidLook.title", { name: childProfile.name?.split(" ")[0] ?? "" })} className="flex items-center gap-1 rounded-xl p-1" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
            {kidLooks.map((look) => (
              <button
                key={look}
                role="radio"
                aria-checked={kidLook === look}
                onClick={() => { if (kidLook !== look) void updateChild(childProfile.id, { kidTheme: look }); }}
                className="px-3 min-h-11 rounded-lg text-xs font-bold transition"
                style={kidLook === look ? { background: "var(--arbor-clay)", color: T.onAccent } : { color: "var(--arbor-muted)" }}
              >
                {t(`set.kidLook.${look}`)}
              </button>
            ))}
          </div>
        </Row>
        </div>
        )}
        {/* B-BOOK-45: the parent's bedtime — from this time a book opens as the
            bedtime read (night stage, slower voice, a Goodnight ending). */}
        {childProfile && (
        <div data-testid="settings-bedtime">
        <Row icon={<Icon name="bedtime" size={18} />} title={t("set.bedtime.title", { name: childProfile.name?.split(" ")[0] ?? "" })} sub={t("set.bedtime.sub")}>
          <select
            aria-label={t("set.bedtime.title", { name: childProfile.name?.split(" ")[0] ?? "" })}
            value={validBedtime(childProfile.bedtimeFrom) ?? ""}
            onChange={(e) => { const next = validBedtime(e.target.value); if (next !== (validBedtime(childProfile.bedtimeFrom) ?? null)) void updateChild(childProfile.id, { bedtimeFrom: next ?? "" }); }}
            className="min-h-11 rounded-lg px-2 text-xs font-bold"
            style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)", color: "var(--arbor-ink)" }}
          >
            <option value="">{t("set.bedtime.off")}</option>
            {BEDTIME_TIMES.map((time) => <option key={time} value={time}>{time}</option>)}
          </select>
        </Row>
        </div>
        )}
        </Section>

        {/* H32: Settings › On your phone — every phone switch, once (lib/phoneSettings.ts). */}
        <PhoneSettingsSection />

      </div>
      <div className="set-col">
        <Section title={t("set.section.billing")} sub={t("set.section.billingSub")}>
        {/* Plan — read from the real entitlement endpoint (MON-1 / MON-2 billing) */}
        {/* m3-hex-sweep (resolved): the old green-tinted #eef6f1 wash now has a sapphire
            token — --arbor-paper-tinted — so the insight well sits in the 2035 chrome. */}
        <div className="set-plan" data-testid="settings-plan-row">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl flex-shrink-0" style={{ background: T.paperElevated, color: "var(--arbor-clay-deep)" }}><Icon name="auto_awesome" size={18} /></span>
              <div className="min-w-0">
                {entitlementLoading ? (
                  /* MOB-08: skeleton while the entitlement is unresolved — a Plus
                     parent must never read "Your plan: Free" during the fetch. */
                  <div role="status" aria-label={t("elev.storeshell.plan.verifying")} data-testid="plan-loading" className="space-y-1.5">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-52" />
                  </div>
                ) : entitlementUnverified ? (
                  /* MOB-07: the fetch FINISHED and failed. The fallback plan is
                     "free", and printing it here reads as a verdict on a parent
                     who may have paid ninety seconds ago. Name the state
                     instead; the line below carries the reason and the Retry. */
                  <p className="font-bold" data-testid="plan-unknown" style={{ color: "var(--arbor-ink)" }}>
                    {t("elev.storeshell.plan.verifying")}
                  </p>
                ) : (
                  <>
                    <p className="font-bold flex items-center gap-2 flex-wrap" style={{ color: "var(--arbor-ink)" }}>
                      {t("set.plan.your", { plan: planLabel })}
                      {/* 3.6 — the plan chip on the plan row itself (paid plans only). */}
                      {entitlement.plan === "plus" && <PlanBadge plan="plus" />}
                      {entitlement.plan === "family" && <PlanBadge plan="family" />}
                    </p>
                    <p className="text-xs" style={{ color: "var(--arbor-muted)" }}>{planDesc}</p>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* MOB-08: the server could not be asked — say so, and offer Retry
              instead of silently showing Free + upgrade CTAs. */}
          {!entitlementLoading && entitlementUnverified && (
            <p className="text-xs mt-2 flex flex-wrap items-center gap-2" data-testid="plan-unverified" style={{ color: "var(--arbor-peach-ink)" }}>
              <span>{t("elev.storeshell.plan.unverified")}</span>
              <button type="button" onClick={() => void retryEntitlement()} className="font-bold underline underline-offset-2 min-h-[44px]" style={{ color: "var(--arbor-clay-deep)" }}>
                {t("elev.storeshell.plan.retry")}
              </button>
            </p>
          )}

          {/* Paid: show renewal/trial status + manage */}
          {isPaid && !isBeta && (
            <>
              {statusLine && (
                <p className="text-xs mt-2" style={{ color: entitlement.status === "grace_period" ? "var(--arbor-pink-ink)" : "var(--arbor-muted)" }}>
                  {statusLine}
                </p>
              )}
              {/* Named only for a store a parent manages elsewhere; a web
                  purchase is managed right here (never "Billed via stripe"). */}
              {(entitlement.provider === "app_store" || entitlement.provider === "play_store") && (
                <p className="text-xs mt-1" style={{ color: "var(--arbor-muted)" }}>
                  {t("set.plan.viaStore", { provider: t(`set.plan.store.${entitlement.provider}`) })}
                </p>
              )}
              <button onClick={() => void openPortal()} disabled={busy} className="set-act set-primary mt-2.5 min-h-11 disabled:opacity-50">
                {t("set.plan.manage")}
              </button>
              {/* B-STATUS-01: where to manage it instead — the Plan row says so. */}
              {manageNotice && <Receipt icon="info" size="sm" testId="plan-manage-notice" className="mt-2">{t(manageNotice)}</Receipt>}
            </>
          )}

          {/* Free: usage + cadence toggle + upgrade to Plus / Family.
              MOB-07/MOB-08: only when the plan is actually KNOWN to be free.
              Selling an upgrade to somebody whose just-completed checkout has
              not been confirmed yet is the worst moment in the product to get
              wrong — and the usage counter under it is fallback data too. */}
          {isTrial && statusLine && (
            <p className="text-xs mt-2" data-testid="plan-trial-ends" style={{ color: "var(--arbor-muted)" }}>{statusLine}</p>
          )}
          {!isPaid && !entitlementUnverified && (
            <>
              {/* H12: the plans are in Settings whenever the parent wants them — the "What Arbor Plus adds" sheet. */}
              <button type="button" data-testid="plan-see-plus" onClick={() => openPaywall("plus_moment", "plus")}
                className="mt-2 inline-flex items-center gap-1 min-h-11 text-xs font-bold underline-offset-2 hover:underline" style={{ color: "var(--arbor-clay)" }}>
                {t("elev.plusMoment.sheet.open")}
              </button>
              {coachLimit !== null && !isTrial && !trialEnded && typeof entitlement.usage.coachMessagesToday === "number" && (
                <p className="text-xs mt-2" style={{ color: "var(--arbor-muted)" }}>
                  {t("set.plan.coachToday", { used: entitlement.usage.coachMessagesToday, limit: coachLimit })}
                </p>
              )}
              <div className="mt-3 space-y-3 text-xs leading-relaxed">
                <div><p className="font-bold">{t("elev.plan.freeTitle")}</p>
                  <ul className="list-disc ps-4" style={{ color: "var(--arbor-muted)" }}>
                    {["free.1", "free.2", "free.3"].map(key => <li key={key}>{t(`elev.plan.${key}`)}</li>)}
                  </ul>
                </div>
                <div><p className="font-bold">{t(`elev.plan.${plusTitleKey(entitlement)}`)}</p>
                  <ul className="list-disc ps-4" style={{ color: "var(--arbor-muted)" }}>
                    {["plus.1", "plus.2", "plus.3", "plus.4"].map(key => <li key={key}>{t(`elev.plan.${key}`)}</li>)}
                  </ul>
                </div>
                <p className="font-semibold">{t("elev.storeshell.pw.billingChoice")}</p>
              </div>
              <div className="flex items-center gap-1 rounded-xl p-1 mt-3 w-fit" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
                {/* H12: yearly first (and preselected, DEFAULT_CADENCE), then monthly. */}
                {(["annual", "monthly"] as const).map((c) => (
                  <button key={c} type="button" aria-pressed={cadence === c} disabled={busy} onClick={() => setCadence(c)} className="px-3 min-h-11 rounded-lg text-xs font-bold transition"
                    style={cadence === c ? { background: "var(--arbor-clay)", color: T.onAccent } : { color: "var(--arbor-muted)" }}>
                    {t(c === "monthly" ? "set.plan.monthly" : "set.plan.annual")}
                  </button>
                ))}
              </div>
              {/* CARE-5: the real price, in the parent's language, BEFORE any redirect. */}
              <div className="mt-2.5">
                <PlanPrices cadence={cadence} plans={["plus"]} />
                {offer.notice && (
                  <p data-testid="offering-notice" className="text-xs mt-1" style={{ color: "var(--arbor-muted)" }}>{offer.notice}</p>
                )}
              </div>
              {/* 3.6 — each upgrade row carries its plan badge, so what's paid is
                  labeled BEFORE any tap toward checkout. */}
              <div className="flex flex-wrap items-center gap-2 mt-2.5">
                <span className="inline-flex items-center gap-1.5">
                  <button onClick={() => void startCheckout("plus", cadence, "settings")} disabled={busy || offer.blocked} className="inline-flex items-center gap-1.5 text-xs font-bold rounded-xl px-3 min-h-11 disabled:opacity-50" style={{ background: "var(--arbor-clay)", color: T.onAccent }}>
                    {busy ? t("elev.storeshell.pw.opening") : t("elev.storeshell.pw.continuePayment")}
                  </button>
                  <PlanBadge plan="plus" />
                </span>
              </div>
              {checkoutError && <p role="alert" className="text-xs mt-2">{t(checkoutError)}</p>}
              <p className="text-xs mt-2" style={{ color: "var(--arbor-muted)" }}>{t("elev.storeshell.pw.disclosure", {
                period: t(cadence === "monthly" ? "elev.storeshell.pw.period.month" : "elev.storeshell.pw.period.year"),
                store: t(`elev.storeshell.store.${isNative ? nativePlatform : "web"}`),
              })}</p>
            </>
          )}

          {/* STORE-2: Apple-required Restore Purchases — native builds ONLY
              (StoreKit/Play re-links past purchases to this account). */}
          {/* B-STATUS-01: a purchase or restore made here answers in this row. */}
          <ReceiptNoteLine note={planReceipt} testId="plan-receipt" size="sm" className="mt-2" />
          {isNative && (
            <button onClick={() => void restorePurchases()} disabled={busy} className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold rounded-xl px-3 min-h-11 disabled:opacity-50" style={{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink)", border: "1px solid var(--arbor-rule)" }}>
              {t("set.plan.restore")}
            </button>
          )}

          {/* B-GROWTH-43: a code given aloud or on paper is typed here, inside the
              Plan card; one invite per family (server/referral.ts). Not for a
              paying family: a comp month never overrides a paid record, so a
              code would spend their one invite on nothing. */}
          {!isPaid && !entitlementLoading && !entitlementUnverified && !codeGranted && (
            <OfferCodeField onGranted={() => { setCodeGranted(true); void retryEntitlement(); }} />
          )}
          {/* The month was added: the plan reloads (and the field leaves with
              the free plan), so the answer is held here, not in the field. */}
          {codeGranted && (
            <p role="status" className="text-xs mt-3" style={{ color: "var(--arbor-ink)" }} data-testid="offer-code-granted">
              {t("set.referral.code.granted")}
            </p>
          )}
        </div>

        {/* mk-p0-2 referral loop → B-SHELL-29: the invite card moved to the
            bottom of the weekly letter (components/tabs/WeeklyTab.tsx), its
            one visible place in parent mode. */}
        </Section>

        <Section title={t("set.section.childData")} sub={t("set.section.childDataSub")}>

        {/* B-CAREPRO-35: Your data — ONE tap opens the one home for export,
            child deletion (with its receipt) and account deletion. It used to
            open #/profile, not the controls. B-CAREPRO-24: the anchor the
            "Export or delete" links scroll to. */}
        <div data-testid="settings-data-row">
        <Row icon={<Icon name="verified_user" size={18} />} title={t("elev.yourData.row.title")} sub={t("elev.yourData.row.sub")}>
          <button onClick={() => setDataOpen(true)} data-testid="settings-open-your-data" aria-haspopup="dialog" className="set-act min-h-11">
            {t("elev.yourData.row.open")}
          </button>
        </Row>
        </div>
        {/* AP-060: The Science — source-transparency page (static editorial, no child data) */}
        <Row icon={<Icon name="science" size={18} />} title={t("sci.settings.title")} sub={t("sci.settings.sub")}>
          <button
            onClick={() => { onClose(); setActiveTab("science"); }}
            className="set-act min-h-11"
            data-testid="settings-open-science"
          >
            {t("sci.settings.open")}<Icon name="chevron_right" size={16} className="rtl:-scale-x-100" />
          </button>
        </Row>

        {/* B-DATA-05: the analytics opt-out sits under the child-data row. */}
        <AnalyticsOptOutRow />
        {/* MOB-20: Settings had no version and no way to reach a human — the
            two things a parent needs when something is wrong and they are
            about to write to us. `hello@arbor.app` is the address the app
            gave on its sign-in screen until B-RESID-05 retired that line; this
            row is now its one home (public/support.html names
            support@arbor.family; which is canonical is an owner decision).
            B-INF-05: the build is the
            7-char commit SHA stamped by vite (`lib/buildVersion.ts`), "dev" locally. */}
        <Row icon={<Icon name="info" size={18} />} title={t("elev.accountSettings.about.title")} sub={t("elev.accountSettings.about.sub", { version: APP_BUILD })}>
          <a
            href="mailto:hello@arbor.app"
            data-testid="settings-support-link"
            className="set-act min-h-11"
          >
            {t("elev.accountSettings.about.contact")}
          </a>
        </Row>

        </Section>

        {/* P0.2 (SET-ADMIN): operator-only tools isolated in their own section */}
        {entitlement.isAdmin && (
          <Section title={t("set.section.admin")} sub={t("set.section.adminSub")}>
            {/* ADM-1: founder-only single-pane dashboard (users, paying, token spend) */}
            <Row icon={<Icon name="bar_chart" size={18} />} title={t("set.admin.founder.title")} sub={t("set.admin.founder.sub")}>
              <button onClick={() => setAdminOpen(true)} className="text-xs font-bold rounded-xl px-3 min-h-11" style={{ background: "var(--arbor-clay)", color: T.onAccent }}>
                {t("set.admin.open")}
              </button>
            </Row>
            {/* P0-5: attribution + UTM funnel dashboard (operator-only) */}
            <Row icon={<Icon name="bar_chart" size={18} />} title={t("set.admin.attribution.title")} sub={t("set.admin.attribution.sub")}>
              <button onClick={() => { onClose(); setActiveTab("attribution"); }} className="text-xs font-bold rounded-xl px-3 min-h-11" style={{ background: "var(--arbor-clay)", color: T.onAccent }}>
                {t("set.admin.open")}
              </button>
            </Row>
          </Section>
        )}

        {/* S1 4(a): Owner tools — the Everyday Plans plate painter, gated by the
            SAME server flag as before (GET /api/plans/visibility `admin`); it
            left the parent's journal grid so no family surface shows a plate. */}
        {planVisibility?.admin === true && (
          <Section title={planString("owner.title", uiLang === "he" ? "he" : "en")} sub={planString("owner.sub", uiLang === "he" ? "he" : "en")}>
            <OwnerTools lang={uiLang === "he" ? "he" : "en"} />
          </Section>
        )}

        {firebaseEnabled && user && (
          <Section title={t("elev.accountSettings.title")} sub={t("elev.accountSettings.sub")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate" style={{ color: "var(--arbor-ink)" }}>{user.displayName || t("set.signedIn")}</p>
                {user.email && <p className="text-xs truncate" style={{ color: "var(--arbor-muted)" }}>{user.email}</p>}
              </div>
              <button onClick={() => void signOut()} className="set-act min-h-[44px]">
                <Icon name="logout" size={16} /> {t("set.signOut")}
              </button>
            </div>
            {/* STORE-4: full account deletion (Apple 5.1.1(v) / Play / GDPR
                Art. 17) — quiet entry, heavy type-to-confirm inside the modal. */}
            <button type="button" onClick={() => setDeleteOpen(true)} aria-haspopup="dialog" className="set-danger min-h-[44px]">
              {t("set.acctDel.open")}
            </button>
          </Section>
        )}

        {/* MOB-01: Privacy · Terms · Support — reachable in-app (Apple 5.1.1(i),
            Play Data Safety), next to the account controls. */}
        <div className="set-legal">
          <LegalLinks />
        </div>
      </div>
      </div>
      </DsRoot>
    </Surface>
    {entitlement.isAdmin && <AdminDashboard open={adminOpen} onClose={() => setAdminOpen(false)} />}
    <DeleteAccountModal open={open && deleteOpen && firebaseEnabled && Boolean(user)} onClose={() => setDeleteOpen(false)} />
    <YourDataSheet
      open={open && dataOpen}
      onClose={() => setDataOpen(false)}
      onDeleteAccount={firebaseEnabled && user ? () => setDeleteOpen(true) : undefined}
    />
    </>
  );
}

/** v10: one group of Settings — a white tile, its name in the display face and one line under it. */
function Section({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="vt set-sec">
      <div className="set-sec-head">
        <h3 className="set-sec-title">{title}</h3>
        <p className="set-sec-sub">{sub}</p>
      </div>
      {children}
    </section>
  );
}

/** v10: one setting — its glyph chip, its name and state, and its control at the end. */
function Row({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <span className="gi set-gi" aria-hidden="true">{icon}</span>
      <div className="set-row-text">
        <p className="set-row-title">{title}</p>
        <p className="set-row-sub">{sub}</p>
      </div>
      <div className="set-row-act">{children}</div>
    </div>
  );
}
