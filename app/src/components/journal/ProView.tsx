import React, { useState } from "react";
import { Icon } from "../ui/Icon";
import ChildStrip from "../companion/portrait/ChildStrip";
import "./journalPages.css";
import { useLanguage } from "../../context/LanguageContext";
import { DOMAINS, domainName, type DomainId } from "../../lib/domains/registry";
import { shelfLabel, shelvesOfDomain } from "../../lib/shelves/registry";
import { intakeLabelKey, professionLabelKey } from "../../lib/i18nElevation/professions";
import { DEMO_HEADER_KEY, INTAKE_PROFESSIONS, intakeDay, type ConsultPacket, type IntakeProfession } from "../../consult/packet";
import type { ProDomainCounts } from "../../lib/journal/shelfView";

export type ProEgressVerb = "pdf" | "copy" | "send";

export interface ProViewProps {
  childName: string;
  profession: IntakeProfession;
  onSelectProfession: (p: IntakeProfession) => void;
  /** buildIntakePacket(profession), in the page language. */
  packet: ConsultPacket;
  /** The parent's questions for this professional, as typed (one per line). */
  questions: string;
  onQuestionsChange: (text: string) => void;
  /** PDF · Copy · Send go through the ONE consult step-3 egress (the reviewed gate). */
  onEgress: (verb: ProEgressVerb) => void;
  /** Per-domain counts (counts only). */
  counts: ReadonlyMap<string, ProDomainCounts>;
  onBack: () => void;
  /** TimelineTab's ONE stamp literal — on this view it rides on the packet's first verb. */
  primaryMoveProps?: Record<string, string>;
  /** B-NEXT-01: the hearing question beside the speech therapist's packet (the caller owns the flag). */
  askHearing?: React.ReactNode;
}

/** The packet's labelled lines, in the order an intake reads them. A line
 *  marked `onlyWhenPresent` is left out (never a muted "nothing yet") when its
 *  section is absent. The family-goals section (the family-set scale number)
 *  is deliberately NOT a line here: this is a parent surface. */
const PACKET_LINES: { section: string; labelKey: string; onlyWhenPresent?: boolean }[] = [
  // B-NEXT-01: hearing first in the speech therapist's packet (dark behind its pilot flag).
  { section: "intake-hearing", labelKey: "elev.hearing.packet.title", onlyWhenPresent: true },
  { section: "intake-seen", labelKey: "elev.shelfJournal.pro.line.seen" },
  { section: "intake-not-yet", labelKey: "elev.shelfJournal.pro.line.notYet" },
  { section: "intake-moments", labelKey: "elev.shelfJournal.pro.line.moments" },
  { section: "intake-practice", labelKey: "elev.shelfJournal.pro.line.practice" },
  // B-PROG-05: the Program line per profession — the packet writes it only while
  // an enrolment is active and the program's shelf is this profession's.
  { section: "intake-program", labelKey: "elev.program.pro.line", onlyWhenPresent: true },
  // B-PROG-09: the home program THIS professional gave — practice days as counts
  // and the goals they proposed in the family's words (the section carries no number).
  { section: "intake-home-program", labelKey: "elev.homeProgram.pro.line", onlyWhenPresent: true },
];


/** "{n} noticed · {m} milestones seen · {k} practice days" — zero parts left out; all zero → one quiet line. */
export function proCountsLine(c: ProDomainCounts | undefined, t: (k: string, v?: Record<string, string | number>) => string): string {
  const parts: string[] = [];
  if (c?.noticed) parts.push(t(c.noticed === 1 ? "elev.loop.shelf.noticed.one" : "elev.loop.shelf.noticed", { n: c.noticed }));
  if (c?.milestonesSeen) parts.push(t(c.milestonesSeen === 1 ? "elev.shelfJournal.pro.count.milestones.one" : "elev.shelfJournal.pro.count.milestones", { n: c.milestonesSeen }));
  if (c?.practiceDays) parts.push(t(c.practiceDays === 1 ? "elev.shelfJournal.pro.count.practice.one" : "elev.shelfJournal.pro.count.practice", { n: c.practiceDays }));
  return parts.length ? parts.join(" · ") : t("elev.shelfJournal.pro.count.none");
}

/**
 * B-LOOP-12 — the professional view (`#/journal?view=pro`, same route).
 * Design of record: art/mockups/journal-shelves.html, phone 3. The back link
 * to the parent view is the FIRST control; the display H1; the pale-blue
 * note (professions are shown so the parent can prepare, never as an
 * assessment); "Prepare a packet for" chips (selected = navy fill); the
 * intake packet as labelled lines (Seen · Not seen yet · Moments · Practice
 * · Your questions) with PDF · Copy · Send — which open the ONE consult
 * step-3 egress (the reviewed gate stays); then the eight domain sections in
 * registry order: domain name + shelf names, the owning professions as
 * text, the counts line.
 *
 * FIREWALL: counts only; no verdict, no gap flagged, no age except the
 * sourced line inside "Not seen yet" (milestoneAgeLine, via the packet).
 * Professions render as text ONLY here and in Care (ProView.test grep pin).
 */
