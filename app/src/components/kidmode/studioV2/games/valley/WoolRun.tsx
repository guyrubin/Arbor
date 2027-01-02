import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Play } from "lucide-react";
import { STUDIO3_WOOL } from "../../../../../lib/studio3Art";
import { studioBopArt, studioMakerArt } from "../../../../../lib/kidThemeManifest";
import { kidSfx } from "../../../audio/kidAudio";
import { Stage, type RoundProps, type ValleyProps } from "./ValleyGameStage";
import { gameWords } from "./gameCopy";
import { WOOL_LEVELS, WOOL_MEADOW } from "./woolLevels";
import { BALL, BASKET, CLOUD, HILL, PAD, STEP, WORLD, ballHome, curve, dist, friendSide, lay, length, mirror, play, pull, smooth, spool, startRun, stepRun,
  type Board, type Pt, type Run, type RunEvent, type Scene, type Shape } from "./woolPhysics";
import { nearbyIdea, brookWords } from "./woolGuide";
import { drawYarn, yarnTone } from "./yarn";
import "./woolRun.css";

type Line = readonly Pt[];
type Phase = "draw" | "run" | "drop" | "miss" | "home";
const HILLS = WOOL_LEVELS.length;
/** Which hill each child had reached, for as long as the page is open. Nothing is saved. */
const reached = new Map<string, number>();

const still = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** Which way each friend's picture looks, so they always watch the ball. */
const LOOKS = { aya: 1, pep: -1, chock: -1 };

/** The happy pictures that still show a face over the rim of the basket. */
const CHEER = { aya: studioBopArt("aya-happy"), pep: studioMakerArt("kit-pep-front-480"), chock: studioBopArt("chock-happy") };

/** Lay a few lines from one spool, in order. */
function dress(lines: readonly Line[], scene: Scene, yarn: number): Line[] {
  let left = yarn;
  return lines.map(line => { const laid = lay(line, scene, left, true); left -= length(laid); return laid; });
}
const path = (line: Line) => line.map(([x, y], i) => (i ? "L" : "M") + Math.round(x) + " " + Math.round(y)).join("");

