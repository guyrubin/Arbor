import React from "react";
import { useLanguage } from "../../context/LanguageContext";
import { routeHash } from "../../lib/routes";
import { milestonesV10Copy } from "./milestonesV10Copy";

/**
 * v10.1 — the Map / List switch on My child › Milestones. Two links; the
 * current one is marked for assistive tech. Same words on desk and phone.
 * H15 (Arbor 2.0): the map is the milestone map at #/milestones (the Portrait
 * moved to #/development has its own tab), the list is #/milestones?view=list.
 * `current` keeps its old names: "milestones" is the map, "development" was
 * the old map and now also means the map; the list passes "list".
 */
export default function MilestonesViewSwitch({ current }: { current: "development" | "milestones" | "list" }) {
  const { uiLang } = useLanguage();
  const copy = milestonesV10Copy(uiLang);
  const onMap = current !== "list";
  const link = (view: "map" | "list", label: string) => {
    const on = view === "map" ? onMap : !onMap;
    return (
      <a className={on ? "on" : undefined} href={`#${view === "map" ? routeHash("milestones") : routeHash("milestones", { view: "list" })}`} aria-current={on ? "page" : undefined} data-testid={`ms-view-${view === "map" ? "development" : "milestones"}`}>
        {label}
      </a>
    );
  };
  return (
    <nav className="vseg" aria-label={copy.viewLabel}>
      {link("map", copy.map)}
      {link("list", copy.list)}
    </nav>
  );
}
