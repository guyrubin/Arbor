import React, { useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useNoticeActions } from "../../../hooks/useNoticeActions";
import { DOMAIN_IDS, domainShortName, type DomainId } from "../../../lib/domains/registry";
import { fmtDayV10 as fmtDay } from "../../../lib/formatDate";
import { useAskAbout } from "../../coach/objects/askAbout";
import { milestoneText } from "../../../lib/milestoneData";
import { milestoneAgeLine } from "../../../lib/milestoneAgeLine";
import { openNoticeDetail } from "../../../lib/noticeNavigation";
import { BODY_ONLY_SHELF, shelvesOfDomain, type ShelfId } from "../../../lib/shelves/registry";
import { routeHash } from "../../../lib/routes";
import type { BehaviorLog, Milestone } from "../../../types";
import { Icon } from "../../ui/Icon";
import { HARD_MARK, areaHue, type PortraitLeaf } from "./portraitRings";
import { fill, type PortraitRingsCopy } from "./portraitRingsCopy";

/** What the page shows after a leaf action, with its Undo (H16). */
export interface LeafNote { text: string; undo?: () => Promise<unknown> | unknown }

/** The shelf a moment moves to when the parent files it under an area. */
export function shelfForArea(domain: DomainId, current?: ShelfId): ShelfId {
  const shelves = shelvesOfDomain(domain);
  if (current && shelves.includes(current)) return current;
  return domain === "body" ? BODY_ONLY_SHELF : shelves[0];
}

type T = (key: string, vars?: Record<string, string | number>) => string;

/** The leaf's headline, its words in the parent's own voice, and where it came from. */
export function leafStory(leaf: PortraitLeaf, ctx: { copy: PortraitRingsCopy; t: T; milestones: readonly Milestone[]; logs: readonly BehaviorLog[]; gender: string | null }) {
  const { copy, t, milestones, logs, gender } = ctx;
  const o = leaf.observation;
  const v = o.value;
  const log = o.origin === "behaviorLogs" ? logs.find((l) => `behaviorLogs:${l.id}` === o.id) : undefined;
  const milestone = leaf.milestoneId ? milestones.find((m) => m.id === leaf.milestoneId) : undefined;
  const linked = milestone?.observationProvenance ? logs.find((l) => l.id === milestone.observationProvenance) : undefined;
  let title = copy.kindMoment;
  let words: string | null = null;
  switch (v.type) {
    case "milestone":
      title = milestone ? milestoneText(milestone, "title", t, { gender }) : v.title;
      words = leaf.words ?? (linked ? (linked.trigger?.trim() || linked.notes?.trim() || null) : null);
      break;
    case "keepsake": title = milestone ? milestoneText(milestone, "title", t, { gender }) : copy.kindKept; words = v.note; break;
    case "word": title = copy.kindWord; words = v.phrase; break;
    case "moment": title = leaf.kind === "hard" ? copy.kindHard : copy.kindMoment; words = log?.trigger?.trim() || log?.notes?.trim() || null; break;
    case "goal_note": title = copy.kindNote; words = v.text; break;
    case "fact": title = copy.kindNote; words = v.fact; break;
    case "play": title = v.title; words = null; break;
    default: break;
  }
  const how = log?.captureSource === "co_parent" ? copy.how_coParent
    : leaf.kind === "hard" ? copy.how_hard
    : leaf.kind === "seen" ? (milestone?.observationSource === "ai_proposed_parent_confirmed" || o.source === "ai_proposed_parent_confirmed" ? copy.how_arbor : copy.how_seen)
    : leaf.kind === "kept" ? copy.how_kept
    : leaf.kind === "word" ? copy.how_word
    : leaf.kind === "note" ? copy.how_note
    : o.source === "parent_voice" ? copy.how_voice : copy.how_typed;
  const where = log?.context ? copy.places[log.context] : null;
  const ageLine = milestone ? milestoneAgeLine(milestone, t) : null;
  return { title, words, how, where, log, milestone, ageLine };
}

/** The longest stretch of the parent's words the Ask draft quotes. */
const ASK_WORDS_MAX = 240;

/**
 * E05 (V15) — the draft "Ask Arbor about this" puts in the parent's composer:
 * the record's own date and words, one neutral question, the same for a hard
 * moment as for any other (no cheer, no judgement). The words go in verbatim
 * (no template or gender pass over them), trimmed only when very long.
 * Null when the record holds no words to quote.
 */
export function askRecordDraft(template: string, date: string, words: string | null | undefined): string | null {
  const said = words?.trim();
  if (!said) return null;
  const quoted = said.length > ASK_WORDS_MAX ? `${said.slice(0, ASK_WORDS_MAX).trimEnd()}…` : said;
  const day = date.replace(/[\u2066-\u2069]/g, "");
  return template.replace("{date}", day).split("{words}").join(quoted);
}

