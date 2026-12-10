import React, { useEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useHashQuery, goToRoute } from "../../../hooks/useHashQuery";
import { useObservations } from "../../../hooks/useObservations";
import { useComposition } from "../../../design/useComposition";
import { Icon } from "../../ui/Icon";
import { liveLearnCards } from "../../../learn/learnCards";
import { LEARN_PILOT, isLearnPilotCard } from "../../../learn/learnPilotRelease";
import { learnCategoryById, type LearnCard } from "../../../learn/learnLibrary";
import { briefSources } from "../../../learn/briefSources";
import { SUB_AREA_NAME } from "../../../content/areaContent";
import { areaPageHash } from "../../../lib/areas/areaRoute";
import { areaHashWith } from "../../records/recordsModel";
import { domainDef, type DomainId } from "../../../lib/domains/registry";
import { en as DOMAIN_EN, he as DOMAIN_HE } from "../../../lib/i18nElevation/domains";
import { keptByArea, portraitLeaves } from "../../companion/portrait/portraitRings";
import { resolveHebrewSlash } from "../../../lib/hebrewSlashGender";
import { isolate } from "../../../lib/bidi";
import { track } from "../../../lib/analytics";
import { useAskAbout } from "../../coach/objects/askAbout";
import { AtlasFigure } from "./AtlasFigure";
import { atlasCopy, type AtlasCopy, type AtlasLens } from "./atlasCopy";
import { ageSpan, buildAtlasIndex, connectionsFor, domainNeighbours, type AtlasConnection, type AtlasDomain, type AtlasFamily, type AtlasIndex } from "./atlasIndex";
import { LENSES, atlasHref, atlasStateOf, childKeyAt, depthOf, upOf, type AtlasState, type AtlasTarget } from "./atlasRoute";
import { searchAtlas } from "./atlasSearch";
import "./atlas.css";

/* ════════════════════════════════════════════════════════════════════════════
   Arbor 3.0 V15 Lane A — For you › Knowledge map (KN-01/02/03/04/05, VS-01/02).

   R1 the whole map (three layers) and, beneath it, the person · R2 a domain
   workspace (landscape: concept families as regions, what it is / what is
   known and not known / what connects / what you can do) · R3 a concept family
   opened in place · R4 one read with its labelled editorial connections (map
   and list) and a source & limits inspector · R5 the one thing to try, through
   the read's existing owners (the Learn reader, Add to today, Ask Arbor).

   Read-only browse. The only writes are the existing owner calls the Learn
   reader makes (acceptTodayAction(tryToday, "tiny", "learn-read")); Ask Arbor
   is the existing composer, prefilled and never sent. Every level is a real
   link in the For you hash, so Back returns to the same level and selection.
   ════════════════════════════════════════════════════════════════════════════ */

type Lang = "en" | "he";

/** The control to focus when the map mounts again after the parent left it
 *  (the Learn reader or Ask Arbor), so Back lands on the same control. */
let returnFocusKey: string | null = null;

const shortArea = (a: DomainId, lang: Lang) => (lang === "he" ? DOMAIN_HE : DOMAIN_EN)[`elev.domains.${a}.short`] ?? a;
const fmtDate = (iso: string, lang: Lang) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(d) : iso;
};

interface Ctx {
  index: AtlasIndex;
  s: AtlasState;
  lang: Lang;
  c: AtlasCopy;
  name: string;
  slash: (text: string) => string;
  desk: boolean;
  go: (t: AtlasTarget) => string;
}

