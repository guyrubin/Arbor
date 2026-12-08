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

/** The record's own address: the existing source view on My child (LeafSource), marked to return here.
 *  `ret` (V15 Lane B1) carries the area page's selection (part, timeline filters, picks) so Back restores it. */
export const recordHref = (leaf: PortraitLeaf, ret?: string): string =>
  `#${routeHash("development", { area: leaf.domain, leaf: leaf.id, from: "area", ret: ret || undefined })}`;

function readReturnLeaf(childId: string): string | null {
  try { return window.sessionStorage.getItem(returnLeafKey(childId)); } catch { return null; }
}
/** Remember the record a parent opens from an area object (the same one-shot marker the list uses). */
export const rememberReturnLeaf = (childId: string, id: string): void => writeReturnLeaf(childId, id);
/** Read the marker without dropping it (drop it with `clearReturnLeaf` once used). */
export const peekReturnLeaf = (childId: string): string | null => readReturnLeaf(childId);
export const clearReturnLeaf = (childId: string): void => writeReturnLeaf(childId, null);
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
export default function AreaRecord({ domain, leaves, copy, name, sub: subProp, onSub, ret, aside, listId }: {
  domain: DomainId; leaves: readonly PortraitLeaf[]; copy: AreaCopy; name: string;
  /** V15 Lane B1: when given, the part filter is controlled by the page (the landscape's selection, in the address). */
  sub?: string | null; onSub?: (sub: string | null) => void;
  /** The page's return params for a record opened here (see recordHref). */
  ret?: string;
  /** A secondary door beside the title (the timeline). */
  aside?: React.ReactNode;
  listId?: string;
}) {
  const { childProfile, milestones, behaviorLogs } = useArbor();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const prc = portraitRingsCopy(uiLang);
  const gender = childProfile.gender ?? null;
  const [ownSub, setOwnSub] = useState<string | null>(null);
  const controlled = subProp !== undefined;
  const sub = controlled ? subProp : ownSub;
  const setSub = (next: string | null) => { if (controlled) onSub?.(next); else setOwnSub(next); };
  const [all, setAll] = useState(false);
  const itemRefs = useRef(new Map<string, HTMLAnchorElement>());

  // A switched child or area starts from the whole area again.
  useEffect(() => { setOwnSub(null); setAll(false); }, [childProfile.id, domain]);
  // A part chosen elsewhere (the landscape) starts its list from the top.
  useEffect(() => { setAll(false); }, [subProp]);

  const subs = domainDef(domain).subAreas;
  const shown = useMemo(() => recordsFor(leaves, sub), [leaves, sub]);

  // Back from a record lands on that record again: its row is shown (the list
  // expanded when it is past the preview) and, once rendered, focused.
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => {
    // One-shot: the marker is dropped once its row holds focus (below), or shortly after when it
    // names no row here, so a key left by another exit never jumps focus later. The record loads
    // after the page mounts (and the page can mount twice meanwhile): read it as the record grows,
    // never consuming it on a partial first paint.
    if (leaves.length === 0) return;
    const id = readReturnLeaf(childProfile.id);
    if (!id) return;
    const index = recordsFor(leaves, null).findIndex((l) => l.id === id);
    if (index < 0) {
      // Not (yet) in this record: the record may still be loading on a first mount. Give the
      // settled page a moment to claim it, then drop it so it never jumps focus later.
      const stale = setTimeout(() => { if (readReturnLeaf(childProfile.id) === id) writeReturnLeaf(childProfile.id, null); }, 4000);
      return () => clearTimeout(stale);
    }
    if (index >= RECORD_PREVIEW) setAll(true);
    setFocusId(id);
    // Per child and as the record loads; a consumed key reads as null.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childProfile.id, leaves.length]);

  const visible = all ? shown : shown.slice(0, RECORD_PREVIEW);
  useEffect(() => {
    if (!focusId) return;
    // The page can still be settling (shell focus, a second mount): try a few frames until the row holds focus.
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () => {
      const el = itemRefs.current.get(focusId);
      if (el) el.focus();
      if (el && document.activeElement === el) { writeReturnLeaf(childProfile.id, null); setFocusId(null); return; }
      if (++tries < 12) timer = setTimeout(attempt, 120);
      else { writeReturnLeaf(childProfile.id, null); setFocusId(null); }
    };
    attempt();
    return () => { if (timer) clearTimeout(timer); };
  }, [focusId, visible]);
  const subName = (id: string) => SUB_AREA_NAME[id]?.[lang] ?? id;

  return (
    <section className="ar-lane ar-record" data-lane="record" aria-labelledby="ar-record-h" data-testid="area-record" data-primary-read="area-record">
      <div className="ar-record-head">
        <h2 id="ar-record-h" className="ar-lane-h"><Icon name="edit_note" size={16} aria-hidden />{copy.record.title}</h2>
        {aside}
      </div>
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
        <ol className="ar-record-list" data-testid="area-record-list" id={listId} tabIndex={listId ? -1 : undefined}>
          {visible.map((leaf) => {
            const story = leafStory(leaf, { copy: prc, t, milestones, logs: behaviorLogs ?? [], gender });
            const hard = leaf.kind === "hard";
            const what = story.words && leaf.kind !== "seen" ? story.words : story.title;
            const day = fmtDay(leaf.at, lang);
            return (
              <li key={leaf.id}>
                <a ref={(el) => { if (el) itemRefs.current.set(leaf.id, el); else itemRefs.current.delete(leaf.id); }}
                  className={`ar-record-item${hard ? " hard" : ""}`} href={recordHref(leaf, ret)} data-testid="area-record-item" data-leaf={leaf.id}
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
