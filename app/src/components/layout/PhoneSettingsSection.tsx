/**
 * H32 — Settings › On your phone (CAP-Device, A-Phone, B-Phone, AB-Phone).
 *
 * Every phone switch lives here, once: Arbor's voice (with the provider
 * notice), translation, the family's own calendar, phone alerts (H29), the
 * lock-screen bedtime card (H27), widgets (H28), share to Arbor (H26), the
 * voice assistant (H30) and offline (H31). They read and write ONE store,
 * lib/phoneSettings.ts; every other surface only reads it. Health and watch
 * are honest "not on this phone yet" rows with no switch.
 *
 * D2 (1 Dec): the lock-screen card and widgets are off by default and show no
 * child's name unless the parent turns the name on (a second switch that
 * appears only while the surface is on).
 *
 * Never overclaim (CAPS-01/02/04/07): a switch renders only where something
 * stands behind it.
 *  - Lock screen and widgets need the ArborPhone plugin (lib/phoneSurfaces
 *    phoneSurfacesAvailable): Android ships it, the iOS targets are not built,
 *    so everywhere else the row says "In the Arbor app for Android".
 *  - iOS shares require an embedded extension and its private container.
 *    Safari and binaries without that channel have no switch.
 *  - Phone alerts: in a store app (lib/push pushSupport "native-pending")
 *    nothing can arrive yet, so the row says it comes with the next update.
 *  - Health, watch and car listening are "not on this phone yet" rows.
 *
 * Layout: the v10.1 Settings group (.set-sec, .set-row) with small group
 * labels; one outlined action per row and no filled button.
 */