function Hill({ level: index, replay, meadow, advance, ...props }: RoundProps & { meadow: boolean }) {
  const { lang, childId } = props;
  const level = meadow ? WOOL_MEADOW : WOOL_LEVELS[index];
  const all = gameWords[lang], words = all.wool;
  const [shape, setShape] = useState<Shape>(() => typeof window !== "undefined" && window.innerHeight > window.innerWidth ? "tall" : "wide");
  const [scale, setScale] = useState(0);
  const world = WORLD[shape];
  const base = useMemo<Board>(() => replay % 2 ? mirror(level.boards[shape], world.w) : level.boards[shape], [level, replay, shape, world.w]);
  // In the meadow the toys can be pushed around.
  const [toys, setToys] = useState<{ pads?: Scene["pads"]; puffs?: Scene["puffs"] }>({});
  const scene = useMemo<Board>(() => ({ ...base, ...toys }), [base, toys]);
  const yarn = spool(level, base);
  const dir = base.dir ?? 1, side = friendSide(base);

  const [history, setHistory] = useState<readonly (readonly Line[])[]>([[]]);
  const lines = history[history.length - 1];
  const setLines = useCallback((next: readonly Line[]) => setHistory(h => [...h.slice(-24), next]), []);
  const [draft, setDraft] = useState<{ lines: readonly Line[] } | null>(null);
  const shown = draft?.lines ?? lines;
  const used = shown.reduce((sum, line) => sum + length(line), 0);
  const [phase, setPhase] = useState<Phase>("draw");
  const [why, setWhy] = useState<"ground" | "rest">("ground");
  const [dots, setDots] = useState(false);
  const [route, setRoute] = useState(0);
  const misses = useRef(0);
  const discovery = useRef<"build" | "float" | "ride" | "bounce">("build");
  const friend = useRef<HTMLDivElement>(null);
  const trace = (event: RunEvent) => {
    if (event.kind === "splash") discovery.current = "ride";
    if (event.kind === "board") discovery.current = "float";
    if (event.kind === "pad") discovery.current = "bounce";
  };
  const [note, setNote] = useState("");
  const [sewn, setSewn] = useState<ReadonlySet<number>>(new Set());
  const [poke, setPoke] = useState<{ what: string; n: number }>({ what: "", n: 0 });

  const field = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const yarnCanvas = useRef<HTMLCanvasElement>(null);
  const trailCanvas = useRef<HTMLCanvasElement>(null);
  const ball = useRef<HTMLDivElement>(null);
  const wool = useRef<HTMLImageElement>(null);
  const clouds = useRef<(HTMLImageElement | null)[]>([]);
  const loops = useRef<(SVGGElement | null)[]>([]);
  const stroke = useRef<{ pointer: number; raw: Pt[]; from: readonly Line[]; onBall: boolean; moved: boolean; sound: number; empty: boolean; frame: number } | null>(null);
  const drag = useRef<{ pointer: number; line: Line; edited?: boolean } | null>(null);
  const run = useRef<Run | null>(null);

  const busy = phase === "run" || phase === "drop", complete = phase === "home" && !meadow;
  const guide = base.ideas[route] ? route : 0;
  const line = phase === "home" ? words.home[level.friend] : busy ? words.rolling
    : dots ? words.dots : phase === "miss" ? (meadow ? brookWords[lang][discovery.current] : words[why])
    : note || (meadow ? brookWords[lang].build : lines.length && lines.length >= Math.min(level.lines, base.ideas[0]?.length ?? 1) ? words.ready : words.idea[level.idea]);

  /* ── the board fits the space, in whichever shape gives more hill ── */
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const size = (s: Shape) => Math.min(width / WORLD[s].w, height / WORLD[s].h);
      const area = (s: Shape) => size(s) ** 2 * WORLD[s].w * WORLD[s].h;
      const next: Shape = area("tall") > area("wide") ? "tall" : "wide";
      setShape(next); setScale(size(next));
    };
    fit();
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    watch?.observe(el);
    return () => watch?.disconnect();
  }, []);
  // Turning the phone keeps the drawing: it is stretched onto the other board.
  const was = useRef(shape);
  useEffect(() => {
    if (was.current === shape) return;
    const a = WORLD[was.current], b = WORLD[shape];
    was.current = shape;
    run.current = null; stroke.current = null; drag.current = null;
    setDraft(null); setToys({}); setSewn(new Set());
    setPhase(p => p === "home" ? p : "draw");
    setHistory(h => [dress(h[h.length - 1].map(l => smooth(l.map(([x, y]): Pt => [x * b.w / a.w, y * b.h / a.h]))), base, yarn)]);
  }, [shape, base, yarn]);

  /* ── canvases ── */
  const paper = useCallback((canvas: HTMLCanvasElement | null) => {
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !scale) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(world.w * scale * dpr), h = Math.round(world.h * scale * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / world.w, 0, 0, h / world.h, 0, 0);
    return ctx;
  }, [scale, world]);
  useLayoutEffect(() => {
    const ctx = paper(yarnCanvas.current);
    if (!ctx) return;
    ctx.clearRect(0, 0, world.w, world.h);
    const shade = getComputedStyle(yarnCanvas.current!).getPropertyValue("--mk-shadow").trim();
    shown.forEach((one, i) => drawYarn(ctx, one, yarnTone(yarnCanvas.current!, i), shade));
  }, [shown, paper, world]);
  const clearTrail = useCallback(() => paper(trailCanvas.current)?.clearRect(0, 0, world.w, world.h), [paper, world]);
  const thread = useCallback((points: readonly Pt[]) => {
    const ctx = paper(trailCanvas.current);
    if (!ctx || points.length < 2) return;
    const style = getComputedStyle(trailCanvas.current!);
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [width, tone] of [[6, "red"], [3, "clay-light"]] as const) {
      ctx.lineWidth = width; ctx.strokeStyle = style.getPropertyValue("--mk-" + tone).trim();
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
    }
  }, [paper]);

  /* ── the ball ── */
  const place = useCallback((x: number, y: number, turn = 0, along: Pt = [0, -1], squash = 0, stretch = 0) => {
    if (!ball.current || !wool.current) return;
    if (friend.current) {
      // Lean towards the yarn as it approaches, then straighten up to catch it.
      const dx = x - scene.basket[0];
      const reach = Math.max(0, 1 - Math.abs(dx) / (world.w * .6));
      friend.current.style.setProperty("--wool-lean", (Math.sign(dx) * reach * (1 - reach) * 36) + "deg");
    }
    const angle = Math.atan2(along[1], along[0]);
    const long = 1 - .3 * squash + stretch, wide = 1 + .2 * squash - stretch * .7;
    ball.current.style.transform = `translate(${(x - BALL) * scale}px, ${(y - BALL) * scale}px) rotate(${angle}rad) scale(${long}, ${wide}) rotate(${-angle}rad)`;
    wool.current.style.transform = `rotate(${turn}rad)`;
  }, [scale, scene, world]);
  const rest = useCallback(() => {
    const [x, y] = ballHome(scene);
    place(x, y);
    scene.clouds?.forEach((_, i) => { if (clouds.current[i]) clouds.current[i]!.style.transform = ""; });
    scene.swings?.forEach((_, i) => { if (loops.current[i]) loops.current[i]!.style.transform = ""; });
  }, [place, scene]);
  const inBasket = useCallback(() => place(scene.basket[0], scene.basket[1] + 24), [place, scene]);
  useLayoutEffect(() => { if (busy) return; if (phase === "home") inBasket(); else rest(); }, [phase, busy, rest, inBasket]);

  const touch = (what: string) => setPoke(p => ({ what, n: p.n + 1 }));
  const land = useCallback((ending: Run["ending"]) => {
    if (ending === "basket") { setPhase("home"); kidSfx("finish"); return; }
    if (!meadow && ++misses.current >= 2) {
      // Trace a possible route without modifying the child's own yarn.
      setRoute(nearbyIdea(base, lines, replay));
      setDots(true);
    }
    setWhy(ending === "rest" ? "rest" : "ground"); setPhase("miss"); kidSfx("tryAgain", .7);
  }, [meadow, base, lines, replay]);
  // The meadow never ends: the ball comes out of the basket for another go.
  useEffect(() => {
    if (phase !== "home" || !meadow) return;
    const timer = window.setTimeout(() => setPhase("draw"), 1900);
    return () => window.clearTimeout(timer);
  }, [phase, meadow]);

  const hear = (event: RunEvent) => {
    trace(event);
    if (event.kind === "splash") { touch("splash"); kidSfx("pageTurn", .45); return; }
    if (event.kind === "button") { setSewn(set => new Set(set).add(event.index)); kidSfx("correct", .4); return; }
    if (event.kind === "pad") { touch("pad" + event.index); kidSfx("correct", .55); }
    else if (event.kind === "grab" || event.kind === "board") kidSfx("pageTurn", .5);
    else if (event.kind === "let-go" || event.kind === "tip") kidSfx("pageTurn", .3);
    else { if (event.kind === "friend") touch("friend"); kidSfx("tap", Math.min(.8, .15 + event.force / 1400)); }
  };
  const hearNow = useRef(hear); hearNow.current = hear;

  useEffect(() => {
    if (phase !== "run") return;
    if (still()) {
      // No motion: the thread shows the whole way at once, then the answer.
      const whole = play(scene, shape, lines);
      whole.events.forEach(trace);
      thread(whole.path); setSewn(whole.sewn);
      land(whole.ending);
      return;
    }
    const now = run.current = startRun(scene, shape, lines);
    let frame = 0, last = 0, spare = 0, mark: Pt = [now.x, now.y];
    const tick = (time: number) => {
      if (run.current !== now) return;
      spare += Math.min(.05, last ? (time - last) / 1000 : 0); last = time;
      while (spare >= STEP && !now.ending) { spare -= STEP; stepRun(now).forEach(event => hearNow.current(event)); }
      const speed = Math.hypot(now.vx, now.vy);
      const free = !now.onYarn && !now.ride && speed > 420;
      place(now.x, now.y, now.turn, free && now.squash < .15 ? [now.vx / speed, now.vy / speed] : now.hit, now.squash, free && now.squash < .15 ? Math.min(.14, speed / 9000) : 0);
      if (dist(mark, [now.x, now.y]) > 7) { thread([mark, [now.x, now.y]]); mark = [now.x, now.y]; }
      now.clouds.forEach(([x, y], i) => {
        const [fx, fy] = scene.clouds![i].from;
        if (clouds.current[i]) clouds.current[i]!.style.transform = `translate(${(x - fx) * scale}px, ${(y - fy) * scale}px)`;
      });
      scene.swings?.forEach((_, i) => {
        const el = loops.current[i];
        if (el) el.style.transform = now.swing?.index === i ? `rotate(${-now.swing.angle}rad)` : now.spent.has("swing" + i) ? `rotate(${-.5 * dir * Math.cos(now.t * 5)}rad)` : "";
      });
      if (now.ending) { setPhase(now.ending === "basket" ? "drop" : "run"); if (now.ending !== "basket") finish(now); return; }
      frame = requestAnimationFrame(tick);
    };
    // A miss is a soft plop, then the ball hops back up to its hill.
    let hop: Animation | undefined;
    const finish = (end: Run) => {
      const [hx, hy] = ballHome(scene);
      const from = `translate(${(end.x - BALL) * scale}px, ${(end.y - BALL) * scale}px)`, to = `translate(${(hx - BALL) * scale}px, ${(hy - BALL) * scale}px)`;
      const top = `translate(${((end.x + hx) / 2 - BALL) * scale}px, ${(Math.min(end.y, hy) - 210) * scale}px)`;
      touch("giggle");
      hop = ball.current?.animate?.([{ transform: from, easing: "ease-out" }, { transform: top, easing: "ease-in" }, { transform: to }], { duration: 620, delay: 260 });
      if (hop) hop.onfinish = () => land(end.ending); else land(end.ending);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); hop?.cancel(); };
  }, [phase, scene, shape, lines, scale, dir, place, thread, land]);

  // The last little drop into the basket.
  useEffect(() => {
    if (phase !== "drop") return;
    const end = run.current, [bx, by] = scene.basket;
    const at = (x: number, y: number) => `translate(${(x - BALL) * scale}px, ${(y - BALL) * scale}px)`;
    const fall = end && ball.current?.animate?.([
      { transform: at(end.x, end.y), easing: "cubic-bezier(.4,0,.7,.6)" }, { transform: at(bx, by - BALL * .7), offset: .4, easing: "ease-in" },
      { transform: at(bx, by + 34) + " scale(1.08,.9)", offset: .75 }, { transform: at(bx, by + 24) }], { duration: 460, fill: "forwards" });
    const timer = window.setTimeout(() => land("basket"), 440);
    return () => { window.clearTimeout(timer); fall && fall.cancel(); };
  }, [phase, scene, scale, land]);

  const go = () => {
    if (busy || complete) return;
    if (stroke.current || drag.current) return;
    discovery.current = "build";
    touch("");
    clearTrail(); setSewn(new Set()); setDots(false); setNote(""); setPhase("run"); kidSfx("tap");
  };

  /* ── drawing ── */
  const spot = (event: PointerEvent): Pt => {
    const box = board.current!.getBoundingClientRect();
    return [Math.min(world.w - 12, Math.max(12, (event.clientX - box.left) / scale)), Math.min(world.floor - 6, Math.max(12, (event.clientY - box.top) / scale))];
  };
  const change = (next: readonly Line[]) => { setLines(next); setPhase("draw"); setNote(""); };
  const drawn = () => {
    const s = stroke.current;
    if (!s || s.raw.length < 2) return null;
    const left = yarn - s.from.reduce((sum, one) => sum + length(one), 0);
    const all = smooth(s.raw);
    if (length(all) > left && !s.empty) { s.empty = true; kidSfx("tap", .5); }
    return lay(all, scene, left, true);
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || busy || complete || stroke.current) return;
    const at = spot(event), home = phase === "home" ? scene.basket : ballHome(scene);
    // Out of lines or out of yarn: the nearest line makes way for the new one.
    const near = (one: Line) => Math.min(...one.map(p => dist(p, at)));
    const left = yarn - used;
    const from = lines.length >= level.lines || (lines.length && left < 200)
      ? lines.filter(one => one !== [...lines].sort((a, b) => near(a) - near(b))[0]) : lines;
    stroke.current = { pointer: event.pointerId, raw: [at], from, onBall: dist(at, home) < BALL * 1.6, moved: false, sound: 0, empty: false, frame: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const s = stroke.current;
    if (!s || s.pointer !== event.pointerId) return;
    const batch = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const one of batch.length ? batch : [event.nativeEvent]) {
      const at = spot(one as unknown as PointerEvent);
      if (dist(at, s.raw[s.raw.length - 1]) > 5) s.raw.push(at);
    }
    if (!s.moved && (length(s.raw) < 26 / Math.max(.3, scale) * .5)) return;
    if (!s.moved) { s.moved = true; clearTrail(); setPhase("draw"); }
    const total = length(s.raw);
    if (!s.empty && total - s.sound > 190) { s.sound = total; kidSfx("pageTurn", .14); }
    if (!s.frame) s.frame = requestAnimationFrame(() => {
      s.frame = 0;
      if (stroke.current !== s) return;
      const one = drawn();
      if (one) setDraft({ lines: [...s.from, one] });
    });
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const s = stroke.current;
    if (!s || s.pointer !== event.pointerId) return;
    const one = s.moved && event.type === "pointerup" ? drawn() : null;
    cancelAnimationFrame(s.frame);
    stroke.current = null; setDraft(null);
    if (one && length(one) > 70) { change([...s.from, one]); setDots(false); kidSfx("tap", .6); }
    else if (!s.moved && s.onBall && event.type === "pointerup") go();
  };

  /* ── a line's two ends can be pulled, by hand or with the arrows ── */
  const pulled = (n: number, end: 0 | 1, to: Pt, one: Line) => {
    const others = lines.filter((_, i) => i !== n);
    const left = yarn - others.reduce((sum, other) => sum + length(other), 0);
    return lines.map((other, i) => i === n ? lay(smooth(pull(one, end, to), 2), scene, left, true) : other);
  };
  const nudge = (event: KeyboardEvent, at: Pt, apply: (to: Pt) => void) => {
    const way = ({ ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const)[event.key as "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"];
    if (!way || busy || complete) return;
    event.preventDefault();
    const by = event.shiftKey ? 80 : 28;
    const to: Pt = [Math.min(world.w - 12, Math.max(12, at[0] + (way === "left" ? -by : way === "right" ? by : 0))),
      Math.min(world.floor - 6, Math.max(12, at[1] + (way === "up" ? -by : way === "down" ? by : 0)))];
    clearTrail(); apply(to);
    const above = to[1] - scene.basket[1];
    setNote(words.moved[way] + ", " + words.near[above < -40 ? "above" : above > 40 ? "below" : "at"] + ".");
  };
  const idea = (n: number) => { clearTrail(); setDots(false); change(dress(base.ideas[n].map(curve), scene, yarn)); setNote(words.laid); kidSfx("pageTurn", .5); };

  const toy = (kind: 0 | 1, i: number, to: Pt) => {
    const at: Pt = [Math.min(world.w - 90, Math.max(90, to[0])), Math.min(world.floor - 120, Math.max(180, to[1]))];
    if (kind) setToys(t => ({ ...t, puffs: (t.puffs ?? base.puffs)!.map((p, n) => n === i ? { ...p, at } : p) }));
    else setToys(t => ({ ...t, pads: (t.pads ?? base.pads)!.map((p, n) => n === i ? at : p) }));
    setPhase("draw");
  };

  const unit = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: x * scale, top: y * scale, width: w * scale, height: h * scale });
  const hill = (key: string, [x, y]: Pt, art: string) =>
    <img key={key} className="vg-wool-hill" src={art} alt="" draggable={false} style={unit(x - HILL.half, y - 2, HILL.half * 2, world.floor - y + 30)} />;
  const [bx, by] = scene.basket;
  const basketBox = unit(bx - BASKET.half * 1.13, by - 26, BASKET.half * 2.26, BASKET.tall + 40);
  const left = Math.max(0, 1 - used / yarn);
  const happy = phase === "home";

  return <Stage {...props} level={index} replay={replay} advance={advance} childId={childId} steps={HILLS} freePlay={meadow} face={level.friend} after={words.meadow}
    sky={STUDIO3_WOOL.sky[meadow || (index + replay * 5) % 10 < 5 ? "day" : "evening"]}
    complete={complete} busy={busy} line={line}
    onHint={meadow ? undefined : () => { if (dots) idea(guide); else { setRoute(nearbyIdea(base, lines, replay)); setDots(true); setNote(""); setPhase("draw"); kidSfx("tap"); } }}
    onReset={() => { misses.current = 0; drag.current = null; stroke.current = null; setDraft(null); clearTrail(); setHistory([[]]); setToys({}); setDots(false); setNote(""); setSewn(new Set()); setPhase("draw"); }}
    onUndo={() => { if (busy || history.length < 2) return; clearTrail(); setHistory(h => h.length > 1 ? h.slice(0, -1) : h); setNote(""); setPhase("draw"); kidSfx("tap"); }}
    main={<>
      {meadow && <button type="button" className="vg-tool" data-wool-again="" disabled={busy} onClick={advance}>{words.fresh}</button>}
      <button className="studio-v2__action-button vg-wool-go" type="button" disabled={busy} data-wool-go="" data-ready={lines.length > 0} onClick={go}>
        <Play size={20} aria-hidden="true" />{words.go}</button>
    </>}>
    <div className="vg-wool" ref={field} data-shape={shape} data-phase={phase} data-meadow={meadow || undefined}>
      <div className="vg-wool-board" ref={board} style={{ width: world.w * scale, height: world.h * scale }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {scale > 0 && <>
          {scene.brook && <div aria-hidden="true" className="vg-wool-brook"
            style={unit(scene.brook.left, scene.brook.surface, scene.brook.right - scene.brook.left, world.floor - scene.brook.surface)}>
            <svg viewBox="0 0 500 100" preserveAspectRatio="none" style={{ transform: `scaleX(${dir})` }}>
              {[18, 40, 65].map((y, i) => <path key={i} d={`M0 ${y} q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0`} />)}
            </svg>
          </div>}
          {scene.puffs?.map(({ at: [x, y], half }, i) => <div key={i} className="vg-wool-wind" style={unit(x - half[0], y - half[1], half[0] * 2, Math.min(half[1] * 2, world.floor - y + half[1]))}>
            <svg viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true">{[18, 50, 82].map((cx, n) =>
              <path key={cx} style={{ animationDelay: -n * .55 + "s" }} d={`M${cx} 296c-16-34 14-62 0-104s14-62 0-104 10-44 0-70`} />)}</svg>
          </div>)}
          {scene.swings?.map(({ peg: [x, y] }, i) => {
            const tall = (world.floor - y + 24) / 574;
            return <img key={i} className="vg-wool-post" src={STUDIO3_WOOL.post} alt="" draggable={false}
              style={{ ...unit(x - 203 * tall * .8, y - 101 * tall, 220 * tall * .8, 675 * tall) }} />;
          })}
          {scene.mounds?.map((at, i) => hill("m" + i, at, STUDIO3_WOOL.hills.sage))}
          {scene.aloft ? <img className="vg-wool-cloud vg-wool-perch" src={STUDIO3_WOOL.cloud} alt="" draggable={false}
              style={unit(scene.start[0] - 150, scene.start[1] - 14, 300, 172)} />
            : hill("start", scene.start, STUDIO3_WOOL.hills.green)}
          {hill("end", [bx, by + BASKET.tall], STUDIO3_WOOL.hills.sage)}
          {scene.puffs?.map(({ at: [x, y], half }, i) => {
            const cy = Math.min(world.floor - 118, y + half[1] - 90);
            return <div key={i} className="vg-wool-pinwheel" style={unit(x - 72, cy - 72, 144, world.floor - cy + 96)}>
              <img src={STUDIO3_WOOL.stick} alt="" draggable={false} /><img src={STUDIO3_WOOL.sail} alt="" draggable={false} />
            </div>;
          })}
          {scene.pads?.map(([x, y], i) => <div key={i} className="vg-wool-pad" data-poke={poke.what === "pad" + i ? poke.n : undefined}
              style={unit(x - PAD.half - 6, y - 4, PAD.half * 2 + 12, 198)}>
            {y + 176 < world.floor && <img className="vg-wool-stool" src={STUDIO3_WOOL.hills.green} alt="" draggable={false} style={{ height: (world.floor - y - 150) * scale }} />}
            <img key={poke.what === "pad" + i ? poke.n : 0} src={STUDIO3_WOOL.mushroom} alt="" draggable={false} />
          </div>)}
          {scene.buttons?.map(([x, y], i) => <span key={i} className="vg-wool-button" data-sewn={sewn.has(i)} aria-hidden="true"
            style={{ ...unit(x - 37, y - 37, 74, 74), backgroundImage: `url(${STUDIO3_WOOL.buttons})`, backgroundPositionX: ((i + index) % 6) * 20 + "%" }} />)}
          <canvas className="vg-wool-trail" ref={trailCanvas} aria-hidden="true" />
          <canvas ref={yarnCanvas} aria-hidden="true" />
          {dots && <svg className="vg-wool-dots" viewBox={`0 0 ${world.w} ${world.h}`} aria-hidden="true">
            {dress(base.ideas[guide].map(curve), scene, yarn).map((one, i) => <path key={i} d={path(one)} />)}
          </svg>}
          {scene.swings?.map(({ peg: [x, y], length: long }, i) => <svg key={i} className="vg-wool-loop" aria-hidden="true" viewBox="-80 0 160 420" style={unit(x - 80, y, 160, 420)}>
            <g ref={el => { loops.current[i] = el; }}>
              <path d={`M0 0V${long - 58}`} /><ellipse cx="0" cy={long} rx="54" ry="58" /><path className="vg-wool-twist" d={`M0 0V${long - 58}`} /><ellipse className="vg-wool-twist" cx="0" cy={long} rx="54" ry="58" />
            </g>
          </svg>)}
          <div ref={friend} className="vg-wool-friend" data-friend={level.friend} data-cheer={happy} data-rolling={busy} data-poke={poke.what === "friend" || poke.what === "giggle" || poke.what === "splash" ? poke.what : undefined} key={poke.what === "friend" || poke.what === "giggle" || poke.what === "splash" ? "f" + poke.n : "f"}
            style={unit(bx + side * 74 - 145, by + BASKET.tall - 268, 290, 290)}>
            <img src={happy ? CHEER[level.friend] : studioBopArt(level.friend + "-idle")} alt="" draggable={false} style={LOOKS[level.friend] === side ? { scale: "-1 1" } : undefined} />
          </div>
          <img className="vg-wool-basket" src={STUDIO3_WOOL.basket} alt="" draggable={false} style={basketBox} />
          {scene.clouds?.map(({ from: [x, y] }, i) => <img key={i} ref={el => { clouds.current[i] = el; }} className="vg-wool-cloud" src={STUDIO3_WOOL.cloud} alt="" draggable={false}
            style={unit(x - CLOUD.half - 14, y - 12, CLOUD.half * 2 + 28, 158)} />)}
          <div className="vg-wool-ball" ref={ball} data-ready={!busy && !happy && lines.length > 0} style={{ width: BALL * 2 * scale, height: BALL * 2 * scale }}>
            <img ref={wool} src={STUDIO3_WOOL.ball} alt="" draggable={false} />
          </div>
          <img className="vg-wool-basket vg-wool-basket-front" src={STUDIO3_WOOL.basket} alt="" draggable={false} style={basketBox} />
          {happy && <div className="vg-wool-tufts" aria-hidden="true" style={{ left: bx * scale, top: by * scale }}>{Array.from({ length: 10 }, (_, i) =>
            <i key={i} style={{ "--turn": (i - 4.5) * 17 + "deg", "--far": -(90 + (i * 37) % 60) * Math.max(.6, scale * 1.6) + "px", "--late": (i * 29) % 90 + "ms" } as CSSProperties} data-tone={i % 4} />)}</div>}
          <div className="vg-wool-meadow" aria-hidden="true" style={{ top: (world.floor - 34) * scale, backgroundImage: `url(${STUDIO3_WOOL.meadow})`, "--turf": 110 * Math.max(scale, .5) + "px" } as CSSProperties} />
          {!complete && <div className="vg-wool-spool" aria-hidden="true" data-empty={left < .03} style={{ "--left": left } as CSSProperties}>
            <img src={STUDIO3_WOOL.spool} alt="" draggable={false} /><img src={STUDIO3_WOOL.spool} alt="" draggable={false} /></div>}
          {!busy && !complete && !draft && <>
            {lines.map((one, n) => ([0, 1] as const).map(end => {
              const at = one[end ? one.length - 1 : 0];
              return <button key={n + "-" + end} type="button" className="vg-wool-knob" data-wool-knob={n + "-" + end} data-tone={n % 4} data-quiet={dist(at, ballHome(scene)) < 130 || undefined}
                aria-label={words.end(n + 1, !!end)} style={{ left: at[0] * scale, top: at[1] * scale }}
                onKeyDown={event => nudge(event, at, to => change(pulled(n, end, to, one)))}
                onPointerDown={event => { if (!event.isPrimary) return; event.stopPropagation(); drag.current = { pointer: event.pointerId, line: one }; event.currentTarget.setPointerCapture(event.pointerId); }}
                onPointerMove={event => {
                  if (drag.current?.pointer !== event.pointerId) return;
                  event.stopPropagation(); clearTrail();
                  const next = pulled(n, end, spot(event), drag.current.line);
                  if (!drag.current.edited) {
                    drag.current.edited = true;
                    setLines(next);
                  } else setHistory(h => [...h.slice(0, -1), next]);
                  setPhase("draw"); setNote("");
                }}
                onPointerUp={event => { event.stopPropagation(); if (drag.current) kidSfx("tap", .5); drag.current = null; }}
                onPointerCancel={() => { drag.current = null; }}><i /></button>;
            }))}
            {meadow && [...(scene.pads ?? []).map((at, i) => ({ at, i, kind: 0 as const })), ...(scene.puffs ?? []).map((p, i) => ({ at: p.at, i, kind: 1 as const }))].map(({ at, i, kind }) =>
              <button key={kind + "-" + i} type="button" className="vg-wool-toy" data-wool-toy={kind + "-" + i} aria-label={words.toys[kind]}
                style={kind ? unit(at[0] - 80, Math.min(world.floor - 118, at[1] + scene.puffs![i].half[1] - 90) - 80, 160, 190) : unit(at[0] - PAD.half, at[1], PAD.half * 2, 170)}
                onKeyDown={event => nudge(event, at, to => toy(kind, i, to))}
                onPointerDown={event => { event.stopPropagation(); clearTrail(); const p = spot(event); drag.current = { pointer: event.pointerId, line: [[p[0] - at[0], p[1] - at[1]]] }; event.currentTarget.setPointerCapture(event.pointerId); }}
                onPointerMove={event => { if (drag.current?.pointer !== event.pointerId) return; event.stopPropagation(); const p = spot(event), [grip] = drag.current.line; toy(kind, i, [p[0] - grip[0], p[1] - grip[1]]); }}
                onPointerUp={event => { event.stopPropagation(); drag.current = null; kidSfx("tap", .5); }} onPointerCancel={() => { drag.current = null; }} />)}
          </>}
        </>}
      </div>
      {!busy && !complete && base.ideas.length > 0 && <div className="vg-wool-ready" role="group" aria-label={words.lines}>
        {base.ideas.map((_, i) => <button key={i} type="button" className="vg-tool" data-wool-idea={i} onClick={() => idea(i)}>{words.line(i + 1)}</button>)}
      </div>}
    </div>
  </Stage>;
}

export default function WoolRun(props: ValleyProps) {
  const [at, setAt] = useState(() => reached.get(props.childId) ?? 0);
  const round = HILLS + 1, step = at % round;
  useEffect(() => { reached.set(props.childId, at); }, [at, props.childId]);
  return <Hill {...props} key={at} meadow={step === HILLS} level={Math.min(step, HILLS - 1)} replay={Math.floor(at / round)} advance={() => setAt(n => n + 1)} />;
}
