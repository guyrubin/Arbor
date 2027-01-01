import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  Users,
  Star,
  Camera,
  ChevronsUp,
  CookingPot,
  Gem,
  Zap,
  Trophy,
} from "lucide-react";
import { useArbor } from "../../../../../context/ArborContext";
import { useLanguage } from "../../../../../context/LanguageContext";
import { STUDIO3_CAST, studio3Poster, STUDIO3_HORIZON } from "../../../../../lib/studio3Art";
import { HeroAvatar } from "../../../../ui/HeroAvatar";
import { HeroFigure, prefersReducedMotion } from "../../../hero/HeroFigure";
import type { HeroPoseId } from "../../../hero/heroSheet";
import { avatarFallbackSheet } from "../../../hero/useHeroSheet";
import { useStudioHero } from "../../useStudioHero";
import { useStudioGameBack } from "../../studioGameBack";
import { type HorizonId, horizonCopy, horizonPace, type Pace } from "./catalogue";
import { newRound, orders, step, value, type Round, type Point } from "./round";
import { createPainter } from "./paint";
import { steer, type View } from "./camera";
import { StepPicture } from "../makers/play/PlayActs";
import { StudioConfetti } from "../../StudioStage";
import { horizonSound } from "./sound";
import { nextRound, playCue, replayCue } from "./coaching";
import "./horizon.css";

