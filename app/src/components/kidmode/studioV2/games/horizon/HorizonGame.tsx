import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw, Users, Star } from "lucide-react";
import { useArbor } from "../../../../../context/ArborContext";
import { useLanguage } from "../../../../../context/LanguageContext";
import { STUDIO3_CAST, STUDIO3_HORIZON } from "../../../../../lib/studio3Art";
import { HeroAvatar } from "../../../../ui/HeroAvatar";
import { HeroFigure, prefersReducedMotion } from "../../../hero/HeroFigure";
import { avatarFallbackSheet } from "../../../hero/useHeroSheet";
import { useStudioHero } from "../../useStudioHero";
import { useStudioGameBack } from "../../studioGameBack";
import { type HorizonId, horizonCopy, horizonPace, type Pace } from "./catalogue";
import { newRound, orders, step, value, type Round, type Point } from "./round";
import { createPainter } from "./paint";
import { horizonSound } from "./sound";
import "./horizon.css";

type Props = { onBack?: () => void };
type Phase = "ready" | "play" | "paused" | "result" | "unavailable";
const arrows: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};
function status(g: Round, he: boolean) {
  const line = (en: string, heb: string) => (he ? heb : en);
  const gentle = g.pace === "gentle";
  if (g.id === "skyshift")
    return {
      counter: line("Gate ", "שער ") + Math.min(g.gates.length, g.passed + 1) + "/" + g.gates.length,
      prompt: g.rush
        ? line("Rush ×2", "טורבו ×2") + " · " + g.rush
        : (g.shields === null ? "" : line("Shields ", "מגנים ") + (g.shields - g.hits) + " · ") +
          line("Stars ", "כוכבים ") + g.streak + "/3",
      action: line("Hold to climb", "לחיצה לעלייה"),
      hint: gentle ? line("Follow the arrow. Fly through the stars!", "עוקבים אחרי החץ ועפים דרך הכוכבים!") : line(
        "Let go to dive. Three stars double the next three gates.",
        "משחררים כדי לצלול. שלושה כוכבים מכפילים את הניקוד בשלושת השערים הבאים.",
      ),
      result:
        line("Gates cleared", "שערים שעברנו") +
        " " +
        (g.passed - g.hits) +
        "/" + g.gates.length + "  ·  " +
        line("Gold", "זהב") +
        " " +
        g.gold +
        "/" + g.gates.filter(gate => gate.fork).length,
    };
  if (g.id === "flip-fever")
    return {
      counter: line("Toss ", "הקפצה ") + Math.min(g.tosses, g.shot + 1) + "/" + g.tosses,
      prompt: (orders[g.shot] ? line("Hat", "כובע") : line("Plate", "צלחת")) + " · " + g.combo + "/3",
      action:
        g.wait > 0
          ? line("Next…", "הבא…")
          : g.ball
            ? g.ball.puff
              ? line("In flight", "באוויר")
              : gentle ? line("Aim assist", "עזרה בכיוון") : line("Puff right", "נשיפה ימינה")
            : line("Flip", "הקפצה"),
      hint: gentle ? line("Tap when the arrow reaches the ring. Tap again to help it land.", "מקישים כשהחץ מגיע לטבעת. עוד הקשה עוזרת לנחות.") : line(
        "Aim for the yellow ring. A second tap pushes right. Three correct orders add 150.",
        "מכוונים לטבעת הצהובה. הקשה נוספת דוחפת ימינה. שלוש הזמנות ברצף מוסיפות 150.",
      ),
      result:
        line("Orders", "הזמנות") +
        " " +
        g.served +
        "/" + g.tosses + "  ·  " +
        line("Trick shots", "פעלולים") +
        " " +
        g.bonus,
    };
  return {
    counter: Math.max(0, Math.ceil(g.seconds - g.time)) + line(" sec", " שניות"),
    prompt: line("Gems ", "יהלומים ") + g.carried + "/5 · " + value(g.carried),
    action: line("To the bank", "לכספת"),
    hint: gentle ? line("Collect a gem, then follow the dots home. Your shadow is friendly!", "אוספים יהלום ועוקבים אחרי הנקודות הביתה. הצל שלנו חבר!") : line(
      "Tap or drag. Bank all five for 1,500. Avoid the shadows that copy your path.",
      "מקישים או גוררים. חמישה יהלומים יחד שווים 1,500 בכספת. נזהרים מהצללים שחוזרים על המסלול.",
    ),
    result:
      line("Gems saved", "יהלומים בכספת") +
      " " +
      g.total +
      "  ·  " +
      line("Deposits", "הפקדות") +
      " " +
      g.banks,
  };
}

