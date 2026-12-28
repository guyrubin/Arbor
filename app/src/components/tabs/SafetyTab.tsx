import { fmtDayV10 } from "../../lib/formatDate";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Icon } from "../ui/Icon";
import { Skeleton } from "../ui/Skeleton";
import "./safety.css";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import { track } from "../../lib/analytics";
import {
  FIND_A_HELPLINE_URL,
  HELPLINE_DIRECTORY,
  HELPLINE_EXPANDED_GROUPS,
  helplineOrderFor,
  dangerLineFor,
  HELPLINES_REVIEWED_ON,
  type HelplineRegion,
} from "../../safety/escalation";
import { loadAttribution } from "../../lib/attribution";
// v10.1 (N-Safety-D/M): the lightest touch. The design system's root and its
// display title; the page, its paths and its numbers stay production's own
// (B-GA-04 is re-verifying the helplines; nothing here adds or changes one).
import { useComposition } from "../../design/useComposition";

/** One part of the folded directory: a title and its rows on the one white card. */
const Part = ({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="safety-part"><div className="safety-part-head"><h2>{title}</h2>{action}</div>{children}</section>
);

type Contact = { id: string; name: string; role: string; phone: string; notes: string };

/** Warning-sign checklist rows — i18n key suffixes (elev.safety.sign.N); the
 *  numeric index is the checkbox key. W2-CAREPRO c2 r1: the ticks are
 *  SESSION-ONLY (component state, never written) — a crisis page leaves no
 *  trace on a shared device, and the header's promise stays true. The legacy
 *  checklist key is only ever erased (lib/childData stray keys). */
const WARNING_SIGN_KEYS = [1, 2, 3, 4, 5, 6] as const;

/** Render order for the helpline directory groups. */
const HELPLINE_GROUPS: readonly HelplineRegion[] = ["il", "eu", "nl", "be", "us"];

/** Reduce a free-typed phone to a dialable tel: target (digits and + only). */
const dialable = (phone: string) => phone.replace(/[^\d+]/g, "");

// R13: every contact field measured 308x38 at 390. The floor belongs on the
// SHARED recipe, not on four call sites, so a fifth field cannot miss it.
const inputCls = "rounded-[10px] px-3 py-2 min-h-11 text-sm focus:outline-none";
const inputStyle: React.CSSProperties = { background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" };

export default function SafetyTab() {
  const { childProfile, requestConsultPrefill, setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const composition = useComposition();

  // LC-14: the family's market decides which helplines come first. The
  // attribution market (il / nl / be) is the strongest signal; otherwise the
  // UI language ("he" → il, else EU-first). Groups outside the rendered set
  // are dropped defensively; the first group's primary number becomes the
  // full-width call button above the crisis card.
  const helplineOrder = useMemo(() => {
    let market: string | null = null;
    try { market = loadAttribution()?.market ?? null; } catch { market = null; }
    const hint = market && ["il", "nl", "be"].includes(market) ? market : uiLang;
    return helplineOrderFor(hint).filter((r) => HELPLINE_GROUPS.includes(r));
  }, [uiLang]);
  const primaryHelpline = HELPLINE_DIRECTORY.find((h) => h.region === helplineOrder[0]) ?? HELPLINE_DIRECTORY[0];
  // W2-CAREPRO r1: the crisis card's second call (emergency ↔ emotional line).
  const dangerLine = dangerLineFor(helplineOrder, primaryHelpline);
  // W2-CAREPRO r2: "Find the line for your country" opens the disclosure at
  // the helpline groups (no foreign number is ever offered in its place).
  const moreRef = useRef<HTMLDetailsElement>(null);
  const openHelplines = () => {
    const el = moreRef.current;
    if (!el) return;
    el.open = true;
    el.scrollIntoView?.({ block: "start", behavior: "smooth" });
  };
  // B-CAREPRO-NEW-1n: the crisis card names the child; the family's own first
  // contact sits under the one tap (only when the parent saved one with a phone).
  const crisisFirstName = (childProfile.name || "").trim().split(" ")[0];
  const callLine = t("elev.carehonesty.safety.callPrimary", { number: primaryHelpline.number }).split(primaryHelpline.number);
  const expandedGroups = helplineOrder.slice(0, HELPLINE_EXPANDED_GROUPS);
  const foldedGroups = helplineOrder.slice(HELPLINE_EXPANDED_GROUPS);

  const reviewedKey = useMemo(() => `arbor.safetyReviewed.${childProfile.id}`, [childProfile.id]);

  // Saved contacts persist to Firestore (per child) and the screen says so
  // ("your saved contacts"); the last-reviewed date is a device-local note;
  // the warning-sign ticks are never written (session-only).
  const contactsCol = useChildCollection<Contact>(childProfile.id, "contacts");
  const contacts = contactsCol.items;
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [lastReviewed, setLastReviewed] = useState<string | null>(null);
  const [form, setForm] = useState<Contact>({ id: "", name: "", role: "", phone: "", notes: "" });

  useEffect(() => {
    setChecked({});
    try {
      setLastReviewed(localStorage.getItem(reviewedKey));
    } catch {
      setLastReviewed(null);
    }
  }, [reviewedKey]);

  const anySignTicked = WARNING_SIGN_KEYS.some((_, i) => !!checked[i]);

  // B-CAREPRO-03 + B-CAREPRO-13: "Prepare a conversation" hands the ticked
  // signs to Consult as the REASON for the visit (editable there; nothing
  // leaves without the reviewed gate).
  const prepareConversation = () => {
    const labels = WARNING_SIGN_KEYS.filter((_, i) => !!checked[i]).map((n) => t(`elev.safety.sign.${n}`)).join("; ");
    requestConsultPrefill({ reason: t("elev.safety.signs.consultReason", { labels }) });
    setActiveTab("consult");
  };

  const toggleSign = (i: number) => {
    setChecked((prev) => ({ ...prev, [i]: !prev[i] }));
  };

  const addContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    void contactsCol.upsert({ ...form, id: `c-${Date.now()}` });
    setForm({ id: "", name: "", role: "", phone: "", notes: "" });
  };

  const markReviewed = () => {
    const now = new Date().toISOString();
    setLastReviewed(now);
    try { localStorage.setItem(reviewedKey, now); } catch { /* ignore */ }
  };

  // B-CAREPRO-14: the "it's been a while" nudge is for a review that went
  // stale, never for a parent who has not reviewed yet — first visit reads
  // neutrally ("Not reviewed yet").
  const reviewStale = !!lastReviewed && Date.now() - new Date(lastReviewed).getTime() > 30 * 86_400_000;

  /** One helpline group: heading + every directory entry as a tel: link. */
  const renderHelplineGroup = (region: HelplineRegion) => (
    <div key={region}>
      <h3>
        {t(`elev.safety.helplines.group.${region}`)}
      </h3>
      <div className="safety-rows">
        {HELPLINE_DIRECTORY.filter((h) => h.region === region).map((h) => (
          <a
            key={h.id}
            href={`tel:${h.tel}`}
            onClick={() => track("safety_helpline_tel_tap", { code: h.tel })}
            className="safety-row min-h-[44px]"
          >
            <span className="flex-1 min-w-0">{t(`elev.safety.helpline.${h.id}`)}</span>
            <span dir="ltr" className="n">{h.number}</span>
            <Icon name="call" size={20} />
          </a>
        ))}
      </div>
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="min-w-0">
      {/* DsRoot's own markup, spelled as a plain element so the white-label
          contrast audit can prove the add-contact submit's ancestry. */}
      <div className={composition === "desk" ? "ds ds-desk safety-page space-y-6" : "ds ds-phone safety-page space-y-6"} data-composition={composition}>
      <header className="safety-head">
        <h1 className="hero">{t("elev.safety.header.title")}</h1>
        <p className="safety-sub">{t("elev.safety.header.sub")}</p>
      </header>

      {/* LC-14: ONE tap reaches a human — the family-market primary number as a
          full-width call button, above everything else on the screen. */}
      {/* Item 11 (IA-02): the surface contract reaches the DOM. `data-module`
          marks a top-level sibling module (what moduleBudget counts);
          `data-primary-move` marks the ONE control that performs the move
          surfaceContract.ts declares for this route. */}
      {/* W2-CAREPRO r2: at lg the fold is two columns — the one-tap call (a
          taller block) + the family's first call on the start side, the crisis
          card at its 60ch measure on the end side; the disclosure spans both
          below. Below lg it is the same single column as before. */}
      <div data-testid="safety-fold" className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
      <div className="flex flex-col gap-3">
      <a
        data-module="safety-one-tap"
        data-primary-move="call-helpline"
        href={`tel:${primaryHelpline.tel}`}
        onClick={() => track("safety_helpline_tel_tap", { code: primaryHelpline.tel, primary: true })}
        // Painted home, 28 Dec 2026: the number itself is the biggest thing on the page; the
        // sentence ("Call 112") is the same string, with its number set large.
        data-line={dangerLine?.kind === "emergency" ? "talk" : "emergency"}
        className="safety-call w-full min-h-[56px]"
      >
        <span className="say whitespace-nowrap">{callLine[0]}<b dir="ltr">{primaryHelpline.number}</b>{callLine[1]}</span>
        <span className="who">{t(`elev.safety.helpline.${primaryHelpline.id}`)}</span>
      </a>
      {/* 28 Dec 2026: where the one tap dials an emotional line (HE: ער״ן), the ambulance number sits
          directly under it, on the first screen: a huge number must never be mistaken for it. */}
      {dangerLine?.kind === "emergency" && (
        <a
          data-testid="safety-danger-call"
          href={`tel:${dangerLine.entry.tel}`}
          onClick={() => track("safety_helpline_tel_tap", { code: dangerLine.entry.tel, primary: false })}
          className="safety-danger min-h-[72px]"
        >
          <Icon name="call" size={24} /> <span>{t("elev.safety.crisis.dangerCall", { number: dangerLine.entry.number, name: t(`elev.safety.helpline.${dangerLine.entry.id}`) })}</span>
        </a>
      )}
      {contacts[0]?.phone && dialable(contacts[0].phone) && (
        <a
          data-testid="safety-first-contact"
          href={`tel:${dialable(contacts[0].phone)}`}
          onClick={() => track("safety_contact_tel_tap")}
          className="safety-first min-h-[44px]"
        >
          {t("elev.safety.firstContact", { name: crisisFirstName || t("elev.safety.yourChild"), contact: contacts[0].name })}
          <bdi className="ms-auto" dir="ltr">{contacts[0].phone}</bdi>
        </a>
      )}

      </div>

      {/* Pinned crisis-language card */}
      <div data-module="safety-crisis-language" className="safety-say">
        <h2>{crisisFirstName ? t("elev.safety.crisis.kickerNamed", { name: `⁨${crisisFirstName}⁩` }) : t("elev.safety.crisis.kicker")}</h2>
        {/* Words to use in a difficult moment: the same readable upright
            body face in both languages. This is not an editorial quotation. */}
        <p
          data-testid="safety-crisis-script"
          className="t-base max-w-[60ch]"
          style={{ color: "var(--arbor-ink)", fontFamily: "var(--font-sans)", fontStyle: "normal" }}
        >
          {t("elev.safety.crisis.script")}
        </p>
        {/* W2-CAREPRO r1: the danger sentence is itself a 44 px call — to the
            market's emergency number when the one tap dials an emotional line
            (HE: ער״ן), or naming the emotional line when the one tap already
            is the emergency number (EN: 112). No second stamp, no new module. */}
        {dangerLine?.kind !== "emergency" && (
          <>
            <p>{t("elev.safety.crisis.danger")}</p>
            {dangerLine?.kind === "find" && (
              <button
                type="button"
                data-testid="safety-find-line"
                onClick={openHelplines}
                className="safety-line min-h-[44px]"
              >
                <Icon name="public" size={16} /> {t("elev.safety.crisis.findLine")}
              </button>
            )}
            {dangerLine?.kind === "talk" && (
              <a
                data-testid="safety-danger-call"
                href={`tel:${dangerLine.entry.tel}`}
                onClick={() => track("safety_helpline_tel_tap", { code: dangerLine.entry.tel, primary: false })}
                className="safety-line min-h-[44px]"
              >
                <Icon name="call" size={16} /> {t("elev.safety.crisis.talkLine", { number: dangerLine.entry.number, name: t(`elev.safety.helpline.${dangerLine.entry.id}`) })}
              </a>
            )}
          </>
        )}
        {/* B-CAREPRO-NEW-1m: the B-07 review date, visible — trust the parent can see. */}
        <p data-testid="safety-numbers-checked" className="checked">
          {t("elev.safety.numbersChecked", { date: fmtDayV10(`${HELPLINES_REVIEWED_ON}T12:00:00`, uiLang === "he" ? "he" : "en") })}
        </p>
      </div>

      </div>

      {/* R25 (item 11) — #/safety rendered 7 top-level modules against a declared
          moduleBudget of 2. The tail below is DEMOTED, never removed: one
          collapsed disclosure on the pattern components/practice/SpeechCoachTab.tsx
          `speech-more` already ships, so every capability keeps its door (law 6)
          while the fold belongs to the primary move. Demoted modules keep their
          own `data-module` stamp and add `data-module-demoted`, which is what
          makes the budget rule countable: top-level = stamps minus demoted. */}
      <details ref={moreRef} id="safety-more" data-module-disclosure="safety-more" className="safety-more">
        <summary className="min-h-[44px]">
          <span className="min-w-0">
            <b className="block">{t("elev.safety.more.title")}</b>
            <span className="block">{t("elev.safety.more.sub")}</span>
          </span>
          <Icon name="expand_more" size={24} className="ms-auto" />
        </summary>
        <div className="safety-more-in">
      {/* Crisis helplines — real numbers, one tap to call. LC-14: market group
          first, EU second; the remaining regions fold under "Other countries". */}
      <div data-module="safety-helplines" data-module-demoted style={{ display: "contents" }}>
      <Part title={t("elev.safety.helplines.title")}>
        <p>{t("elev.safety.helplines.sub")}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
          {expandedGroups.map((region) => renderHelplineGroup(region))}
        </div>
        {foldedGroups.length > 0 && (
          <details className="mt-4">
            <summary className="safety-line min-h-[44px]">
              <Icon name="expand_more" size={16} /> {t("elev.carehonesty.safety.otherCountries")}
            </summary>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-6 mt-3">
              {foldedGroups.map((region) => renderHelplineGroup(region))}
            </div>
          </details>
        )}
        <a
          href={FIND_A_HELPLINE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="safety-line min-h-[44px]"
        >
          <Icon name="public" size={15} /> {t("elev.safety.helplines.findLocal")}
        </a>
      </Part>
      </div>

      {/* Warning-sign checklist + review cadence */}
      <div data-module="safety-checklist" data-module-demoted className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Part title={t("elev.safety.checklist.title")}>
          <div className="safety-rows">
            {WARNING_SIGN_KEYS.map((n, i) => (
              <label key={n} data-touch-shell="checklist-row" className="safety-row flex items-start min-h-11 cursor-pointer">
                {/* B-CAREPRO-03 (law 1): a ticked sign goes bold in ink — never a
                    colour change on a row about the child. */}
                <input type="checkbox" checked={!!checked[i]} onChange={() => toggleSign(i)} className="mt-0.5 w-5 h-5 flex-shrink-0" style={{ accentColor: "var(--arbor-ink)" }} />
                <span style={{ color: "var(--arbor-ink)", fontWeight: checked[i] ? 700 : 400 }}>{t(`elev.safety.sign.${n}`)}</span>
              </label>
            ))}
          </div>
          {/* B-CAREPRO-03: a ticked warning sign gets a door, directly under the
              checklist — the page's primary helpline (same number and markup
              family as the one-tap call above). */}
          {anySignTicked && (
            <a
              data-testid="safety-sign-call-row"
              href={`tel:${primaryHelpline.tel}`}
              onClick={() => track("safety_helpline_tel_tap", { code: primaryHelpline.tel, from: "warning_sign" })}
              className="safety-row min-h-[44px]"
            >
              <Icon name="call" size={20} />
              <span className="flex-1 min-w-0">{t("elev.safety.signs.callRow")}</span>
              <span dir="ltr" className="n">{primaryHelpline.number}</span>
            </a>
          )}
          {anySignTicked && (
            <button
              type="button"
              data-testid="safety-sign-prepare"
              onClick={prepareConversation}
              className="safety-row min-h-[44px]"
            >
              <Icon name="forum" size={16} />
              <span className="flex-1 min-w-0">{t("elev.safety.signs.prepare")}</span>
              <Icon name="arrow_forward" size={14} className="rtl:-scale-x-100" />
            </button>
          )}
          <p>{t("elev.safety.checklist.note")}</p>
        </Part>

        <Part title={t("elev.safety.review.title")}
          action={
            <button onClick={markReviewed} className="btn sm min-h-11">{t("elev.safety.review.mark")}</button>
          }
        >
          <p>
            {t("elev.safety.review.last")} <strong>{lastReviewed ? fmtDayV10(lastReviewed, uiLang === "he" ? "he" : "en") : t("elev.safety.review.notYet")}</strong>
          </p>
          {reviewStale && (
            <div className="safety-stale">
              {t("elev.safety.review.stale")}
            </div>
          )}
        </Part>
      </div>

      {/* Saved contacts (per-child, Firestore) */}
      <div data-module="safety-contacts" data-module-demoted style={{ display: "contents" }}>
      <Part title={t("elev.safety.contacts.title")}>
        {!contactsCol.loaded ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : contacts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
            {contacts.map((c) => (
              <div key={c.id} className="safety-row">
                <div className="flex-1 min-w-0">
                  <strong className="block" style={{ color: "var(--arbor-ink)" }}>{c.name}</strong>
                  <span style={{ color: "var(--arbor-muted)" }}>{c.role}</span>
                  {c.phone && (
                    <a
                      href={`tel:${dialable(c.phone)}`}
                      onClick={() => track("safety_contact_tel_tap")}
                      className="safety-line min-h-[44px]"
                    >
                      <Icon name="call" size={14} /> <span dir="ltr">{c.phone}</span>
                    </a>
                  )}
                  {c.notes && <p>{c.notes}</p>}
                </div>
                <button onClick={() => void contactsCol.remove(c.id)} className="touch-target flex-shrink-0 transition" style={{ color: "var(--arbor-muted)" }} aria-label={t("aria.removeContact")}>
                  <Icon name="delete" size={20} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={addContact} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t("elev.safety.contacts.name")} className={inputCls} style={inputStyle} />
          <input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder={t("elev.safety.contacts.role")} className={inputCls} style={inputStyle} />
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={t("elev.safety.contacts.phone")} className={inputCls} style={inputStyle} />
          <div className="flex gap-2">
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t("elev.safety.contacts.notes")} className={`flex-1 ${inputCls}`} style={inputStyle} />
            <button type="submit" aria-label={t("aria.addContact")} className="touch-target font-extrabold px-4 rounded-full" style={{ background: "var(--arbor-clay)", color: "var(--arbor-on-accent)" }}><Icon name="add" size={20} /></button>
          </div>
        </form>
      </Part>
      </div>

      {/* B-CAREPRO-14: the memory ledger has one home (Child Memory, Profile
          hub). Safety keeps a door to it, not a second list with its own
          unconfirmed Forget. */}
      <button
        type="button"
        data-testid="safety-memory-link"
        onClick={() => setActiveTab("memory")}
        className="safety-row min-h-[44px]"
      >
        <span className="flex-1 min-w-0">{t("elev.safety.memory.link")}</span>
        <Icon name="arrow_forward" size={16} className="rtl:-scale-x-100" style={{ color: "var(--arbor-muted)" }} />
      </button>

      {/* Static safeguards */}
      <div data-module="safety-safeguards" data-module-demoted className="safety-guards">
        {["medical", "gdpr", "handoff"].map((key) => (
          <div key={key}>
            <h3>{t(`elev.safety.guard.${key}.title`)}</h3>
            <p>{t(`elev.safety.guard.${key}.body`)}</p>
          </div>
        ))}
      </div>
        </div>
      </details>
      </div>
    </motion.div>
  );
}
