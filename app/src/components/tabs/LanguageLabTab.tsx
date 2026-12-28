import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Icon } from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useChildCollection } from "../../hooks/useChildCollection";
import KindSwitch from "../moments/v10/KindSwitch";
import ChildStrip from "../companion/portrait/ChildStrip";
import { MOMENTS_V10_COPY } from "../moments/momentsV10Copy";
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import "./languageLab.css";
import { ageLabel } from "../../lib/childAge";
import { aggregateLangCounts, type LangObservation } from "../../growth/vocabAgg";
import LanguageLabVocabView, { PhraseLogForm, WordsList } from "./LanguageLabVocabView";
import { languageName } from "../../lib/languageName";
import { fmtDayV10 } from "../../lib/formatDate";
import { useShellCrumb, useShellRowEnd } from "../../lib/shellSlots";
import { quotesFromDocs } from "../../lib/loop/tonight";
import type { KeepsakeDoc } from "../../lib/firstsKeepsake";
import { ageMonthsOf, isUnderThree } from "../../lib/age/forChild";
import { genderedKey } from "../../lib/today/fromRecord";
import { actNowKey, sayBackFor } from "../../lib/language/sayBack";
import { SaidCapture, SaidList, SayBackBlock } from "../growth/ThingsSaid";
import SaidPage from "../growth/SaidPage";
import { goToRoute, useHashQuery } from "../../hooks/useHashQuery";

/**
 * Language Lab — multilingual development support, driven by the child's own
 * `languages` profile (not hard-coded). Home language = first listed, the
 * "second language" we help build = second listed, the rest are also heard.
 *
 * CLINICAL FIREWALL (GP-02): each language is a ROLE in the home plus a COUNT
 * of the moments the parent logged for it — never a proficiency grade. The
 * old cards graded the child's languages by LIST ORDER ("Native" / "Emerging"
 * / "Exposure" in mint / yellow / sky, "Developing — …") with no observation
 * behind them; that is the verdict class Law 2 bans. One neutral tone, no
 * status chip.
 */
/** A Hebrew (or other right-to-left script) word or saying. */
const RTL_SCRIPT = /[\u0590-\u05FF\u0600-\u06FF]/;

