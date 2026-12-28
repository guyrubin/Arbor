import { Icon } from "../ui/Icon";
import { useArbor } from "../../context/ArborContext";
import { useAuth } from "../../context/AuthContext";
import { renderSayThis } from "../../content/hardMomentCards";
import { locText } from "../../content/hardMomentSurface";
import { hardMomentPublication } from "../../content/pilotRelease";
import { startConversationVoice } from "../../lib/companionConversation";
import { fmtDayV10 } from "../../lib/formatDate";
import { MOMENTS_V10_COPY } from "../moments/momentsV10Copy";
import { SendWordsButton } from "./HardMomentWords";
import { useHardMomentShelf } from "./HardMomentsSection";
import { hardMomentFace } from "./hardMomentArt";

/**
 * N-Hard (v10.3) — the page's own parts of the hard-moment shelf, read from
 * the same state as the section (useHardMomentShelf):
 *
 *  · HardMomentLastTimeCard — the stage's "Last time, this helped": the
 *    remembered words (the parent's held answer, or words a logged moment
 *    names), the guide's when / with-it line, Talk it through (the sheet's
 *    own voice hand-off) and Send these words. Nothing renders without one.
 *  · HardMomentGuides — section 3, "Closest to what you have been noting":
 *    the resting three as guide cards with their Living Forms face, and the
 *    door to every guide (a disclosure, never a filter).
 */
export function HardMomentLastTimeCard() {
  const { setAskHardMomentRef } = useArbor();
  const { user } = useAuth();
  const { openHardMomentNow, t, uiLang, locale, childFirst, held } = useHardMomentShelf();
  if (!held) return null;
  const hc = MOMENTS_V10_COPY[uiLang === "he" ? "he" : "en"].hard;
  const { card } = held;
  const sentence = locText(renderSayThis(card, childFirst), locale);
  const parentFirst = (user?.displayName || t("nav.parent")).split(" ")[0];
  const talk = () => {
    // The sheet's own hand-off: the card rides as a reference, Arbor says its words first.
    setAskHardMomentRef(card.id);
    startConversationVoice({ source: "hard-moment", opening: sentence });
  };
  return (
    <div data-testid="hm-last-time-row" className="hd-card hd-last" lang={locale} dir={locale === "he" ? "rtl" : "ltr"}>
      <section data-testid="hm-last-time" data-basis={held.basis} className="hd-last-h">
        <h2>{held.basis === "used" ? hc.lastUsed : hc.lastTime}</h2>
        <span className="hd-quiet">{fmtDayV10(held.at, locale)}</span>
      </section>
      <button type="button" data-testid="hm-last-time-open" className="hd-last-q" onClick={() => openHardMomentNow(card.id)}>
        <span data-testid="hm-last-time-words" className="hd-words"><bdi>“{sentence}”</bdi></span>
        <span className="hd-quiet">{hc.wordsKept}</span>
      </button>
      <p className="hd-soft">
        <bdi>{t("hm.send.when", { when: locText(card.title, locale) })}</bdi>{" · "}<bdi>{t("hm.send.with", { doNow: locText(card.doNow, locale) })}</bdi>
      </p>
      <div className="hd-acts hd-last-acts">
        <button type="button" data-testid="hm-last-time-talk" className="hd-btn touch-target" onClick={talk}>
          <Icon name="graphic_eq" size={20} />{t("hm.first.talk")}
        </button>
        <SendWordsButton card={card} locale={locale} parentName={parentFirst} childName={childFirst} t={t} inRow />
      </div>
    </div>
  );
}

export function HardMomentGuides() {
  const { openHardMomentNow, t, uiLang, locale, setCategory, expanded, setExpanded, context, cards, childFirst, copy,
    categories, activeCategory, matched, featured, visible } = useHardMomentShelf();
  if (cards.length === 0) return null;
  const hasPilot = cards.some((card) => hardMomentPublication(card, context) === "editorial-pilot");
  const hc = MOMENTS_V10_COPY[uiLang === "he" ? "he" : "en"].hard;
  const toggle = () => { setExpanded((v) => !v); if (expanded) setCategory("all"); };
  const door = cards.length > featured.length && (
    <button type="button" data-testid="hard-moments-door" aria-expanded={expanded} onClick={toggle} className="hd-link touch-target">
      {expanded ? t("elev.closeloop.hm.fewer") : t("elev.closeloop.hm.allGuides", { n: cards.length })}
      <Icon name={expanded ? "expand_less" : "chevron_right"} size={20} className={expanded ? undefined : "rtl:-scale-x-100"} />
    </button>
  );
  return (
    <section data-testid="hard-moments-section" className="hd-guides" lang={locale} dir={locale === "he" ? "rtl" : "ltr"} aria-labelledby="hard-moments-title">
      <div className="hd-guides-h">
        <h2 id="hard-moments-title">{matched.length > 0 && !expanded ? t("elev.closeloop.hm.matched") : t("hm.title")}</h2>
        {door}
      </div>
      <p className="hd-quiet">{hc.guidesSub}</p>
      {expanded && (
        <div className="hd-cats" role="group" aria-label={t("hm.categoriesAria")}>
          {(["all", ...categories] as const).map((value) => (
            <button key={value} type="button" className="hd-pill touch-target" aria-pressed={value === activeCategory} onClick={() => setCategory(value)}>
              {value === "all" ? t("hm.cat.all") : t(`hm.cat.${value}`)}
            </button>
          ))}
        </div>
      )}
      <div data-testid="hard-moment-tiles" data-layout={expanded ? "grid" : "row"} className="hd-gcards">
        {visible.map((card) => {
          return (
            <button key={card.id} type="button" data-testid="hard-moment-tile" className="hd-gcard" onClick={() => openHardMomentNow(card.id)}>
              <img src={hardMomentFace(card.category, 64).src} alt="" loading="lazy" decoding="async" />
              <span className="hd-gct">
                <b dir="auto">{locText(card.title, locale)}</b>
                <small>{t(`hm.cat.${card.category}`)}</small>
              </span>
            </button>
          );
        })}
      </div>
      <p data-testid="hard-moments-chosen" className="hd-quiet" dir="auto">{t("hm.chosenFor", { name: childFirst })}{hasPilot ? ` · ${copy.status}` : ""}</p>
    </section>
  );
}