export interface LeafSourceProps {
  leaf: PortraitLeaf;
  /** The open area's leaves, oldest first (Older / Newer walk them). */
  siblings: readonly PortraitLeaf[];
  name: string;
  copy: PortraitRingsCopy;
  onBack: () => void;
  onOpen: (leaf: PortraitLeaf) => void;
  onDone: (note: LeafNote) => void;
  /** Phone: the record sits in a sheet above the conversation, so the host
   *  closes that sheet, then calls `open` (FamilyTopicSheet's close-then-open). */
  onAsk?: (open: () => void) => void;
}

/**
 * H16 (Arbor 2.0) — every leaf to the source. Area › thing seen › the parent's
 * own words, with When, Where and How it got here; Back returns to the rings.
 * Every record can be changed: the words edited (the moment's own capture
 * sheet, or the kept words' editor), a moment moved to another area, any of
 * them removed, each with Undo. A word or a note is changed where it lives.
 */
export default function LeafSource({ leaf, siblings, name, copy, onBack, onOpen, onDone, onAsk }: LeafSourceProps) {
  const { childProfile, milestones, behaviorLogs, openCaptureSheet, deleteLog, restoreLog, fileMomentOnShelf, restoreMilestone } = useArbor();
  const { t, uiLang } = useLanguage();
  const notices = useNoticeActions();
  const askAbout = useAskAbout();
  const lang = uiLang === "he" ? "he" : "en";
  const gender = childProfile.gender ?? null;
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const story = leafStory(leaf, { copy, t, milestones, logs: behaviorLogs ?? [], gender });
  const area = domainShortName(leaf.domain, t);
  const k = siblings.findIndex((s) => s.id === leaf.id);
  const older = k > 0 ? siblings[k - 1] : null;
  const newer = k >= 0 && k < siblings.length - 1 ? siblings[k + 1] : null;
  const quote = story.words ? t("elev.loop.ms.quoted", { text: story.words }) : null;
  const whoSaid = story.log?.captureSource === "co_parent" ? copy.inYourWords
    : leaf.kind === "seen" && !story.words && story.how === copy.how_arbor ? copy.fromSuggestion
    : copy.inYourWords;

  const act = async (write: () => Promise<unknown>, note: LeafNote) => {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { await write(); onDone(note); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };

  const log = story.log;
  const milestone = story.milestone;
  const keepDoc = leaf.kind === "kept" && leaf.milestoneId ? notices.keepsakes.items.find((d) => d.id === leaf.milestoneId) : undefined;
  const canMove = !!log;
  const editHere = !!log || leaf.kind === "seen" || leaf.kind === "kept";
  const home = leaf.kind === "word" ? routeHash("language", { view: "said" }) : leaf.observation.origin === "playLogs" ? routeHash("daily-play") : routeHash("profile");

  // E05 (V15): read-only door to the existing conversation seam. seedCoach only
  // prefills the composer and opens the panel (no `send`); the parent edits and
  // sends. No write, no new call.
  const askDraft = askRecordDraft(copy.askRecordDraft, fmtDay(leaf.at, lang), story.words);
  const ask = () => {
    if (!askDraft) return;
    // V15 context-in: the composer shows "About: <day> · <words>" (removable), the draft is unchanged.
    const label = story.words ? `${fmtDay(leaf.at, lang).replace(/[\u2066-\u2069]/g, "")} · ${story.words.trim()}` : fmtDay(leaf.at, lang);
    const open = () => askAbout({ kind: "record", id: leaf.id, area: leaf.domain, label }, askDraft, "leaf-source");
    if (onAsk) onAsk(open); else open();
  };

  const edit = () => {
    if (log) openCaptureSheet({ editLogId: log.id, editLog: log });
    else if (leaf.milestoneId) openNoticeDetail(childProfile.id, leaf.milestoneId, { editEvidence: true });
  };
  const remove = () => {
    const removed = fill(copy.removed, { name });
    if (log) return act(() => Promise.resolve(deleteLog(log.id)), { text: removed, undo: () => restoreLog(log) });
    if (leaf.kind === "seen" && milestone) {
      const before = structuredClone(milestone);
      return act(() => notices.clearAnswer(milestone), { text: copy.answerRemoved, undo: () => restoreMilestone(before) });
    }
    if (leaf.kind === "kept" && keepDoc) {
      const before = structuredClone(keepDoc);
      return act(() => Promise.resolve(notices.keepsakes.remove(keepDoc.id)), { text: removed, undo: () => notices.keepsakes.upsert(before) });
    }
    // Not loaded here (yet): the kept words' own detail has its Remove.
    if (leaf.milestoneId) openNoticeDetail(childProfile.id, leaf.milestoneId);
    return undefined;
  };
  const move = (to: DomainId) => {
    if (!log) return;
    const before = structuredClone(log);
    void act(() => fileMomentOnShelf(log.id, shelfForArea(to, log.shelf), undefined, log), { text: fill(copy.moved, { area: domainShortName(to, t) }), undo: () => restoreLog(before) });
  };

  return (
    <article className="pr-leaf" data-testid="leaf-source" data-leaf={leaf.id} data-kind={leaf.kind} aria-labelledby="pr-leaf-title">
      <div className="pr-leaf-top">
        {/* Polish 2 Dec (B-Portrait-D): Back names the area it returns to; the crumb is an eyebrow beside it. */}
        <button type="button" className="pr-back" data-testid="leaf-back" onClick={onBack} title={copy.back}>
          <Icon name="chevron_left" size={18} className="rtl:-scale-x-100" />
          <span>{area}</span>
        </button>
        <p className="pr-crumb" dir={lang === "he" ? "rtl" : "ltr"}>{fill(copy.leafCrumb, { name, area })}</p>
      </div>
      <h3 className="pr-leaf-title" id="pr-leaf-title" dir="auto">{story.title}</h3>
      <div className="pr-quote-box" data-testid="leaf-quote-box">
        <p className="pr-who">{whoSaid}</p>
        {quote ? <blockquote className="pr-quote" dir="auto" data-testid="leaf-words">{quote}</blockquote>
          : <p className="pr-quote-none" data-testid="leaf-no-words">{copy.noWords}</p>}
      </div>
      <dl className="pr-facts">
        <div><dt>{copy.when}</dt><dd><time dateTime={leaf.at}>{fmtDay(leaf.at, lang)}</time></dd></div>
        <div><dt>{copy.where}</dt><dd>{story.where ?? copy.notAdded}</dd></div>
        <div className="wide"><dt>{copy.how}</dt><dd>{story.how}</dd></div>
      </dl>
      <p className="pr-why" data-testid="leaf-why">
        {milestone && leaf.kind === "seen"
          ? fill(copy.catalogueWhy, { area, words: story.title }) + (story.ageLine ? ` ${story.ageLine}.` : "")
          : fill(copy.noteWhy, { area })}
      </p>
      <div className="pr-leaf-actions">
        {editHere ? (
          <button type="button" className="pr-act" data-testid="leaf-edit" onClick={edit} disabled={busy}>
            <Icon name="edit" size={16} /><span>{copy.editWords}</span>
          </button>
        ) : (
          <a className="pr-act" data-testid="leaf-edit-home" href={`#${home}`}>
            <Icon name="open_in_new" size={16} /><span>{copy.editElsewhere}</span>
          </a>
        )}
        {canMove && (
          <button type="button" className="pr-act" data-testid="leaf-move" aria-expanded={moving} onClick={() => setMoving((m) => !m)} disabled={busy}>
            <Icon name="swap_horiz" size={16} /><span>{copy.moveArea}</span>
          </button>
        )}
        {editHere && (
          <button type="button" className="pr-act pr-act-quiet" data-testid="leaf-remove" onClick={() => void remove()} disabled={busy}>
            <Icon name="delete" size={16} /><span>{copy.remove}</span>
          </button>
        )}
      </div>
      {askDraft && (
        <div className="pr-leaf-actions">
          <button type="button" className="pr-act" data-testid="leaf-ask" onClick={ask}>
            <Icon name="forum" size={16} /><span>{copy.askRecord}</span>
          </button>
        </div>
      )}
      {moving && canMove && (
        <div className="pr-move" role="group" aria-label={copy.moveTo} data-testid="leaf-move-to">
          <p className="pr-move-t">{copy.moveTo}</p>
          <div className="pr-move-areas">
            {DOMAIN_IDS.filter((d) => d !== leaf.domain).map((d) => (
              <button key={d} type="button" className="pr-move-area" data-domain={d} onClick={() => move(d)} disabled={busy}>
                <span className="pr-dot" aria-hidden="true" style={{ background: areaHue(d) }} />{domainShortName(d, t)}
              </button>
            ))}
          </div>
          <button type="button" className="pr-link" onClick={() => setMoving(false)}>{copy.cancel}</button>
        </div>
      )}
      {failed && <p className="pr-failed" role="alert">{copy.failed}</p>}
      <nav className="pr-steps" aria-label={fill(copy.areaCrumb, { name, area })}>
        <span className="pr-pos" data-testid="leaf-pos">{fill(copy.pos, { k: k + 1, n: siblings.length, area })}</span>
        <button type="button" className="pr-step" data-testid="leaf-older" aria-label={copy.older} disabled={!older} onClick={() => older && onOpen(older)}>
          <Icon name="chevron_left" size={20} className="rtl:-scale-x-100" />
        </button>
        <button type="button" className="pr-step" data-testid="leaf-newer" aria-label={copy.newer} disabled={!newer} onClick={() => newer && onOpen(newer)}>
          <Icon name="chevron_right" size={20} className="rtl:-scale-x-100" />
        </button>
      </nav>
    </article>
  );
}