export default function LanguageLabTab() {
  const { childProfile, setActiveTab, seedCoach } = useArbor();
  const { t, uiLang } = useLanguage();
  const composition = useComposition();
  const v = MOMENTS_V10_COPY[uiLang === "he" ? "he" : "en"];
  const name = childProfile.name;
  const first = name.split(" ")[0];
  const langs = (childProfile.languages ?? []).map((l) => l.trim()).filter(Boolean);
  const home = langs[0];
  const second = langs[1];
  const others = langs.slice(2);
  // Law 8 (W2-GROWTH r1): stored names stay as written; what a parent READS
  // is the reader's language ("Hebrew" → "עברית").
  const ln = (l: string) => languageName(l, t);
  const target = second ? ln(second) : t("lang.theirSecondLang");
  // GP-01: the months-precise age label — the ONE parent-facing age render.
  const age = ageLabel(childProfile, t);
  // B-GROWTH-36: age decides the object — words under 3 (the ledger below),
  // "Things {name} said" from 3 (a quote keepsake). After a keep, the
  // say-back (deterministic templates) is the largest text on the page.
  const gender = childProfile.gender;
  const gk = (k: string) => genderedKey(k, gender);
  const months = ageMonthsOf(childProfile);
  const underThree = isUnderThree(childProfile);
  const [kept, setKept] = useState<{ text: string; language: string | null } | null>(null);
  const sayBack = kept ? sayBackFor({ text: kept.text, language: kept.language, languages: langs, months }) : null;
  // B-GROWTH-37: #/language?view=said is the month page (a mode of this
  // route); #/language/said resolves to the same query (lib/routes.ts SUB_ROUTES).
  const hashQuery = useHashQuery();
  const view = hashQuery.get("view");
  // v10.3: the language index (`?lang=`) narrows the kept sayings to one language.
  const langFilter = langs.find((l) => l.toLowerCase() === (hashQuery.get("lang") ?? "").toLowerCase()) ?? null;
  // N-Said-D: the pill row ends with the day alone; N-SaidHe-D: the picked language is the crumb's last level.
  useShellRowEnd({ dateOnly: true });
  useShellCrumb(langFilter ? ln(langFilter) : null);

  // Read-only over the SAME parent-logged phrase observations the vocabulary
  // log below writes ("langObs") — a count per language, nothing derived.
  const obsCol = useChildCollection<LangObservation>(childProfile.id, "langObs", { orderByField: "timestamp", orderDir: "desc" });
  const countByLang = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of aggregateLangCounts(obsCol.items)) map.set(c.language.toLowerCase(), c.count);
    return map;
  }, [obsCol.items]);
  // v10.3 (N-SaidHe): under one language's sayings, the words logged in it.
  const filteredWords = useMemo(
    () => (langFilter ? obsCol.items.filter((o) => (o.language ?? "").toLowerCase() === langFilter.toLowerCase()) : obsCol.items).slice(0, 12),
    [obsCol.items, langFilter],
  );
  // N-Said: the band's figure counts the sayings kept (the keepsake quotes) and the words beside them.
  const keepsakes = useChildCollection<KeepsakeDoc>(childProfile.id, "keepsakes");
  const sayingsKept = useMemo(() => quotesFromDocs(keepsakes.items).length, [keepsakes.items]);
  const countLine = (lang: string): string => {
    const n = countByLang.get(lang.toLowerCase()) ?? 0;
    if (n === 0) return t("elev.growthTruth.lang.count.none");
    return n === 1 ? t("elev.growthTruth.lang.count.one") : t("elev.growthTruth.lang.count.many", { n });
  };

  const askCoach = (prompt: string) => {
    seedCoach({ prompt, lens: "Lev Vygotsky", source: "language-lab" });
  };

  // Roles in the home — plain rows, one tone, counts only.
  const languageRows = [
    home && { role: t("elev.growthTruth.lang.role.home"), value: home, note: t("elev.growthTruth.lang.role.note.home", { first }) },
    second && { role: t("elev.growthTruth.lang.role.second"), value: second, note: t("elev.growthTruth.lang.role.note.second") },
    ...others.map((o) => ({ role: t("elev.growthTruth.lang.role.also"), value: o, note: t("elev.growthTruth.lang.role.note.also") })),
  ].filter(Boolean) as { role: string; value: string; note: string }[];

  const activities = [
    {
      title: t("lang.act.phrase.title"),
      time: t("elev.growth.lang.duration.minutes", { n: 2 }),
      desc: t("lang.act.phrase.desc", { target, first }),
      example: t("lang.act.phrase.example"),
    },
    {
      title: t("lang.act.translate.title"),
      time: t("elev.growth.lang.duration.minutes", { n: 5 }),
      desc: t("lang.act.translate.desc", { home: home ? ln(home) : t("lang.theHomeLang"), first, target }),
      example: t("lang.act.translate.example"),
    },
    {
      title: t("lang.act.story.title", { target }),
      time: t("elev.growth.lang.duration.minutes", { n: 10 }),
      desc: t("lang.act.story.desc", { target }),
      example: t("lang.act.story.example"),
    },
    {
      title: t("lang.act.serve.title"),
      time: t("elev.growth.lang.duration.daily"),
      desc: t("lang.act.serve.desc", { first, target }),
      example: t("lang.act.serve.example", { name: first }),
    },
  ];

  if (view === "said") return <SaidPage />;

  // Painted home (28 Dec 2026): #/language is Moments with the kind Things <name> said open: the
  // strip, the kinds, one card (say it, keep it, read what you kept), and beside it the languages at
  // home and the practice ideas.
  const title = underThree ? t("lang.title") : t(gk("elev.words.said.title"), { name: first });
  const totalLogged = [...countByLang.values()].reduce((sum, n) => sum + n, 0);
  const langPills = !underThree && langs.length > 1 ? (
    <div className="said-langs" role="group" aria-label={v.said.guideLangs}>
      <button type="button" className="said-pill touch-target" aria-pressed={!langFilter} onClick={() => goToRoute("language", {})}>{t("companion.moments.kind.all")}</button>
      {languageRows.map((row) => {
        const n = countByLang.get(row.value.toLowerCase());
        return (
          <button key={row.value} type="button" className="said-pill touch-target" aria-pressed={langFilter?.toLowerCase() === row.value.toLowerCase()} onClick={() => goToRoute("language", { lang: row.value })}>
            <span dir="auto">{ln(row.value)}</span>{n ? <b>{n}</b> : null}
          </button>
        );
      })}
    </div>
  ) : null;
  const countText = !underThree && sayingsKept > 0
    ? [`${sayingsKept} ${v.said.sayingsUnit(sayingsKept)}`, obsCol.items.length > 0 ? v.said.andWords(obsCol.items.length) : ""].filter(Boolean).join(" ")
    : totalLogged > 0 ? `${totalLogged} ${v.said.figureUnit(totalLogged)}` : null;
  const monthPage = (
    <button type="button" data-testid="said-page-door" onClick={() => goToRoute("language", { view: "said" })} className="said-btn touch-target">
      <Icon name="ios_share" size={18} />{t(underThree ? "elev.words.page.posterDoor" : "elev.words.page.door")}
    </button>
  );
  const stage = (
    <section className="said-card said-stage" aria-label={v.said.stage}>
      {/* Item 11 (IA-02): the surface contract reaches the DOM. `data-module`
          marks a top-level sibling module (what moduleBudget counts);
          `data-primary-move` marks the ONE control that performs the move
          surfaceContract.ts declares for this route. */}
      <div data-module="language-capture" data-primary-move="log-language-moment" className="said-capture">
        {underThree ? (
          <PhraseLogForm childId={childProfile.id} languages={langs} onAdded={(obs) => setKept(obs ? { text: obs.phrase, language: obs.language } : null)} t={t} />
        ) : (
          <SaidCapture key={langFilter ?? "all"} childId={childProfile.id} languages={langs} first={first} gender={gender} onKept={setKept} defaultLanguage={langFilter} />
        )}
        {sayBack && <SayBackBlock back={sayBack} first={first} gender={gender} />}
      </div>
      {/* B-GROWTH-16 — the words written down, under the form that writes them. */}
      <div data-module="language-words">
        <h2>{v.said.stage}</h2>
        {countText && <p className="said-count">{countText}</p>}
        {langPills}
        {underThree ? <WordsList /> : <SaidList childId={childProfile.id} first={first} gender={gender} language={langFilter} languages={langs} emptyText={langFilter ? v.said.noneIn(ln(langFilter)) : undefined} rows />}
        {!underThree && filteredWords.length > 0 && (
          <div className="said-words" data-testid="said-words">
            <h3>{langFilter ? v.said.wordsIn(ln(langFilter)) : v.said.wordsAll}</h3>
            {/* N-SaidHe: a word in a right-to-left script carries its own script's mark and reads right to left. */}
            <ul dir={langFilter && filteredWords.every((w) => RTL_SCRIPT.test(w.phrase)) ? "rtl" : undefined}>
              {filteredWords.map((w) => {
                const rtl = !!langFilter && RTL_SCRIPT.test(w.phrase);
                return (
                <li key={w.id} className={rtl ? "wchip rtl" : "wchip"}>
                  <span className="w" dir="auto">{w.phrase}</span>
                  <small>{[ln(w.language), fmtDayV10(w.timestamp, uiLang)].join(" · ")}</small>
                </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
  const soundDoor = (
    <button type="button" className="said-door touch-target" onClick={() => setActiveTab("speech")}>
      <span>{t("lang.soundPractice")}</span><Icon name="chevron_right" size={20} className="rtl:-scale-x-100" />
    </button>
  );
  const profile = (
    /* Language profile — roles in the home + moments logged. One tone, no
       status chip, nothing graded (GP-02). */
    <div data-module="language-profile">
      <section className="said-card said-profile" aria-labelledby="said-profile-title">
        <h2 id="said-profile-title">{v.said.profile}</h2>
        <p className="said-count">{first} · {age}</p>
        <ul className="lang-roles" data-testid="lang-role-rows">
          {languageRows.map((row) => (
            <li key={`${row.role}-${row.value}`}>
              <span className="lr-role">{row.role}</span>
              <b className="lr-name" dir="auto">{ln(row.value)}</b>
              <p className="lr-note">{row.note}</p>
              <span className="lr-count">{countLine(row.value)}</span>
            </li>
          ))}
        </ul>
        {!second && <p className="said-note">{t("lang.onlyOne", { first })}</p>}
      </section>
    </div>
  );
  const more = (
    /* R25 (item 11): the tail is DEMOTED, never removed — one collapsed
       disclosure; demoted modules keep their stamp and add data-module-demoted. */
    <section className="said-card said-more">
      <details data-module-disclosure="language-more">
        <summary className="said-more-sum">
          <span className="min-w-0">
            <b>{t("elev.words.more.title")}</b>
            <small>{t("elev.words.more.sub")}</small>
          </span>
          <Icon name="expand_more" size={20} />
        </summary>
        <div className="said-more-body">
          {/* B-GROWTH-36: the "Act now if…" line for the child's age — a DRAFT
              pending the clinical review line (REVIEW-SHEET.md, P2 WORDS). */}
          <p data-testid="lang-act-now" data-review="draft" className="said-now">
            <span>{t("elev.words.actNow.label")}</span>
            {t(gk(actNowKey(months)), { name: first })}
          </p>
          <div data-module="language-practice" data-module-demoted style={{ display: "contents" }}>
            <section className="said-routines">
              <h3>{t("lang.routinesTitle", { target })}</h3>
              <p className="said-note">{t("lang.dailyPractice")}</p>
              {activities.map((item) => (
                <div key={item.title} className="said-routine">
                  <h4>{item.title}</h4>
                  <p className="said-count">{item.time}</p>
                  <p>{item.desc}</p>
                  <p className="said-example">{item.example}</p>
                  <button type="button" onClick={() => askCoach(t("seed.langActivity", { title: item.title, target, name, age }))} className="said-link touch-target">{t("lang.coachMe")}</button>
                </div>
              ))}
              {/* AIX-S4: seed via i18n — HE parents see a Hebrew prompt in the chat box. */}
              <button type="button" className="said-btn touch-target" onClick={() => askCoach(t("seed.langWeekPlan", { name, age, target, home: home || t("lang.theHomeLang") }))}>{t("lang.weekPlanCta")}</button>
            </section>
          </div>
          {/* AP-054 — Vocabulary log, SECONDARY & optional. */}
          <div data-module="language-vocab" data-module-demoted style={{ display: "contents" }}><LanguageLabVocabView /></div>
        </div>
      </details>
      {soundDoor}
    </section>
  );

  // No exit of its own: the shell's tab wrapper fades the page out. An inner
  // exit mounted mid-exit (leaving `?view=said` swaps SaidPage for this
  // element while the shell's wait-mode exit runs) never completes, and the
  // next tab never mounts.
  return (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="w-full min-w-0">
      <DsRoot composition={composition} className="ds-said" dir={uiLang === "he" ? "rtl" : "ltr"} data-testid="said-v10">
        <ChildStrip title={title} className="said-scene" />
        <div className="said-page">
          <div className="said-main">
            <KindSwitch kind="said" />
            {langs.length === 0 ? (
              <section className="said-card said-nolangs">
                <p>{t("lang.noLangs", { first })}</p>
                <button type="button" onClick={() => setActiveTab("profile")} className="said-btn touch-target">{t("lang.editProfile", { first })}</button>
                {soundDoor}
              </section>
            ) : stage}
          </div>
          {langs.length > 0 && (
            <aside className="said-side">
              <p className="said-lede">{t("lang.subtitle", { first })}</p>
              {profile}
              {more}
              {monthPage}
            </aside>
          )}
        </div>
      </DsRoot>
    </motion.div>
  );
}
