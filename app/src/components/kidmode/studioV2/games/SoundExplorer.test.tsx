import { describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import SoundExplorer from "./SoundExplorer";
import { GAME_COPY } from "./gameCopy";

const h = vi.hoisted(() => ({
  lang: "en", muted: false, state: [] as unknown[], index: 0,
  answer: vi.fn(), clear: vi.fn(),
}));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useEffect: () => {},
  useRef: (current: unknown) => ({ current }),
  useState(initial: unknown) {
    const i = h.index++;
    if (!(i in h.state)) h.state[i] = initial;
    return [h.state[i], (value: unknown) => { h.state[i] = typeof value === "function" ? value(h.state[i]) : value; }];
  },
}));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../../context/ArborContext", () => ({ useArborOptional: () => null }));
vi.mock("../../audio/kidAudio", () => ({ useKidReadAloudMuted: () => h.muted }));
vi.mock("../../game/GameSessionContext", () => ({ useGameSession: () => null }));
vi.mock("../../game/GameShell", () => ({ GameShell: () => null, GameFinish: () => null }));
vi.mock("../../game/answerFeedback", () => ({ useAnswerFeedback: () => h }));

type Props = { className?: string; children?: unknown; onClick?: () => void; disabled?: boolean; "data-host-mood"?: string };
function nodes(value: unknown): ReactElement<Props>[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!isValidElement<Props>(value)) return [];
  return [value, ...nodes(value.props.children)];
}

function draw() {
  h.index = 0;
  const root = SoundExplorer();
  const tree = nodes(root.type(root.props));
  return {
    choices: tree.filter(node => node.props.className === "studio-sound-choice"),
    next: tree.find(node => node.props.className?.includes("--go") && !node.props.disabled),
    clue: tree.find(node => node.props.className === "studio-sound-clue")?.props.children,
    status: tree.find(node => node.props.className === "studio-game-status")?.props.children,
    host: tree.find(node => node.props["data-host-mood"])?.props["data-host-mood"],
  };
}

describe.each(["he", "en"] as const)("Sound Explorer hints in %s", lang => {
  for (const muted of [true, false]) {
    it("helps on a second miss, keeps the answer open, clears the hint at the next sound (mute " + muted + ")", () => {
      h.lang = lang;
      h.muted = muted;
      h.state = [];
      const copy = GAME_COPY[lang];
      draw().choices[1].props.onClick!();
      expect(draw().clue).toBe(muted ? copy.stepClue : undefined);
      if (muted) expect(draw().status).not.toEqual(copy.soundRetry);
      draw().choices[2].props.onClick!();
      expect(draw().clue).toBe(copy.stepClue);
      expect(h.answer).toHaveBeenLastCalledWith(false, copy.stepClue);
      expect(draw().choices.every(node => !node.props.disabled)).toBe(true);
      draw().choices[0].props.onClick!();
      expect(draw().host).toBe("happy");
      expect(draw().status).toContain(copy.steps);
      draw().next!.props.onClick!();
      expect(draw().clue).toBe(muted ? copy.bellClue : undefined);
      expect(draw().status).toBe("\u00a0");
    });
  }
});
