/** H10 (Arbor 2.0): "{name}'s profile, building · {n} kept" beside the talk.
 * It shows only what the parent typed (the "who" turn: name, age, languages)
 * and the readback rows the describe endpoint returned, grouped as the
 * readback groups them. Drafted rows are pencil ("Heard, in pencil") until
 * the parent keeps them; nothing here writes. No People or Care field exists
 * until the sign-up extraction eval opens that gate (G-EVAL); "context" rows
 * stay under About. Counts only, never a verdict. */
import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import { ageLabelForMonths } from "../../lib/childAge";
import { languageName } from "../../lib/languageName";
import { READBACK_GROUPS, groupOf, readbackWords } from "../../lib/describeChild";
import { firstRunAgeMonths, type FirstRunState } from "../../lib/onboardingFirstRun";
import { PencilChip } from "../../design/primitives";
import { Icon } from "../ui/Icon";

const GROUP_KEY = { about: "elev.describe.group.about", hard: "elev.describe.group.hard", focus: "elev.describe.group.focus", help: "elev.describe.group.help", milestones: "elev.describe.group.milestones" } as const;

export function TalkProfilePanel({ state, open = false }: { state: FirstRunState; open?: boolean }) {
  const { t } = useLanguage();
  const name = state.name.trim();
  const kept = state.describe.status === "kept";
  const rows = state.describe.items.filter(item => item.op !== "remove" && (!kept || item.keep));
  const keptCount = kept ? rows.length : 0;
  const months = firstRunAgeMonths(state);
  const child = [name, months === null ? "" : ageLabelForMonths(months, (key, vars) => t(key, vars)),
    state.languages.map(language => language === "Other" ? t("ob.lang.other") : languageName(language, t)).join(" · ")].filter(Boolean).join(" · ");
  return <details className="first-run-profile" data-testid="onboarding-talk-profile" open={open || undefined}>
    <summary><Icon name="person" size={18} /><span>{rows.length || kept ? t("ob.talk.profile", { name, n: keptCount }) : t("ob.talk.profileEmpty", { name })}</span></summary>
    <dl>
      <div><dt>{t("elev.describe.group.about", { name })}</dt><dd dir="auto">{child}</dd></div>
      {READBACK_GROUPS.map(group => {
        const items = rows.filter(item => groupOf(item.kind) === group);
        if (!items.length) return null;
        return <div key={group} data-group={group}><dt>{t(GROUP_KEY[group], { name })}</dt>
          {items.map(item => <dd key={item.id} dir="auto">
            <span>{readbackWords(item)}</span>
            {kept ? <span className="first-run-kept-chip"><Icon name="check" size={14} />{t("ob.talk.kept")}</span> : <PencilChip>{t("ob.talk.heard")}</PencilChip>}
          </dd>)}
        </div>;
      })}
    </dl>
  </details>;
}