export function HorizonGame({ id, onBack, previewPace }: Props & { id: HorizonId; previewPace?: Pace }) {
  const { childProfile } = useArbor();
  const pace = previewPace ?? horizonPace(childProfile);
  const he = useLanguage().uiLang === "he",
    copy = horizonCopy[he ? "he" : "en"][id],
    back = useStudioGameBack();
  const l = (en: string, heb: string) => (he ? heb : en);
  const instruction = pace === "gentle" && id === "flip-fever"
    ? l("Tap to flip. Tap again to help it land.", "מקישים כדי להקפיץ. עוד הקשה עוזרת לנחות.")
    : copy.instruction;
  const hero = useStudioHero();
  const sheet = useMemo(
    () => hero.sheet ?? (hero.url ? avatarFallbackSheet(hero.url) : null),
    [hero.sheet, hero.url],
  );
  const canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState({ key: 0, mark: null as number | null });
  const [ui, setUi] = useState(() => ({ ...status(newRound(id, undefined, pace), he), phase: "ready" as Phase, points: 0 }));
  const controls = useRef<{
    pause: () => void;
    resume: () => void;
    act: (point?: Point) => void;
    release: () => void;
    direction: (p: Point) => void;
  } | null>(null);
  const [width, setWidth] = useState(72);
  const phase = ui.phase;
  const targets = pace === "gentle"
    ? id === "skyshift" ? [100, 450, 900] : id === "flip-fever" ? [100, 400, 800] : [100, 400, 1000]
    : pace === "classic"
    ? id === "skyshift" ? [250, 950, 1800] : id === "flip-fever" ? [200, 600, 1100] : [300, 900, 2200]
    : id === "skyshift" ? [400, 1400, 2700] : id === "flip-fever" ? [300, 750, 1300] : [500, 1800, 3600];
  const next = targets.find((goal) => ui.points < goal);
  const delta = ui.points - (session.mark ?? 0);
  useLayoutEffect(() => {
    const el = canvas.current!,
      board = stage.current!,
      c = el.getContext("2d");
    if (!c) {
      setUi((v) => ({ ...v, phase: "unavailable" }));
      return;
    }
    const actors = Array.from(board.querySelectorAll<HTMLElement>("[data-horizon-actor]"));
    const sound = horizonSound();
    const low = prefersReducedMotion();
    const art = { atlas: new Image(), pep: new Image(), chock: new Image() };
    const paint = createPainter(c, art, actors, he, low);
    const game = newRound(id, (s) => {
      paint.signal(s);
      sound.play(s);
    }, pace);
    let active: Phase = "ready",
      previous = "",
      last = 0,
      carry = 0,
      raf = 0,
      disposed = false,
      dirty = true;
    const heldKeys = new Set<string>();
    const resize = () => {
      const factor = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.min(1920, Math.max(640, Math.round(el.clientWidth * factor)));
      if (el.width !== w) {
        el.width = w;
        el.height = Math.round((w * 9) / 16);
      }
      setWidth(Math.max(24, Math.round(el.clientWidth * 0.083)));
      dirty = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    function refresh() {
      const data = status(game, he);
      const key = [active, game.points, data.counter, data.prompt, data.action].join("|");
      if (previous !== key) {
        previous = key;
        setUi({ ...data, phase: active, points: game.points });
      }
    }
    function pause() {
      if (active !== "play") return;
      active = "paused";
      heldKeys.clear();
      game.clear();
      sound.stop();
      refresh();
    }
    function resume() {
      if (active === "paused") {
        active = "play";
        last = 0;
        refresh();
        el.focus({ preventScroll: true });
      }
    }
    function act(point?: Point) {
      if (active === "paused" || game.done) return;
      if (active === "ready") {
        active = "play";
        last = 0;
      }
      game.action(point);
      refresh();
    }
    function direction(p: Point) {
      if (game.id !== "echo-heist" || active === "paused" || game.done) return;
      if (active === "ready") act();
      game.direction = p;
    }
    function release() {
      game.release();
      if (game.id === "echo-heist") game.direction = { x: 0, y: 0 };
    }
    controls.current = { pause, resume, act, release, direction };
    const frame = (now: number) => {
      if (disposed) return;
      if (active === "play" && el.closest("[inert]")) pause();
      const dt = last ? Math.min(0.075, Math.max(0, (now - last) / 1000)) : 0;
      last = now;
      if (active === "play") {
        carry += dt;
        while (carry >= step && !game.done) {
          game.tick();
          carry -= step;
        }
        if (game.done) {
          active = "result";
          game.clear();
        }
        dirty = true;
      } else if (active === "ready" && game.id === "flip-fever") {
        game.elapsed += dt;
        dirty = true;
      }
      if (dirty) {
        paint.draw(game, dt);
        dirty = false;
        refresh();
      }
      if (!game.done) raf = requestAnimationFrame(frame);
    };
    function load(img: HTMLImageElement, src: string) {
      img.onload = () => {
        dirty = true;
      };
      img.src = src;
    }
    load(art.atlas, STUDIO3_HORIZON.atlas);
    if (id === "flip-fever") {
      load(art.pep, STUDIO3_CAST.pep.src360);
      load(art.chock, STUDIO3_CAST.chock.src360);
    }
    const visibility = () => {
      if (document.hidden) pause();
    };
    const point = (e: PointerEvent) => {
      const bounds = el.getBoundingClientRect();
      return {
        x: Math.min(893, Math.max(67, ((e.clientX - bounds.left) * 960) / bounds.width)),
        y: Math.min(461, Math.max(102, ((e.clientY - bounds.top) * 540) / bounds.height)),
      };
    };
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || game.done || active === "paused") return;
      e.preventDefault();
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      act(point(e));
    }
    function move(e: PointerEvent) {
      if (game.id === "echo-heist" && active === "play" && el.hasPointerCapture(e.pointerId))
        game.target = point(e);
    }
    function key(e: KeyboardEvent) {
      if (
        game.done ||
        el.closest("[inert]") ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (previewPace && e.target !== el) ||
        e.target instanceof HTMLButtonElement
      )
        return;
      if (e.code === "KeyP") {
        if (e.type === "keydown" && !e.repeat) active === "paused" ? resume() : pause();
        return;
      }
      if (active === "paused") return;
      if (id === "echo-heist" && Object.hasOwn(arrows, e.code)) {
        e.preventDefault();
        if (e.type === "keydown") heldKeys.add(e.code);
        else heldKeys.delete(e.code);
        direction({
          x: +heldKeys.has("ArrowRight") - +heldKeys.has("ArrowLeft"),
          y: +heldKeys.has("ArrowDown") - +heldKeys.has("ArrowUp"),
        });
      } else if (e.code === "Space" || (id === "skyshift" && e.code === "ArrowUp")) {
        e.preventDefault();
        if (e.type === "keyup") release();
        else if (!e.repeat) act();
      }
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", release);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", visibility);
    raf = requestAnimationFrame(frame);
    refresh();
    return () => {
      disposed = true;
      controls.current = null;
      cancelAnimationFrame(raf);
      observer.disconnect();
      sound.dispose();
      for (const image of Object.values(art)) image.onload = null;
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("lostpointercapture", release);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [id, session.key, he, pace, previewPace]);
  const restart = (mark: number | null) => setSession((prev) => ({ key: prev.key + 1, mark }));
  const play = phase === "play" || phase === "ready";
  const action = () => controls.current?.act();
  const release = () => controls.current?.release();
  return (
    <section
      className="hzn"
      style={{ "--hzn-scene": `url("${STUDIO3_HORIZON.atlas}")` } as CSSProperties}
      data-horizon={id}
      data-phase={phase}
      data-pace={pace}
      dir={he ? "rtl" : "ltr"}
    >
      <div className="hzn__score" aria-hidden="true">
        <b>{ui.points}</b>
        <div>
          <div className="hzn__stars">
            {targets.map((goal) => (
              <Star key={goal} fill={ui.points >= goal ? "currentColor" : "none"} />
            ))}
          </div>
          <span>{next ? l("Next star at ", "הכוכב הבא ב־") + next : l("All stars!", "כל הכוכבים!")}</span>
        </div>
      </div>
      <div className="hzn__arena">
        <div ref={stage} className="hzn__stage" dir="ltr">
          <canvas
            ref={canvas}
            tabIndex={play ? 0 : -1}
            role="application"
            aria-label={copy.title + ". " + instruction}
          />
          {Array.from({ length: id === "echo-heist" ? 4 : 1 }, (_, i) => (
            <div
              key={i}
              hidden={i !== 0}
              data-horizon-actor={i}
              aria-hidden="true"
              className="hzn__actor"
              style={{ width, height: width }}
              data-game-hero-source={
                hero.sheet ? "current-character" : hero.url ? "current-portrait" : "mascot"
              }
            >
              {sheet ? (
                <HeroFigure
                  sheet={sheet}
                  pose={phase === "result" ? "cheer" : id === "flip-fever" ? "hold-up" : "dash"}
                  x={width / 2}
                  y={width}
                  height={width}
                />
              ) : (
                <HeroAvatar
                  size={width}
                  mood={phase === "result" ? "cheer" : "wave"}
                  animate={false}
                  ring={false}
                  decorative
                />
              )}
            </div>
          ))}
          <div className="hzn__hud" dir={he ? "rtl" : "ltr"}>
            <span>{ui.counter}</span>
            <span>{ui.prompt}</span>
            <b data-horizon-points="">{ui.points}</b>
          </div>
        </div>
      </div>
      {play ? (
        <div className="hzn__panel">
          <p>{phase === "ready" ? instruction : ui.hint}</p>
          {session.mark !== null && (
            <strong>
              {l("Beat", "שיא לשבירה")} {session.mark}
            </strong>
          )}
          <div className="hzn__row">
            {id === "echo-heist" ? (
              <button
                className="hzn__primary"
                onClick={() => {
                  action();
                  canvas.current?.focus({ preventScroll: true });
                }}
              >
                {ui.action}
              </button>
            ) : (
              <button
                className="hzn__primary"
                onPointerDown={(e) => {
                  if (e.button !== 0 || !e.isPrimary) return;
                  e.preventDefault();
                  canvas.current?.focus({ preventScroll: true });
                  e.currentTarget.setPointerCapture(e.pointerId);
                  action();
                }}
                onLostPointerCapture={release}
                onClick={(e) => {
                  if (e.detail === 0) {
                    action();
                    release();
                  }
                }}
              >
                {ui.action}
              </button>
            )}
            {phase === "play" && (
              <button aria-label={l("Pause", "הפסקה")} onClick={() => controls.current?.pause()}>
                <Pause />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="hzn__panel hzn__end" role="status">
          {phase === "result" ? (
            <>
              <strong>
                {ui.points} {l("points", "נקודות")}
                <span
                  className="hzn__stars"
                  aria-label={targets.filter((goal) => ui.points >= goal).length + "/3"}
                >
                  {targets.map((goal) => (
                    <Star key={goal} fill={ui.points >= goal ? "currentColor" : "none"} />
                  ))}
                </span>
              </strong>
              <p>{ui.result}</p>
              {session.mark !== null && (
                <p>
                  {delta === 0
                    ? l("Tie!", "תיקו!")
                    : delta > 0
                      ? l("Ahead by ", "יתרון של ") + delta
                      : l("Gap to close ", "הפער לצמצום ") + Math.abs(delta)}
                </p>
              )}
              <div className="hzn__row">
                <button className="hzn__primary" data-horizon-replay="" onClick={() => restart(session.mark)}>
                  <RotateCcw />
                  {l("Again", "שוב")}
                </button>
                <button data-horizon-pass="" onClick={() => restart(ui.points)}>
                  <Users />
                  {l("Pass & play", "העברת תור")}
                </button>
              </div>
            </>
          ) : phase === "paused" ? (
            <>
              <strong>{l("Paused", "הפסקה")}</strong>
              <p>{ui.hint}</p>
              <div className="hzn__row">
                <button className="hzn__primary" onClick={() => controls.current?.resume()}>
                  <Play />
                  {l("Resume", "המשך")}
                </button>
                <button onClick={() => restart(session.mark)}>
                  <RotateCcw />
                  {l("Restart", "מהתחלה")}
                </button>
              </div>
            </>
          ) : (
            <p>{l("Try another game", "ננסה משחק אחר")}</p>
          )}
          <button onClick={onBack}>
            {he ? <ArrowRight /> : <ArrowLeft />}
            {back ?? l("Back", "חזרה")}
          </button>
        </div>
      )}
    </section>
  );
}

export const Skyshift = (props: Props) => <HorizonGame id="skyshift" {...props} />;
export const FlipFever = (props: Props) => <HorizonGame id="flip-fever" {...props} />;
export const EchoHeist = (props: Props) => <HorizonGame id="echo-heist" {...props} />;