export default function ProView({
  childName,
  profession,
  onSelectProfession,
  packet,
  questions,
  onQuestionsChange,
  onEgress,
  counts,
  onBack,
  primaryMoveProps,
  askHearing,
}: ProViewProps) {
  const { t, uiLang } = useLanguage();
  const sectionItems = (id: string) => packet.sections.find((s) => s.id === id)?.items ?? [];
  // P5-LOOP c2 r1 (journal product P1, G0): each packet line folds to 3 items
  // under ONE "Show all", so the packet's verbs — moved under its title — sit
  // above the fold at 375 (they were at y 920 / 961 under the full lists).
  const FOLD = 3;
  const [expanded, setExpanded] = useState(false);
  const folds = PACKET_LINES.some(({ section }) => sectionItems(section).length > FOLD);
  const professionName = t(intakeLabelKey(profession));
  return (
    <div className="jp">
      <header data-module="pro-header" className="jp-head">
        <ChildStrip title={t("elev.shelfJournal.pro.h1", { name: childName })} className="long" />
        <button type="button" data-testid="pro-back" onClick={onBack} className="jt-link quiet min-h-11">
          <Icon name="arrow_back" size={20} aria-hidden className="rtl:-scale-x-100" />
          {t("elev.shelfJournal.pro.back")}
        </button>
        <p data-testid="pro-note" className="jp-note">{t("elev.shelfJournal.pro.note")}</p>
      </header>

      <section data-module="pro-packet" className="jp-packet" aria-labelledby="pro-packet-title">
        <p id="pro-prepare" className="jt-quiet">{t("elev.shelfJournal.pro.prepare")}</p>
        <div role="radiogroup" aria-labelledby="pro-prepare" data-testid="pro-chips" className="jt-pills">
          {INTAKE_PROFESSIONS.map((p) => {
            const on = p === profession;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={on}
                data-profession={p}
                onClick={() => onSelectProfession(p)}
                className="jt-pill min-h-11"
              >
                {t(intakeLabelKey(p))}
              </button>
            );
          })}
        </div>

        {askHearing}
        <article data-testid="pro-packet" className="jp-card">
          <h2 id="pro-packet-title">
            {t("elev.shelfJournal.pro.packetTitle", { profession: professionName })}
          </h2>
          <p data-testid="pro-packet-prepared" className="jt-quiet">
            {/* c2 r2 (P2-5 + G1-3): ONE date format (the locale day, as every
                packet line), and the home languages named for the reader. */}
            {t("elev.packet.prepared", { date: intakeDay(`${packet.generatedAt}T12:00:00`, uiLang === "he" ? "he" : "en") || packet.generatedAt })}
            {packet.languages?.length ? <> · <span data-testid="pro-packet-languages">{t("elev.packet.intake.languages", { languages: packet.languages.join(", ") })}</span></> : null}
            {packet.demo ? <> · <span data-testid="pro-packet-demo">{t(DEMO_HEADER_KEY)}</span></> : null}
          </p>
          <div data-testid="pro-packet-actions" className="jp-acts">
            {(["pdf", "copy", "send"] as const).map((verb, i) => (
              <button
                key={verb}
                type="button"
                data-testid={`pro-egress-${verb}`}
                onClick={() => onEgress(verb)}
                {...(i === 0 ? primaryMoveProps ?? {} : {})}
                className={i === 0 ? "jp-btn on min-h-11" : "jp-btn min-h-11"}
              >
                <Icon name={verb === "pdf" ? "description" : verb === "copy" ? "content_copy" : "send"} size={17} aria-hidden />
                {t(`elev.shelfJournal.pro.${verb}`)}
              </button>
            ))}
          </div>
          <p className="jt-quiet">{t("elev.shelfJournal.pro.egressHint")}</p>
          <dl>
            {PACKET_LINES.map(({ section, labelKey, onlyWhenPresent }) => {
              const items = sectionItems(section);
              if (onlyWhenPresent && !items.length) return null;
              return (
                <div key={section} data-testid="pro-packet-line" data-section={section} className="jp-line">
                  <dt>{t(labelKey)}</dt>
                  <dd className={items.length ? undefined : "jt-quiet"}>
                    {items.length
                      ? (expanded ? items : items.slice(0, FOLD)).map((it) => <span key={it.id} className="block"><bdi dir="auto">{it.text}</bdi></span>)
                      : t("elev.shelfJournal.pro.line.none")}
                  </dd>
                </div>
              );
            })}
            {folds && (
              <div className="jp-line">
                <button
                  type="button"
                  data-testid="pro-packet-show-all"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((v) => !v)}
                  className="jt-link min-h-11"
                >
                  {t(expanded ? "elev.shelfJournal.pro.showFewer" : "elev.shelfJournal.pro.showAll")}
                </button>
              </div>
            )}
            <div data-testid="pro-packet-line" data-section="intake-questions" className="jp-line">
              <dt>
                <label htmlFor="pro-questions">{t("elev.shelfJournal.pro.line.questions")}</label>
              </dt>
              <dd>
                <textarea
                  id="pro-questions"
                  data-testid="pro-questions"
                  value={questions}
                  onChange={(e) => onQuestionsChange(e.target.value)}
                  placeholder={t("elev.shelfJournal.pro.questions.placeholder")}
                  dir="auto"
                  rows={2}
                  className="field-bare min-h-11 w-full resize-y"
                />
              </dd>
            </div>
          </dl>
        </article>
      </section>

      <section data-module="pro-domains" aria-label={t("elev.shelfJournal.pro.domainsAria")} className="jp-card jp-areas">
        {DOMAINS.map((d) => (
          <div key={d.id} data-testid="pro-domain" data-domain={d.id} className="jp-area">
            <p>
              <b>{domainName(d.id as DomainId, t)}</b>
              <span className="jt-quiet">{shelvesOfDomain(d.id).map((s) => shelfLabel(s, t)).join(" · ")}</span>
            </p>
            <p data-testid="pro-domain-professions" className="jt-quiet">
              {d.professions.map((p) => t(professionLabelKey(p))).join(" · ")}
            </p>
            <p data-testid="pro-domain-counts" >{proCountsLine(counts.get(d.id), t)}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
