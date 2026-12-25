import React, { useEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useHashQuery } from "../../../hooks/useHashQuery";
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
import { DOMAIN_ART, GUIDANCE_ART, TOGETHER_ART, type ParentArt } from "../../../lib/parentArt";
import { domainSoft } from "../../../lib/domains/visuals";
import { AreaForm } from "../AreaForm";
import { AtlasFigure } from "./AtlasFigure";
import { atlasCopy, type AtlasCopy, type AtlasLens } from "./atlasCopy";
import { ageSpan, buildAtlasIndex, connectionsFor, domainNeighbours, type AtlasConnection, type AtlasDomain, type AtlasFamily, type AtlasIndex } from "./atlasIndex";
import { LENSES, atlasHref, atlasStateOf, depthOf, type AtlasState, type AtlasTarget } from "./atlasRoute";
import { useAtlasNavigation } from "./useAtlasNavigation";
import { searchAtlas } from "./atlasSearch";
import "./atlas.css";
import { AtlasHandoff } from "./AtlasHandoff";
import { AtlasNoteHint } from "./AtlasNote";

/** V16 Atlas. The hash owns the five content levels. Search, focus and a
 * single resumable read belong to the current child’s open Atlas. */
type Lang = "en" | "he";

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
  remember: (key: string) => void;
}

export default function KnowledgeAtlas({ lang, query: pageQuery }: {
  lang: Lang;
  /** The host page's own hash query: its head and this map must change in one commit, or Back restores the scroll against the wrong head. */
  query?: URLSearchParams;
}) {
  const { childProfile } = useArbor();
  const ownQuery = useHashQuery();
  const query = pageQuery ?? ownQuery;
  const desk = useComposition() === "desk";
  // A tab can outlive a pilot window. Refresh at expiry, on return to the
  // window and on every navigation. The catalogue itself stays read-only.
  const [revision, refresh] = React.useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const until = Date.parse(LEARN_PILOT.expiresAt) - Date.now();
    const timer = until > 0 ? setTimeout(refresh, Math.min(until, 2_147_483_647)) : undefined;
    window.addEventListener("focus", refresh);
    return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); };
  }, [revision]);
  const index = useMemo(() => buildAtlasIndex(liveLearnCards()), [revision, query.toString()]);
  const s = atlasStateOf(query, index);
  const depth = depthOf(s);
  const c = atlasCopy(lang);
  const slash = (text: string) => (lang === "he" ? resolveHebrewSlash(text, childProfile.gender ?? null) : text);
  const firstName = (childProfile.name || "").split(" ")[0];
  const name = firstName ? isolate(firstName, lang) : slash(c.lens.names.child);
  const go = (t: AtlasTarget) => atlasHref({ lens: s.lens, ...t, q: null });
  const active = query.get("view") === "atlas";
  const { rootRef, parent, remember, capture } = useAtlasNavigation(s, childProfile.id, active);
  const ctx: Ctx = { index, s, lang, c, name, slash, desk, go, remember };
  // Honour existing deep links, but never put new typed questions in the hash.
  const [text, setText] = useState(s.q ?? "");
  useEffect(() => { if (s.q) setText(s.q); }, [s.q]);
  const resume = useRef<AtlasTarget | null>(null);
  useEffect(() => {
    if (s.c) resume.current = { lens: s.lens, d: s.d, f: s.f, c: s.c, g: s.g };
  }, [s.lens, s.d, s.f, s.c, s.g]);
  useEffect(() => {
    if (active) track("foryou_atlas_level", { level: String(depth) });
  }, [active, depth]);

  const domain = index.domain(s.d);
  const family = index.family(s.f);
  const card = index.card(s.c);
  const escape = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented || e.nativeEvent.isComposing || (e.target as Element).closest('[role="dialog"],dialog')) return;
    if (depth > 1) window.location.hash = parent;
    else if (text) {
      setText("");
      rootRef.current?.querySelector<HTMLInputElement>("#atl-find-in")?.focus();
    } else {
      const topics = rootRef.current?.querySelector<HTMLDetailsElement>("details[open]");
      if (!topics) return;
      topics.open = false;
      topics.querySelector("summary")?.focus();
    }
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div ref={rootRef} className="atl" data-testid="knowledge-atlas" data-level={depth} data-lens={s.lens}
      dir={lang === "he" ? "rtl" : "ltr"} onClickCapture={capture} onKeyDown={escape}>
      {depth > 1 && <AtlasBar ctx={ctx} domain={domain} family={family} card={card} parent={parent} />}
      {s.dropped && !family && <p className="atl-note" role="status" data-testid="atlas-withdrawn">{c.r3.withdrawn}</p>}
      {depth === 1 && <Overview ctx={ctx} text={text} setText={setText} resume={resume.current} />}
      {depth >= 2 && domain && depth <= 3 && <DomainWorkspace ctx={ctx} domain={domain} family={family} />}
      {depth >= 4 && domain && family && card && <ReadWorkspace ctx={ctx} domain={domain} family={family} card={card} />}
    </div>
  );
}

