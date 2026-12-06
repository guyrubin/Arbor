import React, { useEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { domainDef, type DomainId } from "../../lib/domains/registry";
import { fmtDayV10 as fmtDay } from "../../lib/formatDate";
import { routeHash } from "../../lib/routes";
import { SUB_AREA_NAME } from "../../content/areaContent";
import { Icon } from "../ui/Icon";
import { leafStory } from "../companion/portrait/LeafSource";
import { HARD_MARK, areaHue, type PortraitLeaf } from "../companion/portrait/portraitRings";
import { portraitRingsCopy } from "../companion/portrait/portraitRingsCopy";
import type { AreaCopy } from "./areaCopy";
import "./areaPage.css";

/** How many records show before "Show all" (newest first). */
export const RECORD_PREVIEW = 4;

/** Session key prefix: the record a parent opened from an area page, so Back lands on it
 *  again. Child-scoped (`${prefix}.${childId}`), registered in CHILD_DEVICE_KEY_PREFIXES
 *  so the child's erase sweeps it. */
export const RETURN_LEAF_PREFIX = "arbor.areaRecord.return";
export const returnLeafKey = (childId: string): string => `${RETURN_LEAF_PREFIX}.${childId}`;

/**
 * The area's records for one sub-area filter, newest first. `sub` null = the
 * whole area. A sub-area shows ONLY records filed to it directly: an area-level
 * record is never re-filed under a sub-area (Arbor 3.0 V15 slice A).
 */
export function recordsFor(leaves: readonly PortraitLeaf[], sub: string | null): PortraitLeaf[] {
  const list = sub ? leaves.filter((l) => l.observation.subArea === sub) : leaves.slice();
  // V15 UX-03: by instant (a stored time may carry an offset), newest first.
  const t = (l: PortraitLeaf) => Date.parse(l.at) || 0;
  return list.sort((a, b) => t(b) - t(a));
}

/** The record's own address: the existing source view on My child (LeafSource), marked to return here. */
export const recordHref = (leaf: PortraitLeaf): string =>
  `#${routeHash("development", { area: leaf.domain, leaf: leaf.id, from: "area" })}`;

function readReturnLeaf(childId: string): string | null {
  try { return window.sessionStorage.getItem(returnLeafKey(childId)); } catch { return null; }
}
function writeReturnLeaf(childId: string, id: string | null): void {
  try {
    if (id) window.sessionStorage.setItem(returnLeafKey(childId), id);
    else window.sessionStorage.removeItem(returnLeafKey(childId));
  } catch { /* private mode */ }
}

/**
 * Arbor 3.0 V15 · slice A — My child › an area: the child's own dated record
 * first, then the help. Read-only: it lists what the parent already kept (the
 * Portrait's leaves, one filing for every page) and opens each record at its
 * existing source view. Nothing here writes, classifies or compares.
 */
export default function AreaRecord({ domain, leaves, copy, name }: { domain: DomainId; leaves: readonly PortraitLeaf[]; copy: AreaCopy; name: string }) {
  const { childProfile, milestones, behaviorLogs } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const prc = portraitRingsCopy(uiLang);
  const gender = childProfile.gender ?? null;
  const [sub, setSub] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const itemRefs = useRef(new Map<string, HTMLAnchorElement>());

  // A switched child or area starts from the whole area again.
  useEffect(() => { setSub(null); setAll(false); }, [childProfile.id, domain]);

  const subs = domainDef(domain).subAreas;
  const shown = useMemo(() => recordsFor(leaves, sub), [leaves, sub]);

  // Back from a record lands on that record again: its row is shown (the list
  // expanded when it is past the preview) and, once rendered, focused.
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    // Read once, then gone, whatever happens: a key left by another exit never jumps focus later.
    const id = readReturnLeaf(childProfile.id);
    if (!id) return;
    writeReturnLeaf(childProfile.id, null);
    const index = recordsFor(leaves, null).findIndex((l) => l.id === id);
    if (index < 0) return;
    if (index >= RECORD_PREVIEW) setAll(true);
    setFocusId(id);
    // Mount only (per child): later record changes must not re-read a key already consumed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childProfile.id]);

  const visible = all ? shown : shown.slice(0, RECORD_PREVIEW);
  useEffect(() => {
    if (!focusId) return;
    const el = itemRefs.current.get(focusId);
    if (!el) return;
    el.focus();
    setFocusId(null);
  }, [focusId, visible]);
  const subName = (id: string) => SUB_AREA_NAME[id]?.[lang] ?? id;

  return (
    <section className="ar-lane ar-record" data-lane="record" aria-labelledby="ar-record-h" data-testid="area-record" data-primary-read="area-record">
      <h2 id="ar-record-h" className="ar-lane-h"><Icon name="edit_note" size={16} aria-hidden />{copy.record.title}</h2>
      <p className="ar-note">{copy.record.note(name)}</p>
      {leaves.length > 0 && subs.length > 0 && (
        <div className="ar-record-subs" role="group" aria-label={copy.record.filter} data-testid="area-record-subs">
          <button type="button" className="ar-record-sub" aria-pressed={sub === null} onClick={() => { setSub(null); setAll(false); }}>{copy.record.all}</button>
          {subs.map((id) => (
            <button key={id} type="button" className="ar-record-sub" aria-pressed={sub === id} data-sub={id} onClick={() => { setSub(id); setAll(false); }}>{subName(id)}</button>
          ))}
        </div>
      )}
      {leaves.length === 0 ? (
        <p className="ar-empty" data-testid="area-record-empty">{copy.record.empty}</p>
      ) : shown.length === 0 ? (
        <p className="ar-empty" data-testid="area-record-empty-sub" role="status">{copy.record.emptySub(subName(sub ?? ""))}</p>
      ) : (
        <ol className="ar-record-list" data-testid="area-record-list">
          {visible.map((leaf) => {
            const story = leafStory(leaf, { copy: prc, t, milestones, logs: behaviorLogs ?? [], gender });
            const hard = leaf.kind === "hard";
            const what = story.words && leaf.kind !== "seen" ? story.words : story.title;
            const day = fmtDay(leaf.at, lang);
            return (
              <li key={leaf.id}>
                <a ref={(el) => { if (el) itemRefs.current.set(leaf.id, el); else itemRefs.current.delete(leaf.id); }}
                  className={`ar-record-item${hard ? " hard" : ""}`} href={recordHref(leaf)} data-testid="area-record-item" data-leaf={leaf.id}
                  aria-label={copy.record.open(day, what)} onClick={() => writeReturnLeaf(childProfile.id, leaf.id)}>
                  <span className="ar-record-dot" aria-hidden="true" style={{ background: hard ? HARD_MARK : areaHue(domain) }} />
                  <time className="ar-record-d" dateTime={leaf.at}>{day}</time>
                  <span className="ar-record-main">
                    <span className="ar-record-t" dir="auto">{what}</span>
                    <span className="ar-record-s">{hard ? prc.hardMoment : story.how}{leaf.observation.subArea && subs.includes(leaf.observation.subArea) ? ` · ${subName(leaf.observation.subArea)}` : ""}</span>
                  </span>
                  <Icon name="chevron_right" size={18} aria-hidden className="rtl:-scale-x-100" />
                </a>
              </li>
            );
          })}
        </ol>
      )}
      {shown.length > RECORD_PREVIEW && (
        <button type="button" className="ar-link-btn ar-link-sm" aria-expanded={all} onClick={() => setAll((v) => !v)} data-testid="area-record-more">
          {all ? copy.record.showFewer : copy.record.showAll(String(shown.length))}
        </button>
      )}
      <p className="ar-foot">{copy.record.helpBelow}</p>
    </section>
  );
}
