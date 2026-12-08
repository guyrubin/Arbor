import React, { useId, useMemo, useState } from "react";
import { useAskAbout } from "../coach/objects/askAbout";
import { domainDef, type DomainId } from "../../lib/domains/registry";
import { fmtDayMonth } from "../../lib/formatDate";
import { SUB_AREA_NAME } from "../../content/areaContent";
import { Icon } from "../ui/Icon";
import type { PortraitLeaf } from "../companion/portrait/portraitRings";
import { recordsCopy, SUB_AREA_LINE } from "./recordsCopy";
import { landscapeOf } from "./recordsModel";
import { ReadList, useConnectedReads } from "./RecordReads";
import "./records.css";

/** At most this many leaf marks per tile (a presence mark, never a measure). */
const TILE_MARKS = 5;

/**
 * Arbor 3.0 V15 · Lane B1 — LANDSCAPE: an area's parts as a selectable region
 * map, with the selected part's inspector (what it is, what is recorded for it,
 * connected reads, Ask Arbor) beside it. Read-only: it counts records filed to
 * a part DIRECTLY; an area-level record is never reassigned. Selection lives
 * in the address (`sub`), so Back and a shared link keep it.
 *
 * Compact: one row of equal segments (a part is a segment whatever it holds).
 * Expanded: the region grid and the inspector.
 */