type Props = { onBack?: () => void };
type Phase = "ready" | "play" | "paused" | "result" | "unavailable";
const arrows: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};
function readout(game: Round, he: boolean) {
  const info = status(game, he);
  const pose: HeroPoseId =
    game.id === "skyshift"
      ? game.hurt > 0
        ? "oops"
        : game.celebrate > 0
          ? "cheer"
          : game.held
            ? "hold-up"
            : "dash"
      : game.id === "flip-fever"
        ? game.wait > 0
          ? (game.missedOrders ? "oops" : "cheer")
          : game.ball
            ? "hold-up"
            : "idle"
        : game.guardLeft > 0 ? "hold-up" : game.dropped && !game.target ? "oops" : game.pop > 0
          ? "cheer"
          : game.target || game.direction.x || game.direction.y
            ? "dash"
            : "idle";
  return {
    ...info,
    hint: playCue(game, he) ?? info.hint,
    replayHint: replayCue(game, he),
    flipLocked: game.id === "flip-fever" && !game.canAct,
    echoBag: game.id === "echo-heist" ? game.carried : 0,
    pose,
    power:
      game.id === "skyshift" ? !!game.rush : game.id === "echo-heist" ? game.dashLeft > 0 : !!game.ball?.puff,
    dashWait: game.id === "echo-heist" ? Math.ceil(game.recharge) : 0,
    aiming: game.id === "flip-fever" && game.manualAim !== null,
  };
}
function status(g: Round, he: boolean) {
  const line = (en: string, heb: string) => (he ? heb : en);
  const gentle = g.pace === "gentle";
  if (g.id === "skyshift")
    return {
      counter: line("Gate ", "שער ") + Math.min(g.gates.length, g.passed + 1) + "/" + g.gates.length,
      prompt: g.rush
        ? line("Rush ×2", "טורבו ×2") + " · " + g.rush
        : (g.shields === null ? "" : line("Shields ", "מגנים ") + (g.shields - g.hits) + " · ") +
          line("Stars ", "כוכבים ") +
          g.streak +
          "/3",
      action: g.held ? line("Release to dive", "לשחרר לצלילה") : line("Hold to climb", "לחיצה לעלייה"),
      hint: gentle
        ? line("Aim for the star. Let go to dive.", "מכוונים לכוכב. משחררים כדי לצלול.")
        : line(
            "Let go to dive. Three stars double the next three gates.",
            "משחררים כדי לצלול. שלושה כוכבים מכפילים את הניקוד בשלושת השערים הבאים.",
          ),
      result:
        line("Gates cleared", "שערים שעברנו") +
        " " +
        (g.passed - g.hits) +
        "/" +
        g.gates.length +
        "  ·  " +
        line("Gold", "זהב") +
        " " +
        g.gold +
        "/" +
        g.gates.filter((gate) => gate.fork).length,
    };
  if (g.id === "flip-fever")
    return {
      counter: line("Toss ", "הקפצה ") + Math.min(g.tosses, g.shot + 1) + "/" + g.tosses,
      prompt: g.settling || g.done
        ? line("Served ", "הוגשו ") + g.served + "/" + g.tosses
        : (orders[g.shot + Number(g.wait > 0)] ? line("Hat", "כובע") : line("Plate", "צלחת")) +
          " · " + g.combo + "/3",
      action:
        g.manualAim !== null
          ? line("Release to flip", "לשחרר להקפצה")
          : g.wait > 0
            ? (g.settling ? line("Done!", "סיימנו!") : line("Next…", "הבא…"))
            : g.ball
              ? !g.canPuff
                ? line("In flight", "באוויר")
                : gentle
                  ? line("Aim assist", "עזרה בכיוון")
                  : line("Puff right", "נשיפה ימינה")
              : line("Flip", "הקפצה"),
      hint:
        g.manualAim !== null
          ? line("Slide the arrow into the ring, then let go.", "מחליקים את החץ לטבעת ומשחררים.")
          : g.ball
            ? g.ball.puff
              ? line("Watch where it lands!", "איפה זה ינחת?")
              : gentle
                ? line("Tap again to guide it home!", "עוד הקשה תעזור לנחות!")
                : line("Tap once more to blow it right.", "עוד הקשה תעיף אותו ימינה.")
            : line("Aim for the ring.", "מכוונים לטבעת."),
      result:
        line("Orders", "הזמנות") +
        " " +
        g.served +
        "/" +
        g.tosses +
        "  ·  " +
        line("Trick shots", "פעלולים") +
        " " +
        g.bonus,
    };
  return {
    counter: Math.max(0, Math.ceil(g.seconds - g.time)) + line(" sec", " שניות"),
    prompt: line("Bag ", "בתיק ") + g.carried + line(" · Saved ", " · בכספת ") + g.total,
    action: g.carried ? line("Bank ", "לשמור ") + value(g.carried) : line("Get a gem", "לאסוף יהלום"),
    hint: gentle
      ? line(
          "Collect a gem, then follow the dots home. Your shadow is friendly!",
          "אוספים יהלום ועוקבים אחרי הנקודות הביתה. הצל שלנו חבר!",
        )
      : g.carried
        ? g.safe > 0 && !g.banks && g.carried === 1
          ? line("Shield on. Bank now or collect another gem for 300.", "המגן פעיל. אפשר לשמור או לאסוף עוד יהלום בשביל 300.")
          : g.carried < 5
          ? line("Gold saves your bag. One more gem makes it ", "הזהב שומר את התיק. עוד יהלום יביא את הערך ל־") + value(g.carried + 1) + "."
          : line("Follow the gold arrows home for 1,500.", "עוקבים אחרי החצים הזהובים הביתה בשביל 1,500.")
        : g.dropped && !g.target
          ? line("The shadow took the bag. The next gem gives a shield!", "הצל לקח את התיק. היהלום הבא ייתן מגן!")
          : line("Your shadow follows the dashed trail. Double-tap to dash.", "הצל עוקב אחרי הקו המקווקו. הקשה כפולה לזינוק."),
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
  const instruction =
    id === "flip-fever"
      ? l(
          "Flip onto the plate. Tap, or drag the arrow and let go.",
          "מקפיצים לצלחת. מקישים או גוררים את החץ ומשחררים.",
        )
      : id === "echo-heist"
        ? l(
            "Tap a gem, then the gold circle. Double-tap to dash.",
            "מקישים על יהלום ואז על העיגול הזהוב. הקשה כפולה לזינוק.",
          )
        : copy.instruction;
  const [chase, setChase] = useState(() => !prefersReducedMotion());
  const viewRef = useRef(chase);
  const track = useRef<HTMLDivElement>(null);
  const keys =
    id === "skyshift"
      ? l("Space to climb, C for camera.", "רווח לעלייה, C למצלמה.")
      : id === "flip-fever"
        ? l("Space to flip or puff.", "רווח להקפצה או לנשיפה.")
        : (pace === "gentle" ? "" : l("A helper can press H to shield the bag. ", "אפשר לעזור עם מגן בלחיצה על H. ")) +
          l("Arrows to steer, Shift to dash, Space to collect, Enter to bank.", "חצים לתנועה, Shift לזינוק, רווח לאיסוף, Enter לשמירה.");
  const ActionIcon = id === "skyshift" ? ChevronsUp : id === "flip-fever" ? CookingPot : Gem;
  const hero = useStudioHero();
  const sheet = useMemo(
    () => hero.sheet ?? (hero.url ? avatarFallbackSheet(hero.url) : null),
    [hero.sheet, hero.url],
  );
  const canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState({ key: 0, course: 0, mark: null as number | null });
  const [ui, setUi] = useState(() => ({
    ...readout(newRound(id, undefined, pace), he),
    phase: "ready" as Phase,
    points: 0,
  }));
  const controls = useRef<{
    pause: () => void;
    dash: () => void;
    camera: (value: boolean) => void;
    resume: () => void;
    act: (point?: Point) => void;
    route: (kind: "gem" | "bank") => void;
    release: () => void;
    direction: (p: Point) => void;
  } | null>(null);
  const [width, setWidth] = useState(72);
  const phase = ui.phase;
  const targets =
    pace === "gentle"
      ? id === "skyshift"
        ? [100, 450, 900]
        : id === "flip-fever"
          ? [100, 400, 800]
          : [100, 400, 1000]
      : pace === "classic"
        ? id === "skyshift"
          ? [250, 950, 1800]
          : id === "flip-fever"
            ? [200, 600, 1100]
            : [300, 900, 2200]
        : id === "skyshift"
          ? [400, 1400, 2700]
          : id === "flip-fever"
            ? [300, 750, 1300]
            : [500, 1800, 3600];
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
    paint.view(viewRef.current);
    const game = newRound(
      id,
      (s) => {
        paint.signal(s);
        if (!previewPace) sound.play(s);
      },
      pace,
    );
    if (game.id === "echo-heist") game.startCourse(session.course);
    let active: Phase = "ready",
      previous = "",
      last = 0,
      carry = 0,
      raf = 0,
      disposed = false,
      dirty = true;
    const heldKeys = new Set<string>();
    let aimed: { x: number; y: number; id: number } | undefined;
    let lastTap: (Point & { at: number }) | undefined;
    let finishTime = 0,
      lastIdlePaint = 0;
    let view: View;
    /** The world's fit to this stage: CSS keeps the read-out and the controls clear of the field. */
    function frameStage() {
      const css = getComputedStyle(board), ratio = el.width / Math.max(1, el.clientWidth);
      const inset = (name: string) => (parseFloat(css.getPropertyValue(name)) || 0) * ratio;
      view = paint.frame(id, el.width, el.height, { top: inset("--field-top"), bottom: inset("--field-bottom") });
      setWidth(Math.max(24, Math.round((80 * view.s) / ratio)));
    }
    function camera(value: boolean) {
      paint.view(value);
      frameStage();
      dirty = true;
    }
    function dash() {
      if (game.id !== "echo-heist" || game.done || active === "paused") return;
      if (game.quickDash()) {
        if (active === "ready") {
          active = "play";
          last = 0;
        }
        refresh();
      }
    }
    const resize = () => {
      const factor = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.min(1920, Math.max(640, Math.round(el.clientWidth * factor)));
      const h = Math.max(1, Math.round((w * el.clientHeight) / Math.max(1, el.clientWidth)));
      const changed = el.width !== w || el.height !== h;
      if (changed) {
        el.width = w;
        el.height = h;
      }
      frameStage();
      if (changed && game.done) paint.draw(game, 0, false);
      dirty = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    function refresh() {
      const data = readout(game, he);
      const key = [
        active,
        game.points,
        data.counter,
        data.prompt,
        data.action,
        data.pose,
        data.dashWait,
        data.power,
        data.aiming,
        data.hint,
        data.flipLocked,
      ].join("|");
      if (previous !== key) {
        previous = key;
        setUi({ ...data, phase: active, points: game.points });
      }
    }
    function pause() {
      aimed = undefined;
      lastTap = undefined;
      if (active !== "play") {
        if (active === "ready") {
          game.clear();
          dirty = true;
          refresh();
        }
        return;
      }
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
      game.direction = steer(view, p);
    }
    function release() {
      game.release();
      if (game.id === "echo-heist") game.direction = { x: 0, y: 0 };
    }
    function route(kind: "gem" | "bank") {
      if (game.id !== "echo-heist" || game.done || active === "paused") return;
      if (kind === "bank" && !game.carried) return;
      if (active === "ready") { active = "play"; last = 0; }
      if (kind === "gem") game.collect();
      else game.bank();
      refresh();
    }
    controls.current = { pause, resume, act, release, direction, camera, dash, route };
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
      } else if (active === "ready") {
        if (game.id === "flip-fever") game.elapsed += dt;
        // Keep the moving aim responsive. Idle scenery can use a slower clock.
        dirty = dirty || game.id === "flip-fever" || (!low && now - lastIdlePaint >= 1000 / 25);
      } else if (active === "result" && finishTime < 1.1) {
        finishTime += dt;
        dirty = true;
      }
      if (dirty) {
        const elapsed =
          active === "ready" && lastIdlePaint ? Math.min(0.09, (now - lastIdlePaint) / 1000) : dt;
        paint.draw(game, active === "paused" ? 0 : elapsed, active === "ready");
        lastIdlePaint = now;
        const fraction =
          game.id === "skyshift"
            ? game.run / (game.gates.at(-1)!.x - 210)
            : game.id === "flip-fever"
              ? (game.shot + (game.wait > 0 ? 1 : game.ball ? Math.min(1, game.ball.age / 1.36) : 0)) /
                game.tosses
              : 1 - game.time / game.seconds;
        if (track.current)
          track.current.style.transform = "scaleX(" + Math.max(0, Math.min(1, fraction)) + ")";
        dirty = false;
        refresh();
      }
      if (!game.done || finishTime < 1.1) raf = requestAnimationFrame(frame);
    };
    function load(img: HTMLImageElement, src: string) {
      img.onload = () => {
        dirty = true;
      };
      img.src = src;
    }
    load(art.atlas, STUDIO3_HORIZON.stage[id]);
    if (id === "flip-fever") {
      load(art.pep, STUDIO3_CAST.pep.src360);
      load(art.chock, STUDIO3_CAST.chock.src360);
    }
    const visibility = () => {
      if (document.hidden) pause();
    };
    const point = (e: PointerEvent) => {
      const bounds = el.getBoundingClientRect();
      return paint.pointer(
        id,
        (e.clientX - bounds.left) / bounds.width,
        (e.clientY - bounds.top) / bounds.height,
      );
    };
    function down(e: PointerEvent) {
      if (!e.isPrimary && e.pointerType === "touch" && active === "play" && game.id === "echo-heist") {
        e.preventDefault();
        if (game.guard()) refresh();
        return;
      }
      if (!e.isPrimary || e.button !== 0 || game.done || active === "paused") return;
      e.preventDefault();
      el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      const p = point(e);
      if (game.id === "flip-fever" && !game.ball && game.wait <= 0) {
        aimed = { x: e.clientX, y: e.clientY, id: e.pointerId };
        return;
      }
      if (game.id === "echo-heist") {
        const at = e.timeStamp;
        if (
          lastTap &&
          at - lastTap.at < 330 &&
          Math.hypot(lastTap.x - p.x, lastTap.y - p.y) < 120 &&
          game.dash(p)
        ) {
          lastTap = undefined;
          refresh();
          return;
        }
        lastTap = { ...p, at };
      }
      act(p);
    }
    function move(e: PointerEvent) {
      if (game.id === "echo-heist" && !e.isPrimary) return;
      if (!el.hasPointerCapture(e.pointerId) || active === "paused" || game.done) return;
      if (game.id === "flip-fever" && aimed?.id === e.pointerId) {
        if (game.manualAim === null && Math.hypot(e.clientX - aimed.x, e.clientY - aimed.y) < 6) return;
        game.aim(point(e).x);
        dirty = true;
        refresh();
      }
      if (game.id === "echo-heist" && active === "play") game.action(point(e));
    }
    function up(e: PointerEvent) {
      if (aimed?.id === e.pointerId) {
        move(e);
        aimed = undefined;
        act();
      }
    }
    function cancel(e: PointerEvent) {
      if (game.id === "echo-heist" && !e.isPrimary) return;
      if (aimed?.id === e.pointerId) {
        aimed = undefined;
        game.clear();
        dirty = true;
        refresh();
      }
      release();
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
      if (id === "skyshift" && e.code === "KeyC" && e.type === "keydown" && !e.repeat) {
        viewRef.current = !viewRef.current;
        setChase(viewRef.current);
        camera(viewRef.current);
        return;
      }
      if (game.id === "echo-heist" && active === "play" && e.code === "KeyH") {
        if (e.type === "keydown" && !e.repeat && game.guard()) refresh();
        return;
      }
      if (id === "echo-heist" && (e.code === "ShiftLeft" || e.code === "ShiftRight")) {
        if (e.type === "keydown" && !e.repeat) dash();
        return;
      }
      if (id === "echo-heist" && (e.code === "Space" || e.code === "Enter")) {
        e.preventDefault();
        if (e.type === "keydown" && !e.repeat) route(e.code === "Space" ? "gem" : "bank");
        return;
      }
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
    el.addEventListener("pointerup", up);
    el.addEventListener("lostpointercapture", cancel);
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
      el.removeEventListener("pointerup", up);
      el.removeEventListener("lostpointercapture", cancel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [id, session.key, session.course, he, pace, previewPace]);
  const restart = (mark: number | null) => setSession((prev) => nextRound(prev, mark));
  const play = phase === "play" || phase === "ready";
  const action = () => controls.current?.act();
  const release = () => controls.current?.release();
  return (
    <section
      className="hzn"
      data-world={studio3Poster(id).world}
      data-horizon={id}
      data-phase={phase}
      data-pace={pace}
      data-power={ui.power || undefined}
      data-view={id === "skyshift" ? (chase ? "chase" : "side") : undefined}
      data-preview={previewPace ? "" : undefined}
      data-aiming={ui.aiming || undefined}
      dir={he ? "rtl" : "ltr"}
    >
      <div className="hzn__arena">
        <div className="hzn__hud" dir={he ? "rtl" : "ltr"}>
          <span>{ui.counter}</span>
          <span>{ui.prompt}</span>
          <b data-horizon-points="" key={ui.points}>
            {ui.points}
          </b>
        </div>
        <div className="hzn__progress" aria-hidden="true">
          <div ref={track} />
        </div>
        <div ref={stage} className="hzn__stage" dir="ltr">
          <canvas
            ref={canvas}
            tabIndex={play ? 0 : -1}
            role="application"
            aria-label={copy.title + ". " + instruction + " " + keys + " " + l("P to pause.", "P להשהיה.")}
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
                  pose={phase === "result" ? "cheer" : i ? "dash" : ui.pose}
                  kick={i ? 0 : ui.points}
                  x={width / 2}
                  y={width}
                  height={width}
                />
              ) : (
                <HeroAvatar
                  size={width}
                  mood={phase === "result" || ui.pose === "cheer" ? "cheer"
                    : ui.pose === "oops" ? "think" : phase === "play" ? "happy" : "wave"}
                  animate={false}
                  ring={false}
                  decorative
                />
              )}
            </div>
          ))}
        </div>
      </div>
      {play ? (
        <div className="hzn__panel">
          <p aria-live={id === "flip-fever" ? "polite" : undefined} aria-atomic="true">{phase === "ready" && !ui.aiming ? instruction : ui.hint}</p>
          {session.mark !== null && (
            <strong>
              {l("Beat", "שיא לשבירה")} {session.mark}
            </strong>
          )}
          <div className="hzn__row" role="group" aria-label={copy.title}>
            {id === "echo-heist" ? (
              <>
                <button type="button" className="hzn__primary" data-echo-collect="" disabled={ui.echoBag === 5}
                  onClick={() => { controls.current?.route("gem"); canvas.current?.focus({ preventScroll: true }); }}>
                  <Gem aria-hidden="true" />{l("Collect", "לאסוף")}
                </button>
                <button type="button" data-echo-bank="" disabled={!ui.echoBag}
                  onClick={() => { controls.current?.route("bank"); canvas.current?.focus({ preventScroll: true }); }}>
                  {ui.echoBag ? ui.action : l("Bank", "לשמור")}
                </button>
              </>
            ) : (
              <button
                className="hzn__primary"
                disabled={ui.flipLocked}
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
                <ActionIcon aria-hidden="true" />
                {ui.action}
              </button>
            )}
            {id === "skyshift" && (
              <button
                type="button"
                className="hzn__camera"
                data-camera-switch=""
                aria-pressed={chase}
                aria-label={l("Chase camera", "מצלמת מעקב")}
                onClick={() => {
                  viewRef.current = !viewRef.current;
                  setChase(viewRef.current);
                  controls.current?.camera(viewRef.current);
                  canvas.current?.focus({ preventScroll: true });
                }}
              >
                <Camera aria-hidden="true" />
                <span>{chase ? l("Side", "מהצד") : l("Chase", "מעקב")}</span>
              </button>
            )}
            {id === "echo-heist" && (
              <button
                type="button"
                data-horizon-dash=""
                disabled={!!ui.dashWait}
                aria-label={ui.dashWait ? l("Dash ready in ", "זינוק בעוד ") + ui.dashWait + l(" seconds", " שניות") : l("Dash", "זינוק")}
                onClick={() => {
                  controls.current?.dash();
                  canvas.current?.focus({ preventScroll: true });
                }}
              >
                <Zap aria-hidden="true" />
                {ui.dashWait ? ui.dashWait + l("s", " ש׳") : l("Dash", "זינוק")}
              </button>
            )}
            <button type="button" className="hzn__pause" disabled={phase === "ready"}
              aria-label={l("Pause", "הפסקה")} onClick={() => controls.current?.pause()}>
              <Pause />
            </button>
          </div>
        </div>
      ) : (
        <>
        {phase === "result" && !previewPace && <StudioConfetti key={session.key} />}
        <div className="hzn__panel hzn__end" role="status">
          {phase === "result" ? (
            <>
              <strong>
                <Trophy aria-hidden="true" size={22} /> {ui.points} {l("points", "נקודות")}
                <span
                  className="hzn__stars"
                  role="img"
                  aria-label={targets.filter((goal) => ui.points >= goal).length + l(" stars", " כוכבים")}
                >
                  {/* Only what was found: an empty star would say what was not. */}
                  {targets.filter((goal) => ui.points >= goal).map((goal) => (
                    <Star key={goal} data-earned="" fill="currentColor" />
                  ))}
                </span>
              </strong>
              <p>{ui.result}</p>
              {session.mark === null && ui.replayHint && <p className="hzn__replay-hint">{ui.replayHint}</p>}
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
                <button autoFocus className="hzn__primary" data-horizon-replay="" onClick={() => restart(session.mark)}>
                  <StepPicture picture="turn" />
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
                  <StepPicture picture="turn" />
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
        </>
      )}
    </section>
  );
}

export const Skyshift = (props: Props) => <HorizonGame id="skyshift" {...props} />;
export const FlipFever = (props: Props) => <HorizonGame id="flip-fever" {...props} />;
export const EchoHeist = (props: Props) => <HorizonGame id="echo-heist" {...props} />;