export default function KnowledgeAtlas({ lang }: { lang: Lang }) {
  const arbor = useArbor();
  const { childProfile } = arbor;
  const query = useHashQuery();
  const composition = useComposition();
  const desk = composition === "desk";
  // The live index: eligible reads only (withdrawn / expired pilot reads are already gone).
  const index = useMemo(() => buildAtlasIndex(liveLearnCards()), []);
  const s = atlasStateOf(query, index);
  const depth = depthOf(s);
  const c = atlasCopy(lang);
  const gender = childProfile.gender ?? null;
  const slash = (text: string) => (lang === "he" ? resolveHebrewSlash(text, gender) : text);
  const firstName = (childProfile.name || "").split(" ")[0];
  const name = firstName ? isolate(firstName, lang) : slash(c.lens.names.child);
  const go = (t: AtlasTarget) => atlasHref({ lens: s.lens, ...t });
  const ctx: Ctx = { index, s, lang, c, name, slash, desk, go };

  // ── focus: down a level → the new level's heading; up a level → the control that opened the level we left ──
  const prev = useRef<{ depth: number; s: AtlasState } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const sig = `${s.lens}|${s.d}|${s.f}|${s.c}|${s.step}|${s.g}|${s.q}`;
  useEffect(() => {
    const p = prev.current;
    prev.current = { depth, s };
    const root = rootRef.current;
    if (!root) return;
    const focusKey = (key: string | null) => {
      if (!key) return false;
      const el = root.querySelector<HTMLElement>(`[data-atlas-key="${CSS.escape(key)}"]`);
      if (!el) return false;
      el.focus({ preventScroll: false });
      el.scrollIntoView?.({ block: "center" });
      return true;
    };
    if (!p) {
      if (returnFocusKey && focusKey(returnFocusKey)) { returnFocusKey = null; return; }
      if (depth > 1) root.querySelector<HTMLElement>("#atl-level-h")?.focus({ preventScroll: true });
      return;
    }
    if (depth < p.depth) { if (!focusKey(childKeyAt(p.s, depth))) root.querySelector<HTMLElement>("#atl-level-h")?.focus(); return; }
    if (depth !== p.depth || s.c !== p.s.c || s.f !== p.s.f || s.d !== p.s.d) {
      const h = root.querySelector<HTMLElement>("#atl-level-h");
      h?.focus({ preventScroll: true });
      h?.scrollIntoView?.({ block: "start", behavior: "auto" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  useEffect(() => { try { track("foryou_atlas_level", { level: String(depth) }); } catch { /* noop */ } }, [depth]);

  const domain = index.domain(s.d);
  const family = index.family(s.f);
  const card = index.card(s.c);

  return (
    <div ref={rootRef} className="atl" data-testid="knowledge-atlas" data-level={depth} data-lens={s.lens} dir={lang === "he" ? "rtl" : "ltr"}>
      <AtlasBar ctx={ctx} domain={domain} family={family} card={card} />
      {s.q ? <SearchResults ctx={ctx} /> : null}
      {!s.q && depth === 1 && <Overview ctx={ctx} />}
      {!s.q && depth >= 2 && domain && depth <= 3 && <DomainWorkspace ctx={ctx} domain={domain} family={family} />}
      {!s.q && depth >= 4 && domain && family && card && <ReadWorkspace ctx={ctx} domain={domain} family={family} card={card} />}
    </div>
  );
}

/* ── the bar: level, breadcrumb / up path, search, lens ────────────────────── */

function AtlasBar({ ctx, domain, family, card }: { ctx: Ctx; domain?: AtlasDomain; family?: AtlasFamily; card?: LearnCard }) {
  const { s, c, lang, go, index, slash } = ctx;
  const depth = depthOf(s);
  const [text, setText] = useState(s.q ?? "");
  useEffect(() => { setText(s.q ?? ""); }, [s.q]);
  const layer = domain ? index.layers.find((l) => l.id === domain.layer) : undefined;
  const crumbs: { label: string; href: string }[] = [{ label: c.mapRoot, href: go({}) }];
  if (domain) crumbs.push({ label: domain.label[lang], href: go({ d: domain.id }) });
  if (family) crumbs.push({ label: family.label[lang], href: go({ d: s.d, f: family.id }) });
  if (card) crumbs.push({ label: card.title[lang], href: go({ d: s.d, f: s.f, c: card.id, g: s.g }) });
  if (card && s.step === "do") crumbs.push({ label: c.levels[4], href: go({ d: s.d, f: s.f, c: card.id, step: "do", g: s.g }) });
  const upLabel = crumbs.length > 1 ? crumbs[crumbs.length - 2].label : null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    goToRoute("masterclasses", { ...paramsOf(go({ q: q || null })) });
  };
  return (
    <section className="atl-bar" aria-label={c.title}>
      <div className="atl-bar-top">
        <div className="atl-bar-title">
          <span className="atl-eyebrow">{layer ? layer.label[lang] : c.title}</span>
          <span className="atl-level" data-testid="atlas-level">{c.levelOf(c.levels[depth - 1], String(depth))}</span>
        </div>
        <div className="atl-lens" role="group" aria-label={c.lens.title}>
          {LENSES.map((l) => (
            <a key={l} href={atlasHref({ ...s, lens: l, step: s.step ?? undefined, d: s.d, f: s.f, c: s.c, q: s.q })} aria-current={s.lens === l ? "true" : undefined}
              className={s.lens === l ? "on" : undefined} data-testid={`atlas-lens-${l}`}>{slash(c.lens.names[l])}</a>
          ))}
        </div>
      </div>
      <div className="atl-bar-row">
        {depth > 1 && !s.q && upLabel && (
          <a className="atl-up" href={go(upOf(s))} data-testid="atlas-up" aria-label={c.up(upLabel)}>
            <Icon name="arrow_back" size={18} className="rtl:-scale-x-100" />
          </a>
        )}
        <nav className={`atl-crumbs${depth === 1 && !s.q ? " atl-sr" : ""}`} aria-label={c.crumbs}>
          <ol>
            {crumbs.map((x, i) => (
              <li key={x.href}>
                {i === crumbs.length - 1 && !s.q ? <span aria-current="location" dir="auto">{x.label}</span> : <a href={x.href} dir="auto">{x.label}</a>}
              </li>
            ))}
          </ol>
        </nav>
        <form className="atl-find" role="search" onSubmit={submit}>
          <label htmlFor="atl-find-in" className="atl-sr">{c.search.label}</label>
          <Icon name="search" size={18} />
          <input id="atl-find-in" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={c.search.placeholder} dir="auto" data-testid="atlas-search" />
          <button type="submit" className="atl-btn soft">{c.search.go}</button>
        </form>
      </div>
      <p className="atl-lens-hint">{slash(c.lens.hint[s.lens](ctx.name))}</p>
    </section>
  );
}

/** An atlas href back into goToRoute params. */
function paramsOf(href: string): Record<string, string> {
  const at = href.indexOf("?");
  return at < 0 ? {} : Object.fromEntries(new URLSearchParams(href.slice(at + 1)));
}

/* ── search: a question jumps to R3 or R4 ──────────────────────────────────── */

function SearchResults({ ctx }: { ctx: Ctx }) {
  const { index, s, c, lang, go } = ctx;
  const { seedCoach } = useArbor();
  const r = useMemo(() => searchAtlas(index, s.q ?? ""), [index, s.q]);
  const none = !r.reads.length && !r.families.length;
  return (
    <section className="atl-panel atl-results" aria-labelledby="atl-level-h" data-testid="atlas-results">
      <div className="atl-results-head">
        <h2 id="atl-level-h" tabIndex={-1} className="atl-h2" dir="auto">{c.search.results(s.q ?? "")}</h2>
        <a className="atl-btn" href={go({})}>{c.search.clear}</a>
      </div>
      {none ? (
        <div className="atl-empty" data-testid="atlas-search-none">
          <p className="atl-p" dir="auto">{c.search.none(s.q ?? "")}</p>
          <p className="atl-small">{c.search.noneLine}</p>
          <button type="button" className="atl-btn pri" onClick={() => { returnFocusKey = null; seedCoach({ prompt: s.q ?? "", source: "foryou-atlas-search" }); }}>
            <Icon name="auto_awesome" size={16} />{c.search.ask}
          </button>
        </div>
      ) : (
        <div className="atl-results-grid">
          {r.reads.length > 0 && (
            <div className="atl-col">
              <h3 className="atl-h3">{c.search.reads}</h3>
              <ul className="atl-rows">
                {r.reads.map(({ card, home }) => {
                  const d = index.domain(home.domainId)!;
                  const f = index.family(home.familyId)!;
                  return (
                    <li key={card.id}>
                      <a className="atl-row" href={go({ d: home.domainId, f: home.familyId, c: card.id })} data-testid={`atlas-result-${card.id}`}>
                        <span className="atl-row-k">{d.label[lang]} · {f.label[lang]}</span>
                        <b dir="auto">{card.title[lang]}</b>
                        <span className="atl-row-sub" dir="auto">{card.hook[lang]}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {r.families.length > 0 && (
            <div className="atl-col">
              <h3 className="atl-h3">{c.search.families}</h3>
              <ul className="atl-rows">
                {r.families.map((f) => (
                  <li key={f.id}>
                    <a className="atl-row" href={go({ d: f.domainId, f: f.id })}>
                      <span className="atl-row-k">{index.domain(f.domainId)!.label[lang]}</span>
                      <b>{f.label[lang]}</b>
                      <span className="atl-row-sub">{c.overview.reads(String(f.cards.length))}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ── R1: the whole map, then the person ────────────────────────────────────── */

function Overview({ ctx }: { ctx: Ctx }) {
  const { index, s, c, lang, go, slash } = ctx;
  const front = s.lens;
  const self = index.layers.find((l) => l.id === "self")!;
  return (
    <div className="atl-r1">
      <h2 id="atl-level-h" tabIndex={-1} className="atl-sr">{c.levels[0]}</h2>
      <div className="atl-layers" data-testid="atlas-overview">
        {index.layers.map((layer) => {
          const on = layer.id === front;
          const reads = new Set(layer.domains.flatMap((d) => d.cardIds)).size;
          return (
            <section key={layer.id} className={`atl-layer tone-${layer.id}${on ? " front" : ""}`} aria-labelledby={`atl-layer-${layer.id}`} data-testid={`atlas-layer-${layer.id}`} data-front={on ? "true" : undefined}>
              <header className="atl-layer-head">
                <span className="atl-layer-n" aria-hidden="true">{layer.n}</span>
                <div className="atl-col">
                  <h3 id={`atl-layer-${layer.id}`} className="atl-layer-t">{slash(layer.label[lang])}</h3>
                  <p className="atl-layer-b">{slash(layer.blurb[lang])}</p>
                </div>
                <span className="atl-layer-meta">
                  {on && <span className="atl-front-tag">{c.overview.foreground}</span>}
                  <span>{c.overview.domainsReads(String(layer.domains.length), String(reads))}</span>
                </span>
              </header>
              <ul className={`atl-tiles${layer.id === "child" ? " eight" : ""}`}>
                {layer.domains.map((d) => (
                  <li key={d.id}>
                    <a className={`atl-tile${d.available ? "" : " none"}`} href={go({ d: d.id })} data-atlas-key={`d:${d.id}`} data-testid={`atlas-node-${d.id}`}>
                      <span className="atl-tile-ic" aria-hidden="true"><Icon name={d.icon} size={18} /></span>
                      <span className="atl-tile-txt">
                        <b>{d.label[lang]}</b>
                        <span>{d.available ? `${c.overview.reads(String(d.cardIds.length))} · ${c.overview.families(String(d.families.length))}` : slash(c.overview.unavailable)}</span>
                      </span>
                      {on && d.families.length > 0 && (
                        <span className="atl-tile-fams" aria-hidden="true">
                          {d.families.slice(0, 4).map((f) => <span key={f.id}>{f.label[lang]}</span>)}
                        </span>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <section className="atl-person" aria-labelledby="atl-person-t" data-testid="atlas-person">
        <div className="atl-person-head">
          <span className="atl-eyebrow">{c.person.eyebrow}</span>
          <h3 id="atl-person-t" className="atl-person-t">{c.person.title}</h3>
          <p className="atl-p">{slash(c.person.line)}</p>
        </div>
        <AtlasFigure domains={self.domains} c={c} lang={lang} hrefOf={(id) => go({ d: id })} />
        <div className="atl-through">
          <span className="atl-small">{c.person.through}</span>
          <div className="atl-row-wrap">
            <a className={`atl-btn tone-family${s.lens === "family" ? " on" : ""}`} href={atlasHref({ lens: "family" })} data-testid="atlas-through-family">
              <Icon name="diversity_3" size={16} />{c.person.family}
            </a>
            <a className={`atl-btn tone-child${s.lens === "child" ? " on" : ""}`} href={atlasHref({ lens: "child" })} data-testid="atlas-through-child">
              <Icon name="child_care" size={16} />{slash(c.person.child)}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ── R2 + R3: the domain workspace (landscape) ─────────────────────────────── */

function DomainWorkspace({ ctx, domain, family }: { ctx: Ctx; domain: AtlasDomain; family?: AtlasFamily }) {
  const { index, s, c, lang, go, slash, name } = ctx;
  const { seedCoach } = useArbor();
  const askAbout = useAskAbout();
  const layer = index.layers.find((l) => l.id === domain.layer)!;
  const cards = domain.cardIds.map((id) => index.card(id)!).filter(Boolean);
  const span = ageSpan(cards);
  const orgs = [...new Set(cards.flatMap((k) => briefSources(k.category).map((x) => x.org)))].slice(0, 4);
  const neighbours = domainNeighbours(index, domain.id);
  const first = (family?.cards ?? domain.families[0]?.cards ?? [])[0];
  const total = Math.max(1, domain.cardIds.length);
  const askLabel = domain.label[lang];
  // A child-area domain IS a My child area: Ask Arbor carries its "About" chip. Self/family domains have no object kind: prefill only.
  const ask = () => {
    returnFocusKey = "do:ask";
    const prompt = c.askPrompt[s.lens](askLabel, name);
    if (domain.area) askAbout({ kind: "area", id: domain.area }, prompt, "foryou-atlas-domain");
    else seedCoach({ prompt, source: "foryou-atlas-domain" });
  };

  return (
    <div className={`atl-ws tone-${domain.layer}`} data-testid="atlas-domain" data-domain={domain.id}>
      <div className="atl-ws-main">
        <header className="atl-ws-head">
          <span className="atl-eyebrow">{slash(layer.label[lang])} · {c.levels[1]}</span>
          <h2 id={family ? "atl-domain-h" : "atl-level-h"} tabIndex={-1} className="atl-h1">
            <span className="atl-h1-ic" aria-hidden="true"><Icon name={domain.icon} size={24} /></span>{domain.label[lang]}
          </h2>
          <p className="atl-lede">{slash(domain.blurb[lang])}</p>
          <p className="atl-question" dir="auto">{slash(domain.question[lang])}</p>
        </header>

        {domain.area && <AreaRecordStrip ctx={ctx} area={domain.area} />}

        {domain.families.length > 0 ? (
          <section className="atl-regions-wrap" aria-labelledby="atl-regions-t">
            <div className="atl-sec-head">
              <h3 id="atl-regions-t" className="atl-hd"><i />{c.r2.regions}</h3>
              <span className="atl-small">{c.r2.regionsHint}</span>
            </div>
            <ul className={`atl-regions${family ? " has-sel" : ""}`} data-testid="atlas-regions">
              {domain.families.map((f) => {
                const sel = family?.id === f.id;
                return (
                  <li key={f.id} style={{ flexGrow: f.cards.length, flexBasis: `${Math.max(26, Math.round((f.cards.length / total) * 100) - 4)}%` }}>
                    <a className={`atl-region${sel ? " sel" : ""}`} href={go({ d: domain.id, f: f.id })} aria-current={sel ? "true" : undefined}
                      data-atlas-key={`f:${f.id}`} data-testid={`atlas-region-${f.id}`}>
                      <span className="atl-region-top">
                        <b>{f.label[lang]}</b>
                        <span className="atl-region-n">{c.overview.reads(String(f.cards.length))}</span>
                      </span>
                      <span className="atl-region-b">{slash(f.blurb[lang])}</span>
                      <span className="atl-dots" aria-hidden="true">{f.cards.map((k) => <i key={k.id} />)}</span>
                      <span className="atl-region-marks" aria-hidden="true">
                        {f.cards.slice(0, 3).map((k) => <span key={k.id} dir="auto">{k.title[lang]}</span>)}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          <p className="atl-empty" data-testid="atlas-domain-empty">{slash(c.r2.noReadsArea)}</p>
        )}

        {family && <FamilyPanel ctx={ctx} domain={domain} family={family} />}
      </div>

      <aside className="atl-ws-aside" aria-label={domain.label[lang]}>
        <section className="atl-insp">
          <h3 className="atl-hd"><i />{c.r2.isTitle}</h3>
          <p className="atl-p">{c.r2.isLine(slash(layer.label[lang]), domain.families.map((f) => f.label[lang]).join(" · ") || "—")}</p>
          <h3 className="atl-hd"><i />{c.r2.knownTitle}</h3>
          <p className="atl-p" data-testid="atlas-known">
            {span ? c.r2.known(String(cards.length), c.overview.families(String(domain.families.length)), slash(c.r3.ages(String(span.min), String(span.max)).toLowerCase())) : slash(c.r2.noReadsArea)}
            {orgs.length > 0 && <> {c.r2.drawnFrom(orgs.join(", "))}</>}
          </p>
          <h3 className="atl-hd"><i />{c.r2.notKnownTitle}</h3>
          <p className="atl-p" data-testid="atlas-unknown">{domain.layer === "child" ? slash(c.r2.notKnownChild(name)) : c.r2.notKnownSelf}</p>
          <p className="atl-small">{c.r2.editorial}</p>
        </section>
        <section className="atl-insp">
          <h3 className="atl-hd"><i />{c.r2.connectsTitle}</h3>
          {neighbours.length ? (
            <ul className="atl-links" data-testid="atlas-neighbours">
              {neighbours.map(({ domain: o, shared }) => (
                <li key={o.id}>
                  <a href={go({ d: o.id })} className={`atl-link tone-${o.layer}`}>
                    <span className="atl-link-ic" aria-hidden="true"><Icon name={o.icon} size={16} /></span>
                    <span className="atl-col"><b>{o.label[lang]}</b><span className="atl-small">{c.r2.inCommon(String(shared))}</span></span>
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="atl-small">{c.r2.noConnects}</p>}
        </section>
        <section className="atl-insp atl-do" data-testid="atlas-do">
          <h3 className="atl-hd"><i />{c.r2.doTitle}</h3>
          {first && (
            <a className="atl-btn pri wide" href={go({ d: domain.id, f: index.homes(first.id).find((h) => h.domainId === domain.id)?.familyId, c: first.id })} data-testid="atlas-start-read">
              <Icon name="menu_book" size={16} /><span className="atl-ell" dir="auto">{c.r2.startWith}</span>
            </a>
          )}
          <button type="button" className="atl-btn wide" onClick={ask} data-atlas-key="do:ask" data-testid="atlas-ask-domain">
            <Icon name="auto_awesome" size={16} /><span className="atl-ell">{c.r2.ask(askLabel)}</span>
          </button>
          {domain.area ? (
            <a className="atl-btn wide" href={`#${areaPageHash(domain.area)}`} data-testid="atlas-open-area">
              <Icon name={domain.icon} size={16} />{slash(c.r2.openArea(shortArea(domain.area, lang)))}
            </a>
          ) : (
            <a className="atl-btn wide" href="#/masterclasses?view=playbook"><Icon name="bookmark" size={16} />{c.r2.playbook}</a>
          )}
        </section>
      </aside>
    </div>
  );
}

/** Landscape record strip: the area's own kept count, from the same record My child reads (counts only). */
function AreaRecordStrip({ ctx, area }: { ctx: Ctx; area: DomainId }) {
  const { c, lang, slash } = ctx;
  const { milestones, behaviorLogs } = useArbor();
  const observations = useObservations();
  const leaves = useMemo(() => portraitLeaves(observations, milestones ?? [], behaviorLogs ?? [], new Date()), [observations, milestones, behaviorLogs]);
  const count = keptByArea(leaves)[area];
  const short = shortArea(area, lang);
  return (
    <section className="atl-insp atl-record wide" data-testid="atlas-record" aria-label={slash(c.r2.recordTitle)}>
      <div className="atl-record-side">
        <h3 className="atl-hd"><i />{slash(c.r2.recordTitle)}</h3>
        <p className="atl-record-n">{count ? c.r2.recordCount(String(count), short) : c.r2.recordNone(short)}</p>
        <a className="atl-btn" href={`#${areaPageHash(area)}`}>{c.r2.recordOpen(short)}</a>
        {count > 0 && (
          <a className="atl-btn" href={`#${areaHashWith(area, { mode: "timeline" })}`} data-testid="atlas-record-timeline">
            <Icon name="history" size={16} />{c.r2.recordOverTime}
          </a>
        )}
      </div>
      <div className="atl-col">
        <span className="atl-small">{c.r2.tracks}</span>
        <ul className="atl-subs">
          {domainDef(area).subAreas.map((id) => <li key={id}>{SUB_AREA_NAME[id]?.[lang] ?? id}</li>)}
        </ul>
      </div>
    </section>
  );
}

/** R3: a concept family, opened in place under the landscape. */
function FamilyPanel({ ctx, domain, family }: { ctx: Ctx; domain: AtlasDomain; family: AtlasFamily }) {
  const { c, lang, go, s, slash } = ctx;
  return (
    <section className="atl-family" aria-labelledby="atl-level-h" data-testid="atlas-family" data-family={family.id}>
      <span className="atl-eyebrow">{c.levels[2]} · {domain.label[lang]}</span>
      <h3 id="atl-level-h" tabIndex={-1} className="atl-h2">{c.r3.title(family.label[lang])}</h3>
      <p className="atl-p">{slash(family.blurb[lang])}</p>
      {s.dropped && <p className="atl-note" role="status" data-testid="atlas-withdrawn">{c.r3.withdrawn}</p>}
      <ol className="atl-concepts">
        {family.cards.map((k, i) => (
          <li key={k.id}>
            <a className="atl-concept" href={go({ d: domain.id, f: family.id, c: k.id })} data-atlas-key={`c:${k.id}`} data-testid={`atlas-concept-${k.id}`}>
              <span className="atl-concept-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <span className="atl-col">
                <b dir="auto">{k.title[lang]}</b>
                <span className="atl-row-sub" dir="auto">{k.hook[lang]}</span>
                <span className="atl-meta">{c.r3.ages(String(k.ageMin), String(k.ageMax))} · {c.r3.min(String(k.minutes))}</span>
              </span>
              <Icon name="chevron_right" size={18} className="rtl:-scale-x-100 atl-chev" />
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ── R4 + R5: one read, its connections, and what to do ───────────────────── */

function ReadWorkspace({ ctx, domain, family, card }: { ctx: Ctx; domain: AtlasDomain; family: AtlasFamily; card: LearnCard }) {
  const { index, s, c, lang, go, slash, name } = ctx;
  const conns = useMemo(() => connectionsFor(index, card.id, { familyId: family.id, domainId: domain.id }), [index, card.id, family.id, domain.id]);
  const sources = briefSources(card.category);
  const shelf = learnCategoryById(card.category);
  const pilot = isLearnPilotCard(card.id);
  const doing = s.step === "do";
  return (
    <div className={`atl-ws tone-${domain.layer}`} data-testid={doing ? "atlas-apply" : "atlas-read"} data-card={card.id}>
      <div className="atl-ws-main">
        <header className="atl-ws-head atl-read-head">
          <span className="atl-eyebrow">{domain.label[lang]} · {family.label[lang]} · {doing ? c.levels[4] : c.levels[3]}</span>
          <h2 id="atl-level-h" tabIndex={-1} className="atl-h1" dir="auto">{doing ? slash(c.r5.tryToday) : card.title[lang]}</h2>
          {doing ? <p className="atl-lede" dir="auto">{card.title[lang]}</p> : <p className="atl-lede" dir="auto">{card.hook[lang]}</p>}
        </header>
        {doing ? <ApplyPanel ctx={ctx} card={card} /> : (
          <>
            <section className="atl-how" aria-labelledby="atl-how-t">
              <h3 id="atl-how-t" className="atl-hd"><i />{c.r4.how}</h3>
              <ol className="atl-points">
                {card.keyPoints.slice(0, 3).map((k, i) => <li key={i} dir="auto">{slash(k[lang])}</li>)}
              </ol>
              <p className="atl-lensline">{slash(c.r4.lensLine[s.lens](name))}</p>
              <a className="atl-btn pri" href={go({ d: domain.id, f: family.id, c: card.id, step: "do", g: s.g })} data-atlas-key="step:do" data-testid="atlas-try">
                {c.r4.next}<Icon name="arrow_forward" size={16} className="rtl:-scale-x-100" />
              </a>
            </section>
            <Connections ctx={ctx} card={card} conns={conns} domain={domain} family={family} />
          </>
        )}
      </div>
      <aside className="atl-ws-aside" aria-label={c.r4.sourceTitle}>
        <section className="atl-insp" data-testid="atlas-source">
          <h3 className="atl-hd"><i />{c.r4.sourceTitle}</h3>
          <dl className="atl-dl">
            <dt>{c.r4.shelf}</dt><dd>{shelf.label[lang]}</dd>
            <dt>{c.r4.ages}</dt><dd>{c.r3.ages(String(card.ageMin), String(card.ageMax))}</dd>
            <dt>{c.r4.status}</dt><dd>{pilot ? c.r4.pilot(fmtDate(LEARN_PILOT.expiresAt, lang)) : c.r4.approved}</dd>
            <dt>{c.r4.sources}</dt>
            <dd><ul className="atl-src">{sources.map((x) => <li key={x.title}><b>{x.org}</b> <span dir="auto">{x.title}{x.year && !x.title.includes(String(x.year)) ? ` (${x.year})` : ""}</span></li>)}</ul></dd>
          </dl>
          <p className="atl-small">{slash(c.r4.summary)}</p>
          <p className="atl-small">{c.r4.connectionsLine}</p>
        </section>
        {!doing && (
          <section className="atl-insp atl-do">
            <h3 className="atl-hd"><i />{c.r2.doTitle}</h3>
            <ApplyActions ctx={ctx} card={card} compact />
          </section>
        )}
      </aside>
    </div>
  );
}

const KIND_ICON: Record<AtlasConnection["kind"], string> = { family: "hub", concern: "link", area: "spa" };

function connLabel(ctx: Ctx, x: AtlasConnection): string {
  const { c, lang } = ctx;
  if (x.kind === "family") return c.r4.kind.family;
  if (x.kind === "concern") return c.r4.kind.topic(c.topics[x.topic!] ?? x.topic!);
  return c.r4.kind.area(shortArea(x.area!, lang));
}

function Connections({ ctx, card, conns, domain, family }: { ctx: Ctx; card: LearnCard; conns: AtlasConnection[]; domain: AtlasDomain; family: AtlasFamily }) {
  const { s, c, lang, go } = ctx;
  const list = s.g === "list";
  const hrefOf = (x: AtlasConnection) => go({ d: x.home.domainId, f: x.home.familyId, c: x.card.id, g: s.g });
  // Node positions on an ellipse around the selected read (percent of the stage).
  const pos = (i: number, n: number) => {
    const a = (-90 + (360 / n) * i + (n % 2 ? 0 : 360 / n / 2)) * (Math.PI / 180);
    const x = 50 + 38 * Math.cos(a) * (lang === "he" ? -1 : 1);
    const y = 50 + 40 * Math.sin(a);
    return { x, y };
  };
  return (
    <section className="atl-conns" aria-labelledby="atl-conns-t" data-testid="atlas-connections" data-view={list ? "list" : "map"}>
      <div className="atl-sec-head">
        <h3 id="atl-conns-t" className="atl-hd"><i />{c.r4.connections}</h3>
        <div className="atl-seg" role="group" aria-label={c.r4.views}>
          <a href={go({ d: domain.id, f: family.id, c: card.id, g: "map" })} aria-current={!list ? "true" : undefined} data-testid="atlas-view-map"><Icon name="hub" size={16} />{c.r4.graph}</a>
          <a href={go({ d: domain.id, f: family.id, c: card.id, g: "list" })} aria-current={list ? "true" : undefined} data-testid="atlas-view-list"><Icon name="list" size={16} />{c.r4.list}</a>
        </div>
      </div>
      <p className="atl-small">{c.r4.connectionsLine}</p>
      {!conns.length ? <p className="atl-empty">{c.r4.noConnections}</p> : list ? (
        <ul className="atl-rows" data-testid="atlas-conn-list">
          {conns.map((x) => (
            <li key={x.card.id}>
              <a className={`atl-row kind-${x.kind}`} href={hrefOf(x)} data-atlas-key={`c:${x.card.id}`}>
                <span className="atl-row-k"><Icon name={KIND_ICON[x.kind]} size={14} />{connLabel(ctx, x)}</span>
                <b dir="auto">{x.card.title[lang]}</b>
                <span className="atl-row-sub" dir="auto">{x.card.hook[lang]}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <div className="atl-stage" data-testid="atlas-conn-map">
          <svg className="atl-stage-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {conns.map((x, i) => { const p = pos(i, conns.length); return <line key={x.card.id} className={`edge kind-${x.kind}`} x1="50" y1="50" x2={p.x} y2={p.y} vectorEffect="non-scaling-stroke" />; })}
          </svg>
          <div className="atl-node center" aria-hidden="true">
            <span className="atl-node-k">{c.r4.center}</span>
            <b dir="auto">{card.title[lang]}</b>
          </div>
          <ul className="atl-stage-nodes" aria-label={c.r4.connections}>
            {conns.map((x, i) => {
              const p = pos(i, conns.length);
              return (
                <li key={x.card.id} style={{ insetInlineStart: `${lang === "he" ? 100 - p.x : p.x}%`, top: `${p.y}%` }}>
                  <a className={`atl-node kind-${x.kind}`} href={hrefOf(x)} data-atlas-key={`c:${x.card.id}`} data-testid={`atlas-conn-${x.card.id}`}>
                    <span className="atl-node-k"><Icon name={KIND_ICON[x.kind]} size={12} />{connLabel(ctx, x)}</span>
                    <b dir="auto">{x.card.title[lang]}</b>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

/** R5 body: the read's one thing to try and the existing owner actions. */
function ApplyPanel({ ctx, card }: { ctx: Ctx; card: LearnCard }) {
  const { c, lang, go, s, slash } = ctx;
  return (
    <section className="atl-apply" aria-label={c.r5.eyebrow}>
      <blockquote className="atl-try" dir="auto">{slash(card.tryToday[lang])}</blockquote>
      <ApplyActions ctx={ctx} card={card} />
      <p className="atl-small">{slash(c.r5.askNote)}</p>
      <a className="atl-btn" href={go({ d: s.d, f: s.f, c: card.id, g: s.g })}>
        <Icon name="arrow_back" size={16} className="rtl:-scale-x-100" />{c.r5.back}
      </a>
    </section>
  );
}

/** The read's existing owners: the Learn reader, Add to today (the reader's own write), Ask Arbor (prefill only). */
function ApplyActions({ ctx, card, compact }: { ctx: Ctx; card: LearnCard; compact?: boolean }) {
  const { c, lang, s } = ctx;
  const { requestLearnRead, acceptTodayAction, actionLoop, actionLoopConfirmed } = useArbor();
  const askAbout = useAskAbout();
  const tryText = card.tryToday[lang].trim();
  const taken = (actionLoop ?? []).some((a) => a.source === "learn-read" && a.recommendation === tryText);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const added = state === "saved" || (state === "idle" && taken && actionLoopConfirmed === true);
  const listed = !added && state === "idle" && taken;
  const add = () => {
    if (taken || state === "saving") return;
    setState("saving");
    Promise.resolve(acceptTodayAction(tryText, "tiny", "learn-read")).then(
      () => { if (mounted.current) setState("saved"); },
      () => { if (mounted.current) setState("failed"); },
    );
    try { track("learn_add_today", { card: card.id, source: "foryou-atlas" }); } catch { /* noop */ }
  };
  const open = () => { returnFocusKey = "act:open"; requestLearnRead({ cardId: card.id, source: "foryou-atlas" }); };
  const ask = () => { returnFocusKey = "act:ask"; askAbout({ kind: "learn", id: card.id }, card.ask[lang], "foryou-atlas-read"); };
  const doing = s.step === "do";
  return (
    <div className={`atl-actions${compact ? " compact" : ""}`} data-testid={compact ? "atlas-actions-aside" : "atlas-actions"}>
      {(doing || compact) && (
        <button type="button" className={`atl-btn${doing ? " pri" : ""} wide`} onClick={add} disabled={added || listed || state === "saving"} aria-live="polite" data-testid="atlas-add-today">
          <Icon name={added ? "task_alt" : "add_task"} size={16} />
          {state === "saving" ? c.r5.adding : added ? c.r5.added : listed ? c.r5.listed : c.r5.add}
        </button>
      )}
      <button type="button" className="atl-btn wide" onClick={open} data-atlas-key="act:open" data-testid="atlas-open-read">
        <Icon name="menu_book" size={16} />{c.r5.open}
      </button>
      <button type="button" className="atl-btn wide" onClick={ask} data-atlas-key="act:ask" data-testid="atlas-ask-read">
        <Icon name="auto_awesome" size={16} /><span className="atl-ell">{c.r5.ask}</span>
      </button>
      {state === "failed" && <p className="atl-note" role="alert">{c.r5.failed}</p>}
    </div>
  );
}
