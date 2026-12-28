import { Icon } from "../ui/Icon";
import { fmtDay } from "../../lib/formatDate";
import { useArborPause } from "../../lib/pauseArborStore";
import type { PauseStretch } from "../../lib/pauseArbor";
import { useLanguage } from "../../context/LanguageContext";

const STRETCHES: { id: PauseStretch; label: string; hint: string; testId: string }[] = [
  { id: "this-weekend", label: "companion.pause.weekend", hint: "companion.pause.hint.weekend", testId: "pause-weekend" },
  { id: "seven-days", label: "companion.pause.week", hint: "companion.pause.hint.week", testId: "pause-week" },
  { id: "until-resume", label: "companion.pause.untilResume", hint: "companion.pause.hint.open", testId: "pause-until-resume" },
];

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** The settings control. Three quiet choices, or one Resume. Not three primaries. */
export function PauseArborView({
  t,
  paused,
  untilLine,
  onStart,
  onResume,
}: {
  t: Translate;
  paused: boolean;
  untilLine: string;
  onStart: (stretch: PauseStretch) => void;
  onResume: () => void;
}) {
  return (
    <div data-testid="settings-pause-arbor" className="set-pause">
      <div className="set-row">
        <span className="set-gi">
          <Icon name="schedule" size={24} />
        </span>
        <div className="set-row-text">
          <p className="set-row-title">{t(paused ? "companion.pause.on" : "companion.pause.title")}</p>
          <p className="set-row-sub">{paused ? untilLine : t("companion.pause.sub")}</p>
          {paused && <p className="set-row-sub">{t("companion.pause.kept")}</p>}
        </div>
      </div>
      {paused ? (
        <button
          type="button"
          data-testid="pause-resume"
          onClick={onResume}
          className="set-act set-fill min-h-11"
        >
          {t("companion.pause.resume")}
        </button>
      ) : (
        <div role="group" aria-label={t("companion.pause.title")} className="set-pause-opts">
          {STRETCHES.map((row) => (
            <button
              key={row.id}
              type="button"
              data-testid={row.testId}
              onClick={() => onStart(row.id)}
              className="min-h-11"
            >
              <span>{t(row.label)}</span>
              <span className="set-row-sub">{t(row.hint)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PauseArborControl() {
  const pause = useArborPause();
  const { t, uiLang } = useLanguage();
  const untilLine = pause.record?.until
    ? t("companion.pause.until", { when: fmtDay(pause.record.until, uiLang) })
    : t("companion.pause.untilYou");
  return (
    <PauseArborView
      t={t}
      paused={pause.paused}
      untilLine={untilLine}
      onStart={pause.start}
      onResume={pause.resume}
    />
  );
}