import React, { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { iosShareAvailable } from "../../lib/iosShare";
import { useLanguage } from "../../context/LanguageContext";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { ReceiptNoteLine, useReceiptNote } from "../ui/Receipt";
import { isolate } from "../../lib/bidi";
import { ARBOR_VOICES, type ArborVoice } from "../../lib/arborVoices";
import { setPhoneSetting, type CalendarKind, type PhoneSettings } from "../../lib/phoneSettings";
import { usePhoneSettings } from "../../lib/usePhoneSettings";
import { loadPrefs } from "../../growth/jitaiPrefs";
import { speakText, stopVoice } from "../../lib/voice";
import { isNativePlatform, nativePlatform } from "../../lib/runtime";
import { phoneSurfacesAvailable } from "../../lib/phoneSurfaces";
import { pushSupport, type PushSupport } from "../../lib/push";
import { calendarLinkActive, googleCalendarUrl, makeCalendarLink, stopCalendarLink, updateCalendarLink, webcalUrl } from "../../lib/calendarLink";
import { buildFamilyCalendar, calendarEventCount } from "../../lib/calendarFeed";
import { defaultIcsEgressDeps, saveIcsFile } from "../../lib/careTrack";
import { dayKey } from "../../lib/familyPlan/model";
import { useFamilyPlanDates } from "../../hooks/useFamilyPlan";
import { phoneSettingsCopy } from "./phoneSettingsCopy";

const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** A switch: 44 px target around the 44 × 24 track (the Settings pattern). */
function Switch({ on, label, onChange, testId, describedBy }: { on: boolean; label: string; onChange: (next: boolean) => void; testId: string; describedBy?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      {...(describedBy ? { "aria-describedby": describedBy } : {})}
      onClick={() => onChange(!on)}
      data-testid={testId}
      className="w-11 min-h-11 h-11 flex items-center justify-center relative flex-shrink-0"
    >
      <span className="w-11 h-6 rounded-full transition block motion-reduce:transition-none" style={{ background: on ? "var(--arbor-clay)" : "var(--set-switch-off, var(--arbor-rule-strong))" }} />
      <span className={`absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white transition-all motion-reduce:transition-none ${on ? "end-[2px]" : "start-[2px]"}`} />
    </button>
  );
}

function Row({ icon, title, sub, children, testId, subId }: { icon: string; title: string; sub: string; children?: React.ReactNode; testId: string; subId?: string }) {
  return (
    <div className="set-row" data-testid={testId}>
      <span className="gi set-gi" aria-hidden="true"><Icon name={icon} size={18} /></span>
      <div className="set-row-text">
        <p className="set-row-title">{title}</p>
        <p className="set-row-sub" id={subId}>{sub}</p>
      </div>
      {children !== undefined && <div className="set-row-act">{children}</div>}
    </div>
  );
}

/** A sub-switch under a row (the D2 name choice, a calendar kind). */
function SubSwitch({ label, note, on, onChange, testId }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void; testId: string }) {
  const id = useId();
  return (
    <div className="set-sub-row" data-on={on}>
      <span className="min-w-0">
        <span className="set-sub-label">{label}</span>
        {note && <span className="set-sub-note" id={id}>{note}</span>}
      </span>
      <Switch on={on} label={label} onChange={onChange} testId={testId} {...(note ? { describedBy: id } : {})} />
    </div>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return <p className="set-group-label">{children}</p>;
}

/** An iPhone or iPad: the iOS store app, or Safari on one (no Web Share Target there either). */
export function onIosDevice(platform: string = nativePlatform): boolean {
  if (platform === "ios") return true;
  if (platform !== "web" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

export interface PhoneSettingsProps {
  /** A store app (Capacitor native shell). */
  native?: boolean;
  /** The ArborPhone plugin is in this binary (lock screen and widgets can draw). */
  surfaces?: boolean;
  /** An iPhone or iPad, including Safari. */
  ios?: boolean;
  /** Whether this device can receive phone alerts (lib/push). */
  push?: PushSupport;
}

export default function PhoneSettingsSection({ native = isNativePlatform, surfaces, ios, push }: PhoneSettingsProps) {
  const canDraw = surfaces ?? phoneSurfacesAvailable();
  const iphone = ios ?? onIosDevice();
  const alertsPending = (push ?? pushSupport()) === "native-pending";
  const { uiLang } = useLanguage();
  const lang: "en" | "he" = uiLang === "he" ? "he" : "en";
  const c = phoneSettingsCopy(lang);
  const s = usePhoneSettings();
  const { childProfile } = useArbor();
  const { user } = useAuth();
  const first = childProfile?.name?.split(" ")[0]?.trim() ?? "";
  const name = first ? isolate(first, lang) : "";
  const voiceReceipt = useReceiptNote();
  const calReceipt = useReceiptNote();
  const quiet = (() => { const p = loadPrefs(); return `${pad(p.quietStart)}–${pad(p.quietEnd)}`; })();

  const set = <K extends keyof PhoneSettings>(key: K, value: Parameters<typeof setPhoneSetting<K>>[1]) => { setPhoneSetting(key, value); };

  /* ── voice ── */
  const chooseVoice = (v: ArborVoice) => {
    if (v === s.voice) return;
    set("voice", v);
    voiceReceipt.show({ text: c.voice.saved(c.voice.short[v]) });
  };
  const hear = () => { stopVoice(); speakText(c.voice.sample, {}, lang); };

  /* ── calendar ── */
  const [linkActive, setLinkActive] = useState<boolean | null>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    // A link shown to one account never stays on screen for the next one.
    setLinkUrl(null);
    calendarLinkActive().then((a) => { if (live) setLinkActive(a); }, () => { if (live) setLinkActive(false); });
    return () => { live = false; };
  }, [user?.uid]);
  // A live link follows every change made here (kinds, names, language).
  const firstSync = useRef(true);
  useEffect(() => {
    if (firstSync.current) { firstSync.current = false; return; }
    if (linkActive) void updateCalendarLink(s.calendar, lang).catch(() => calReceipt.show({ text: c.calendar.failed }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(s.calendar), lang]);
  const anyKind = s.calendar.kinds.familyPlan || s.calendar.kinds.care || s.calendar.kinds.routines;
  const makeLink = async () => {
    setBusy(true);
    try {
      const url = await makeCalendarLink(s.calendar, lang);
      setLinkUrl(url);
      setLinkActive(true);
    } catch {
      calReceipt.show({ text: c.calendar.failed });
    } finally {
      setBusy(false);
    }
  };
  const stopLink = async () => {
    setBusy(true);
    try {
      await stopCalendarLink();
      setLinkUrl(null);
      setLinkActive(false);
      calReceipt.show({ text: c.calendar.stopped });
    } catch {
      calReceipt.show({ text: c.calendar.failed });
    } finally {
      setBusy(false);
    }
  };
  const copyLink = async () => {
    if (!linkUrl) return;
    try {
      await navigator.clipboard.writeText(linkUrl);
      calReceipt.show({ text: c.calendar.copied });
    } catch {
      calReceipt.show({ text: c.calendar.failed });
    }
  };
  const kind = (k: CalendarKind, on: boolean) => set("calendar", { kinds: { ...s.calendar.kinds, [k]: on } });

  const appOnly = (testId: string, text: string = c.appOnly) => <span className="set-app-only" data-testid={testId}>{text}</span>;

  return (
    <section className="vt set-sec set-phone" data-testid="settings-phone" aria-labelledby="set-phone-title">
      <div className="set-sec-head">
        <h3 className="set-sec-title" id="set-phone-title">{c.title}</h3>
        <p className="set-sec-sub">{c.sub}</p>
      </div>

      <GroupLabel>{c.group.voice}</GroupLabel>
      <Row icon="record_voice_over" title={c.voice.title} sub={c.voice.sub(c.voice.short[s.voice])} testId="settings-phone-voice">
        <button type="button" className="set-act min-h-11" onClick={hear} data-testid="settings-phone-voice-hear">
          <Icon name="volume_up" size={16} /> {c.voice.hear}
        </button>
      </Row>
      <div className="set-voices" role="radiogroup" aria-label={c.voice.title}>
        {ARBOR_VOICES.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={s.voice === v}
            onClick={() => chooseVoice(v)}
            className="set-voice min-h-11"
            data-testid={`settings-phone-voice-${v}`}
          >
            {s.voice === v && <Icon name="check" size={16} />}
            <span>{c.voice.names[v]}</span>
          </button>
        ))}
      </div>
      <p className="set-notice" data-testid="settings-phone-voice-notice">{c.voice.notice}</p>
      <ReceiptNoteLine note={voiceReceipt.note} testId="settings-phone-voice-receipt" size="sm" />
      <Row icon="translate" title={c.translation.title} sub={c.translation.sub} testId="settings-phone-translation">
        <Switch on={s.translation} label={c.translation.title} onChange={(v) => set("translation", v)} testId="settings-phone-translation-switch" />
      </Row>

      <GroupLabel>{c.group.calendar}</GroupLabel>
      <Row icon="calendar_month" title={c.calendar.title} sub={c.calendar.sub} testId="settings-phone-calendar" />
      {/* Polish 2 Dec (CAP-Device §3): "What goes to your calendar" — one soft well, each kind
          a white pill with its switch at the end; the read-only note closes it. */}
      <div className="set-subs set-cal-card" role="group" aria-labelledby="settings-phone-cal-goes" data-testid="settings-phone-cal-card">
        <p className="set-cal-head" id="settings-phone-cal-goes"><Icon name="calendar_month" size={18} />{c.calendar.goes}</p>
        <SubSwitch label={c.calendar.plan} on={s.calendar.kinds.familyPlan} onChange={(v) => kind("familyPlan", v)} testId="settings-phone-cal-plan" />
        <SubSwitch label={c.calendar.care} on={s.calendar.kinds.care} onChange={(v) => kind("care", v)} testId="settings-phone-cal-care" />
        <SubSwitch label={c.calendar.routines} note={c.calendar.routinesNote} on={s.calendar.kinds.routines} onChange={(v) => kind("routines", v)} testId="settings-phone-cal-routines" />
        <SubSwitch label={name ? c.calendar.names(name) : c.calendar.namesGeneric} note={c.calendar.namesNote} on={s.calendar.showChildName} onChange={(v) => set("calendar", { showChildName: v })} testId="settings-phone-cal-names" />
        <div className="set-cal-acts">
          {linkUrl ? (
            <>
              <a className="set-act min-h-11" href={googleCalendarUrl(linkUrl)} target="_blank" rel="noreferrer noopener" data-testid="settings-phone-cal-google">{c.calendar.google}<Icon name="open_in_new" size={16} /></a>
              <a className="set-act min-h-11" href={webcalUrl(linkUrl)} data-testid="settings-phone-cal-apple">{c.calendar.apple}</a>
              <button type="button" className="set-act min-h-11" onClick={() => void copyLink()} data-testid="settings-phone-cal-copy"><Icon name="content_copy" size={16} /> {c.calendar.copy}</button>
            </>
          ) : (
            <button type="button" className="set-act min-h-11" disabled={busy || !anyKind} onClick={() => void makeLink()} data-testid="settings-phone-cal-subscribe">
              <Icon name="link" size={16} /> {busy ? c.calendar.making : linkActive ? c.calendar.renew : c.calendar.subscribe}
            </button>
          )}
          {linkActive && <button type="button" className="set-danger min-h-11" disabled={busy} onClick={() => void stopLink()} data-testid="settings-phone-cal-stop">{c.calendar.stop}</button>}
        </div>
        {linkActive && <p className="set-sub-note" role="status">{linkUrl ? c.calendar.active : c.calendar.activeNoUrl} {c.calendar.privateNote}</p>}
        {childProfile && <CalendarFile childId={childProfile.id} childName={first} bedtimeFrom={childProfile.bedtimeFrom} choice={s.calendar} lang={lang} onDone={(text) => calReceipt.show({ text })} disabled={!anyKind} />}
        <ReceiptNoteLine note={calReceipt.note} testId="settings-phone-cal-receipt" size="sm" />
      </div>

      <GroupLabel>{c.group.outside}</GroupLabel>
      <Row icon="notifications" title={c.alerts.title} sub={alertsPending ? c.alerts.nativeSub : c.alerts.sub(quiet)} testId="settings-phone-alerts">
        {alertsPending
          ? appOnly("settings-phone-alerts-pending", c.alerts.nativeLabel)
          : <Switch on={s.alerts.on} label={c.alerts.title} onChange={(v) => set("alerts", { on: v })} testId="settings-phone-alerts-switch" />}
      </Row>
      <Row icon="bedtime" title={c.lockScreen.title} sub={c.lockScreen.sub} testId="settings-phone-lockscreen">
        {canDraw ? <Switch on={s.lockScreen.on} label={c.lockScreen.title} onChange={(v) => set("lockScreen", { on: v })} testId="settings-phone-lockscreen-switch" /> : appOnly("settings-phone-lockscreen-app-only")}
      </Row>
      {canDraw && s.lockScreen.on && (
        <div className="set-subs">
          <SubSwitch label={name ? c.lockScreen.names(name) : c.lockScreen.namesGeneric} note={c.lockScreen.namesNote} on={s.lockScreen.showChildName} onChange={(v) => set("lockScreen", { showChildName: v })} testId="settings-phone-lockscreen-names" />
        </div>
      )}
      <Row icon="dashboard" title={c.widgets.title} sub={c.widgets.sub} testId="settings-phone-widgets">
        {canDraw ? <Switch on={s.widgets.on} label={c.widgets.title} onChange={(v) => set("widgets", { on: v })} testId="settings-phone-widgets-switch" /> : appOnly("settings-phone-widgets-app-only")}
      </Row>
      {canDraw && s.widgets.on && (
        <div className="set-subs">
          <SubSwitch label={name ? c.widgets.names(name) : c.widgets.namesGeneric} note={c.widgets.namesNote} on={s.widgets.showChildName} onChange={(v) => set("widgets", { showChildName: v })} testId="settings-phone-widgets-names" />
        </div>
      )}
      <Row icon="ios_share" title={c.share.title} sub={c.share.sub} testId="settings-phone-share">
        {iphone && !(native && iosShareAvailable())
          ? appOnly("settings-phone-share-not-yet", c.share.notOnIphone)
          : <Switch on={s.share.on} label={c.share.title} onChange={(v) => set("share", { on: v })} testId="settings-phone-share-switch" />}
      </Row>
      <Row icon="mic" title={c.voiceAssistant.title} sub={c.voiceAssistant.sub} testId="settings-phone-assistant">
        {native ? <Switch on={s.voiceAssistant.on} label={c.voiceAssistant.title} onChange={(v) => set("voiceAssistant", { on: v })} testId="settings-phone-assistant-switch" /> : appOnly("settings-phone-assistant-app-only", c.appOnlyBoth)}
      </Row>
      <Row icon="cloud_off" title={c.offline.title} sub={c.offline.sub} testId="settings-phone-offline">
        <Switch on={s.offline.on} label={c.offline.title} onChange={(v) => set("offline", { on: v })} testId="settings-phone-offline-switch" />
      </Row>

      <GroupLabel>{c.group.notYet}</GroupLabel>
      <Row icon="favorite" title={c.health.title} sub={c.health.sub} testId="settings-phone-health" />
      <Row icon="watch" title={c.watch.title} sub={c.watch.sub} testId="settings-phone-watch" />
      <Row icon="directions_car" title={c.car.title} sub={c.car.sub} testId="settings-phone-car" />
    </section>
  );
}

/** The one-off calendar file for the active child (the same builder as the link). */
function CalendarFile({ childId, childName, bedtimeFrom, choice, lang, onDone, disabled }: {
  childId: string; childName: string; bedtimeFrom?: string; choice: PhoneSettings["calendar"]; lang: "en" | "he"; onDone: (text: string) => void; disabled: boolean;
}) {
  const c = phoneSettingsCopy(lang).calendar;
  const plan = useFamilyPlanDates(childId);
  const save = async () => {
    const today = dayKey(new Date());
    const children = [{ id: childId, name: childName, ...(bedtimeFrom ? { bedtimeFrom } : {}), dates: plan.all }];
    if (!calendarEventCount(children, choice, today)) { onDone(c.fileNone); return; }
    const content = buildFamilyCalendar(children, choice, { nowMs: Date.now(), today, lang, whoOf: (d) => (d.holder?.email ?? "").split("@")[0] });
    const channel = await saveIcsFile({ filename: "family-calendar.ics", mime: "text/calendar;charset=utf-8", content }, defaultIcsEgressDeps());
    onDone(channel === "unavailable" ? c.failed : c.fileSaved);
  };
  return (
    <button type="button" className="set-link min-h-11" disabled={disabled} onClick={() => void save()} data-testid="settings-phone-cal-file">
      <Icon name="event" size={16} /> {c.file}
    </button>
  );
}