/** A topic's picture: a child area has its own form, the other two views share their layer's. */
const topicArt = (d: AtlasDomain): ParentArt => (d.area ? DOMAIN_ART[d.area] : d.layer === "family" ? TOGETHER_ART : GUIDANCE_ART);
const topicGround = (d: AtlasDomain): React.CSSProperties => (d.area ? { "--atl-ground": domainSoft(d.area) } as React.CSSProperties : {});

function LensPicker({ ctx }: { ctx: Ctx }) {
  const { s, c, go, slash } = ctx;
  return (
    <div className="atl-lens" role="group" aria-label={c.lens.title}>
      {LENSES.map((lens) => (
        <a key={lens} href={go({ ...s, lens })} aria-current={s.lens === lens ? "true" : undefined}
          className={s.lens === lens ? "on" : undefined} data-testid={`atlas-lens-${lens}`}>{slash(c.lens.names[lens])}</a>
      ))}
    </div>
  );
}

function AtlasBar({ ctx, domain, family, card, parent }: {
  ctx: Ctx; domain?: AtlasDomain; family?: AtlasFamily; card?: LearnCard; parent: string;
}) {
  const { s, c, lang, go } = ctx;
  const depth = depthOf(s);
  const crumbs = [{ label: c.mapRoot, href: go({}) }];
  if (domain) crumbs.push({ label: domain.label[lang], href: go({ d: domain.id }) });
  if (family) crumbs.push({ label: family.label[lang], href: go({ d: s.d, f: family.id }) });
  if (card) crumbs.push({ label: card.title[lang], href: go({ d: s.d, f: s.f, c: card.id, g: s.g }) });
  if (card && s.step === "do") crumbs.push({ label: c.levels[4], href: go(s) });
  const backLabel = crumbs.find((x) => x.href === parent)?.label;
  return (
    <section className="atl-bar" aria-label={c.title}>
      <div className="atl-bar-top">
        <span className="atl-level" data-testid="atlas-level">{c.levelOf(c.levels[depth - 1], String(depth))}</span>
        <LensPicker ctx={ctx} />
      </div>
      <div className="atl-bar-row">
        <a className="atl-up" href={parent} data-testid="atlas-up" aria-label={backLabel ? c.up(backLabel) : c.back}>
          <Icon name="arrow_back" size={18} className="rtl:-scale-x-100" />
        </a>
        <nav className="atl-crumbs" aria-label={c.crumbs}>
          <ol>
            {crumbs.map((x, i) => (
              <li key={x.href}>
                {i === crumbs.length - 1 ? <span aria-current="location" dir="auto">{x.label}</span> : <a href={x.href} dir="auto">{x.label}</a>}
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </section>
  );
}

/* ── search: a question jumps to R3 or R4 ──────────────────────────────────── */

function SearchResults({ ctx, q, clear }: { ctx: Ctx; q: string; clear: () => void }) {
  const { index, s, c, lang, go } = ctx;
  const { seedCoach } = useArbor();
  const r = useMemo(() => searchAtlas(index, q, 6, s.lens), [index, q, s.lens]);
  const none = !r.domains.length && !r.reads.length && !r.families.length;
  return (
    <section className="atl-results" aria-labelledby="atl-results-h" data-testid="atlas-results">
      <div className="atl-results-head">
        <h3 id="atl-results-h" className="atl-h2" role="status">{c.search.results(isolate(q, lang))}</h3>
        <button type="button" className="atl-btn" onClick={clear}>{c.search.clear}</button>
      </div>
      {none ? (
        <div className="atl-empty" data-testid="atlas-search-none">
          <p className="atl-p" dir="auto">{c.search.none(isolate(q, lang))}</p>
          <p className="atl-small">{c.search.noneLine}</p>
          <button type="button" className="atl-btn pri" data-atlas-key="search:ask" onClick={() => { ctx.remember("search:ask"); seedCoach({ prompt: q, source: "foryou-atlas-search" }); }}>
            <Icon name="auto_awesome" size={16} />{c.search.ask}
          </button>
        </div>
      ) : (
        <div className="atl-results-grid">
          {r.domains.length > 0 && (
            <div className="atl-col atl-domain-results">
              <h3 className="atl-h3">{c.search.topics}</h3>
              <ul className="atl-rows">
                {r.domains.map((d) => (
                  <li key={d.id}>
                    <a className="atl-row" href={go({ d: d.id })} data-atlas-key={`result:d:${d.id}`} data-testid={`atlas-result-${d.id}`}>
                      <b>{d.label[lang]}</b>
                      <span className="atl-small">{c.overview.reads(String(d.cardIds.length))}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.reads.length > 0 && (
            <div className="atl-col">
              <h3 className="atl-h3">{c.search.reads}</h3>
              <ul className="atl-rows">
                {r.reads.map(({ card, home }) => {
                  const d = index.domain(home.domainId)!;
                  const f = index.family(home.familyId)!;
                  return (
                    <li key={card.id}>
                      <a className="atl-row" href={go({ d: home.domainId, f: home.familyId, c: card.id })} data-atlas-key={`result:c:${card.id}`} data-testid={`atlas-result-${card.id}`}>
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
                    <a className="atl-row" href={go({ d: f.domainId, f: f.id })} data-atlas-key={`result:f:${f.id}`} data-testid={`atlas-result-${f.id}`}>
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

/** R1 uses one DOM tree: the search moves into the desktop rail, and the
 * secondary destinations follow the topics on a narrow phone or split view. */
function Overview({ ctx, text, setText, resume }: {
  ctx: Ctx; text: string; setText: (value: string) => void; resume: AtlasTarget | null;
}) {
  const { index, s, c, lang, go, slash } = ctx;
  const layer = index.layers.find((l) => l.id === s.lens)!;
  const domains = layer.domains.filter((d) => d.available);
  const count = index.layers.flatMap((l) => l.domains).filter((d) => d.available).length;
  const previous = resume && index.homes(resume.c ?? "").some((h) => h.domainId === resume.d && h.familyId === resume.f)
    ? index.card(resume.c) : undefined;
  const q = text.trim();
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLElement>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = body.current?.querySelector<HTMLAnchorElement>(".atl-results a");
    if (result) result.click();
    else input.current?.focus();
  };
  return (
    <div className="atl-r1" data-testid="atlas-overview">
      <header className="atl-intro">
        <h2 className="atl-h2" id="atl-level-h" tabIndex={-1}>{c.lens.question}</h2>
        <LensPicker ctx={ctx} />
      </header>
      <form className="atl-search" role="search" onSubmit={submit}>
        <label htmlFor="atl-find-in" className="atl-h2">{c.search.label}</label>
        <div className="atl-find">
          <Icon name="search" size={18} />
          <input ref={input} className="field-bare" id="atl-find-in" type="search" value={text} onChange={(e) => setText(e.target.value)}
            placeholder={c.search.placeholder} dir="auto" autoComplete="off" data-testid="atlas-search" />
          <button type="submit" className="atl-btn soft">{c.search.go}</button>
        </div>
      </form>
      <section ref={body} className={`atl-primary tone-${s.lens}`} aria-label={slash(c.lens.names[s.lens])}>
        {q ? <SearchResults ctx={ctx} q={q} clear={() => { setText(""); input.current?.focus(); }} /> :
          s.lens === "self" ? (
            <div className="atl-person" data-testid="atlas-person">
              <AtlasFigure domains={domains} c={c} lang={lang} hrefOf={(id) => go({ d: id })} />
            </div>
          ) : (
            <div className={s.lens === "family" ? "atl-together" : undefined}>
            {s.lens === "family" && <span className="atl-together-art"><AreaForm art={TOGETHER_ART} width={ctx.desk ? 250 : 190} ratio={0.62} zoom={1} /></span>}
            <ul className={`atl-tiles${s.lens === "child" ? " has-art" : ""}`}>
              {domains.map((d) => (
                <li key={d.id}>
                  <a className="atl-tile" style={topicGround(d)} href={go({ d: d.id })} data-atlas-key={`d:${d.id}`} data-testid={`atlas-node-${d.id}`}>
                    {d.area
                      ? <span className="atl-tile-art"><AreaForm art={topicArt(d)} width={ctx.desk ? 116 : 100} ratio={0.76} zoom={1} /></span>
                      : <span className="atl-tile-ic" aria-hidden="true"><Icon name={d.icon} size={20} /></span>}
                    <span className="atl-col">
                      <b>{d.area ? shortArea(d.area, lang) : d.label[lang]}</b>
                      <span className="atl-small">{c.overview.reads(String(d.cardIds.length))}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            </div>
          )}
      </section>
      <aside className="atl-secondary" aria-label={c.overview.all}>
        {previous && resume && (
          <a className="atl-resume" href={go(resume)} data-atlas-key="resume" data-testid="atlas-resume">
            <span className="atl-small">{c.overview.previous}</span>
            <b dir="auto">{previous.title[lang]}</b>
          </a>
        )}
        <details data-testid="atlas-catalogue" className="atl-catalogue">
          <summary className="atl-btn soft" data-testid="atlas-all-topics">
            {c.overview.all} · {count}<Icon name="expand_more" size={18} />
          </summary>
          {index.layers.map((l) => {
            const topics = l.domains.filter((d) => d.available);
            if (!topics.length) return null;
            const reads = new Set(topics.flatMap((d) => d.cardIds)).size;
            return (
              <section key={l.id} data-testid={`atlas-layer-${l.id}`}>
                <h3 className="atl-h3">{slash(l.label[lang])}</h3>
                <span className="atl-small">{c.overview.domainsReads(String(topics.length), String(reads))}</span>
                <ul>
                  {topics.map((d) => (
                    <li key={d.id}>
                      <a href={go({ d: d.id })} data-atlas-key={`catalogue:${d.id}`} data-testid={`atlas-catalogue-${d.id}`}>
                        <b>{d.label[lang]}</b><span>{c.overview.reads(String(d.cardIds.length))}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </details>
        <p className="atl-small">{c.overview.across}</p>
      </aside>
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
    ctx.remember("do:ask");
    const prompt = c.askPrompt[s.lens](askLabel);
    if (domain.area) askAbout({ kind: "area", id: domain.area }, prompt, "foryou-atlas-domain");
    else seedCoach({ prompt, source: "foryou-atlas-domain" });
  };

  return (
    <div className={`atl-ws tone-${domain.layer}`} data-testid="atlas-domain" data-domain={domain.id}>
      <div className="atl-ws-main">
        <header className="atl-ws-head has-art" style={topicGround(domain)}>
          <span className="atl-ws-art"><AreaForm art={topicArt(domain)} width={ctx.desk ? 170 : 116} ratio={domain.area ? 0.76 : 0.6} zoom={1} /></span>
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
                  <a href={go({ d: o.id })} className={`atl-link tone-${o.layer}`} data-atlas-key={`related:${o.id}`}>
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
            <a className="atl-btn pri wide" href={go({ d: domain.id, f: index.homes(first.id).find((h) => h.domainId === domain.id)?.familyId, c: first.id })} data-atlas-key="do:read" data-testid="atlas-start-read">
              <Icon name="menu_book" size={16} /><span className="atl-ell" dir="auto">{c.r2.startWith}</span>
            </a>
          )}
          <button type="button" className="atl-btn wide" onClick={ask} data-atlas-key="do:ask" data-testid="atlas-ask-domain">
            <Icon name="auto_awesome" size={16} /><span className="atl-ell">{c.r2.ask(askLabel)}</span>
          </button>
          <p className="atl-small">{c.r5.askNote}</p>
          {domain.area ? (
            <a className="atl-btn wide" href={`#${areaPageHash(domain.area)}`} data-testid="atlas-open-area" data-atlas-key="do:area" onClick={() => ctx.remember("do:area")}>
              <Icon name={domain.icon} size={16} />{slash(c.r2.openArea(shortArea(domain.area, lang)))}
            </a>
          ) : (
            <a className="atl-btn wide" href="#/masterclasses?view=playbook" data-atlas-key="do:playbook" onClick={() => ctx.remember("do:playbook")}><Icon name="bookmark" size={16} />{c.r2.playbook}</a>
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
        <a className="atl-btn" href={`#${areaPageHash(area)}`} data-atlas-key="record:area"
          onClick={() => ctx.remember("record:area")}>{c.r2.recordOpen(short)}</a>
        {count > 0 && (
          <a className="atl-btn" href={`#${areaHashWith(area, { mode: "timeline" })}`} data-testid="atlas-record-timeline"
            data-atlas-key="record:timeline" onClick={() => ctx.remember("record:timeline")}>
            <Icon name="history" size={16} />{c.r2.recordOverTime}
          </a>
        )}
      </div>
      <div className="atl-col">
        {ctx.s.lens === "child" && <AtlasNoteHint area={area} lang={lang} />}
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
  const { c, go, s } = ctx;
  return (
    <section className="atl-apply" aria-label={c.r5.eyebrow}>
      <ApplyActions ctx={ctx} card={card} />
      <a className="atl-btn" href={go({ d: s.d, f: s.f, c: card.id, g: s.g })}>
        <Icon name="arrow_back" size={16} className="rtl:-scale-x-100" />{c.r5.back}
      </a>
    </section>
  );
}

/** R4 and R5 share one guarded Learn choice. Practice and notes belong to R5. */
function ApplyActions({ ctx, card, compact }: { ctx: Ctx; card: LearnCard; compact?: boolean }) {
  const { lang, name, slash, index, s, remember } = ctx;
  const area = s.lens === "child" ? index.domain(s.d)?.area : undefined;
  return <AtlasHandoff {...{ card, compact, lang, name, slash, area, remember }} />;
}