export default function AreaLandscape({ domain, leaves, sub, onSelect, onShowRecords, areaName, lang, phone }: {
  domain: DomainId;
  leaves: readonly PortraitLeaf[];
  sub: string | null;
  onSelect: (sub: string | null) => void;
  onShowRecords: () => void;
  areaName: string;
  lang: "en" | "he";
  phone: boolean;
}) {
  const askAbout = useAskAbout();
  const c = recordsCopy(lang).landscape;
  const land = useMemo(() => landscapeOf(leaves, domain), [leaves, domain]);
  const subs = domainDef(domain).subAreas;
  const [open, setOpen] = useState<boolean>(!phone || !!sub);
  const expanded = open || !!sub;
  const bodyId = useId();
  const subName = (id: string) => SUB_AREA_NAME[id]?.[lang] ?? id;
  const selected = sub ? land.regions.find((r) => r.id === sub) ?? null : null;
  const reads = useConnectedReads(sub ? [sub] : [], [domain], sub ? 3 : 2);
  const ask = () => { if (sub) askAbout({ kind: "area", id: domain, sub }, c.askDraft(subName(sub), areaName), "area-landscape"); };

  if (subs.length === 0) {
    // An area with no separate parts: one region, said honestly.
    return (
      <section className="rc-land" aria-labelledby="rc-land-h" data-testid="area-landscape" data-regions="0">
        <div className="rc-land-head">
          <h2 id="rc-land-h" className="rc-eyebrow"><Icon name="grid_view" size={16} aria-hidden />{c.compact}</h2>
        </div>
        <div className="rc-region rc-region-whole" data-testid="landscape-whole">
          <span className="rc-region-name">{c.wholeArea(areaName)}</span>
          <span className="rc-region-line">{c.wholeAreaLine}</span>
          <span className={`rc-region-count${land.total ? " has" : ""}`}>{land.total ? c.count(String(land.total)) : c.none}</span>
        </div>
      </section>
    );
  }

  return (
    <section className={`rc-land${expanded ? " is-open" : ""}`} aria-labelledby="rc-land-h" data-testid="area-landscape" data-regions={subs.length} data-selected={sub ?? ""}>
      <div className="rc-land-head">
        <div className="rc-land-titles">
          <p className="rc-eyebrow"><Icon name="grid_view" size={16} aria-hidden />{c.compact}</p>
          <h2 id="rc-land-h" className="rc-land-title">{c.title(areaName)}</h2>
          <p className="rc-land-sum" data-testid="landscape-summary">{c.withRecords(String(land.withRecords), String(subs.length))}</p>
        </div>
        {!sub && (
          <button type="button" className="rc-toggle" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setOpen((v) => !v)} data-testid="landscape-toggle">
            {expanded ? c.collapse : c.expand}<Icon name={expanded ? "expand_less" : "expand_more"} size={18} aria-hidden />
          </button>
        )}
      </div>

      {!expanded && (
        <ul className="rc-strip" role="list" aria-label={c.regionsLabel(areaName)} data-testid="landscape-strip">
          {land.regions.map((r) => (
            <li key={r.id}>
              <button type="button" className={`rc-seg${r.count ? " has" : ""}`} onClick={() => { setOpen(true); onSelect(r.id); }} data-sub={r.id}
                aria-label={`${subName(r.id)}: ${r.count ? c.count(String(r.count)) : c.none}`}>
                <span className="rc-seg-bar" aria-hidden="true" />
                <span className="rc-seg-name">{subName(r.id)}</span>
                <span className="rc-seg-n" aria-hidden="true">{r.count || "–"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="rc-land-body" id={bodyId} hidden={!expanded}>
        <div className="rc-land-grid">
          <ul className="rc-regions" role="list" aria-label={c.regionsLabel(areaName)} data-testid="landscape-regions">
            {land.regions.map((r) => {
              const on = r.id === sub;
              return (
                <li key={r.id}>
                  <button type="button" className={`rc-region${r.count ? " has" : ""}`} aria-pressed={on} data-sub={r.id} data-testid="landscape-region"
                    onClick={() => onSelect(on ? null : r.id)}>
                    <span className="rc-region-top">
                      <span className="rc-region-name">{subName(r.id)}</span>
                      <Icon name="chevron_right" size={18} aria-hidden className="rc-region-chev rtl:-scale-x-100" />
                    </span>
                    <span className="rc-region-line">{SUB_AREA_LINE[r.id]?.[lang] ?? ""}</span>
                    <span className="rc-region-foot">
                      <span className="rc-marks" aria-hidden="true">
                        {Array.from({ length: Math.min(r.count, TILE_MARKS) }, (_, i) => <i key={i} />)}
                      </span>
                      <span className={`rc-region-count${r.count ? " has" : ""}`}>{r.count ? c.count(String(r.count)) : c.none}</span>
                      {r.last && <span className="rc-region-last">{c.last(fmtDayMonth(r.last, lang))}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="rc-regions-wide">
              <div className="rc-region rc-region-area" data-testid="landscape-area-level">
                <span className="rc-region-top"><span className="rc-region-name">{c.areaLevel}</span></span>
                <span className="rc-region-line">{land.areaLevel ? c.areaLevelLine(String(land.areaLevel)) : c.none}</span>
                <span className="rc-region-line rc-region-note">{c.notReassigned}</span>
              </div>
            </li>
          </ul>

          <aside className={`rc-inspector${selected ? " is-sel" : ""}`} aria-live="polite" data-testid="landscape-inspector">
            {selected ? (
              <>
                <p className="rc-eyebrow rc-eyebrow-sel">{c.selected}</p>
                <h3 className="rc-insp-title" data-testid="inspector-name">{subName(selected.id)}</h3>
                <dl className="rc-facts">
                  <div><dt>{c.whatItIs}</dt><dd>{SUB_AREA_LINE[selected.id]?.[lang] ?? ""}</dd></div>
                  <div>
                    <dt>{c.recorded}</dt>
                    <dd data-testid="inspector-recorded">{selected.count ? c.recordedN(String(selected.count)) : c.recordedNone} <span className="rc-honest">{c.notReassigned}</span></dd>
                  </div>
                </dl>
                <div className="rc-insp-actions">
                  {selected.count > 0 && (
                    <button type="button" className="rc-btn primary" onClick={onShowRecords} data-testid="inspector-show">
                      {c.showRecords(subName(selected.id))}<Icon name="expand_more" size={18} aria-hidden />
                    </button>
                  )}
                  <button type="button" className="rc-btn" onClick={ask} data-testid="inspector-ask">
                    <Icon name="chat_bubble" size={18} aria-hidden />{c.ask(subName(selected.id))}
                  </button>
                </div>
                <div className="rc-insp-reads">
                  <p className="rc-reads-h">{c.connected}<span className="rc-reads-tag">{c.editorial}</span></p>
                  {reads && reads.sub.length === 0 && <p className="rc-muted" data-testid="inspector-noreads">{c.noReads}</p>}
                  {reads && <ReadList cards={reads.sub} lang={lang} testId="inspector-reads" source="area-landscape" />}
                  {reads && reads.sub.length === 0 && reads.area.length > 0 && (
                    <>
                      <p className="rc-reads-sub">{c.areaReads(areaName)}</p>
                      <ReadList cards={reads.area} lang={lang} testId="inspector-area-reads" source="area-landscape" />
                    </>
                  )}
                </div>
                <button type="button" className="rc-link" onClick={() => onSelect(null)} data-testid="inspector-clear">
                  <Icon name="arrow_back" size={16} aria-hidden className="rtl:-scale-x-100" />{c.clear}
                </button>
              </>
            ) : (
              <>
                <p className="rc-eyebrow">{c.selected}</p>
                <p className="rc-insp-empty">{c.pick}</p>
                <p className="rc-muted">{c.lead(areaName)}</p>
                {reads && reads.area.length > 0 && (
                  <div className="rc-insp-reads">
                    <p className="rc-reads-h">{c.areaReads(areaName)}<span className="rc-reads-tag">{c.editorial}</span></p>
                    <ReadList cards={reads.area} lang={lang} testId="inspector-area-reads" source="area-landscape" />
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
