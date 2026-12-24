import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { StudioCollection } from "./StudioCollection";

const state = vi.hoisted(() => ({ lang: "en", made: false, found: false, current: true }));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "synthetic", age: 6, languages: ["English"] } }) }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: state.lang, aiLang: state.lang }) }));
vi.mock("../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({
  items: state.found ? [{ id: "world:puzzle", kind: "world", refId: "puzzle", earnedAt: "2026-10-13T09:00:00Z" }] : [],
  loaded: true, isCurrent: () => state.current,
}) }));
vi.mock("./studioCreations", () => ({ useStudioCreations: () => ({
  items: state.made ? [{}] : [], loaded: true, isCurrent: () => state.current,
}) }));
vi.mock("./StudioCreationResult", () => ({ StudioCreationTiles: () => <li>Saved</li> }));
vi.mock("../BookReturn", () => ({ BookReturns: ({ children }: React.PropsWithChildren) => children }));
vi.mock("../rewards/KidSouvenir", () => ({ KidSouvenirSticker: () => null }));
vi.mock("../useChildLibraryBooks", () => ({ useChildLibraryBooks: () => [] }));
vi.mock("./studioShell", () => ({ StudioSky: () => null }));
vi.mock("./StudioStage", () => ({ StudioWorldPlate: () => null }));
vi.mock("../../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));

const props = { rooms: ["cozy"] as const, onHome: vi.fn(), onBooks: vi.fn(), onActivity: vi.fn(), onOpenBook: vi.fn() };
const render = () => renderToStaticMarkup(<StudioCollection {...props} />);
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(state, { lang: "en", made: false, found: false, current: true });
});

it.each([["en", "Pick a story"], ["he", "לבחור סיפור"]])("shows an illustrated maker and a reader in %s", (lang, label) => {
  state.lang = lang;
  const html = render();
  expect(html).toContain('data-activity-art="stitch-garden"');
  expect(html).toContain(label);
  expect(html.match(/data-studio-keepsakes-make=/g)).toHaveLength(1);
  expect(html).not.toContain("bottle-lab");
});

it("shows only the missing shelf's invitation after the first keepsake", () => {
  state.made = true;
  expect(render()).toContain("Pick a story");
  expect(render()).not.toContain("data-studio-keepsakes-make");
  state.found = true;
  expect(render()).not.toContain("Pick a story");
  state.made = false;
  expect(render()).toContain('data-studio-keepsakes-make="stitch-garden"');
  expect(render()).not.toContain("Pick a story");
  expect(renderToStaticMarkup(<StudioCollection {...props} rooms={["story"]} />)).not.toContain("stitch-garden");
});

it("does not launch either choice after a profile switch", () => {
  function visit(value: React.ReactNode) {
    React.Children.forEach(value, child => {
      if (!React.isValidElement<React.PropsWithChildren<{ onClick?: () => void }>>(child)) return;
      if (child.type === "button") child.props.onClick?.();
      else visit(child.props.children);
    });
  }
  const tree = StudioCollection(props);
  visit(tree);
  expect(props.onActivity).toHaveBeenCalledWith("stitch-garden");
  expect(props.onBooks).toHaveBeenCalledOnce();
  state.current = false;
  visit(tree);
  expect(props.onActivity).toHaveBeenCalledOnce();
  expect(props.onBooks).toHaveBeenCalledOnce();
});
