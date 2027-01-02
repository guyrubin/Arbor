import { fitView, flightLens, roofLens, project, toStage, toWorld, unproject } from "./camera";
import { crystal3D, flapjack3D, glider3D } from "./models";
import { doors, landing, panX, panY, T, gravity, orders, value } from "./round";

/** A painter per mount. No network, canvas readback, storage, or profile images.
 * The actual StudioPlayHero stays in the DOM above the board. */
export function createPainter(c, art, actors, he, low) {
  const TAU = Math.PI * 2,
    sin = Math.sin,
    cos = Math.cos,
    abs = Math.abs,
    clamp = (n, a, b) => Math.max(a, Math.min(n, b));
  let ripples = [],
    fx = [],
    words = [],
    clock = 0,
    t = 0;
  function ready(image) {
    return image?.complete && image.naturalWidth > 0;
  }
  // Render in world units. `view` is the rectangle of the world this stage shows:
  // a taller or wider screen reveals more scenery, never a distorted board.
  let view = fitView("skyshift", 960, 540, { top: 0, bottom: 0 }, !low),
    footer = 0,
    lens = roofLens({ x: 480, y: 277 }, true),
    chase = !low,
    facing = 1;
  let flight = flightLens(0, 283),
    readyTime = 0;
  function frame(id, width, height, insets) {
    view = fitView(id, width, height, insets, chase);
    footer = insets.bottom / view.s;
    return view;
  }
  function wash(...colors) {
    box(view.x - 2, view.y - 2, view.w + 4, view.h + 4, 0, grad(0, 540, ...colors));
  }
  /** The scenery covers the view. `rest`: a height in the picture (0..1) that sits at a world y. */
  function scene(pan = 0, tilt = 0, rest = null) {
    if (!ready(art.atlas)) return false;
    const a = art.atlas,
      ratio = a.naturalWidth / a.naturalHeight;
    const height = Math.max(view.w / ratio, view.h) * (low ? 1.002 : 1.074);
    const spare = (height - view.h) / 2;
    const middle = view.y + view.h / 2;
    const wanted = rest ? rest.y - (rest.at - 0.5) * height : middle;
    c.drawImage(
      a,
      view.x + (view.w - height * ratio) / 2 + (low ? 0 : pan),
      clamp(wanted, middle - spare, middle + spare) - height / 2 + (low ? 0 : clamp(tilt, -spare, spare)),
      height * ratio,
      height,
    );
    return true;
  }
  function pointer(id, u, v) {
    const p = toWorld(view, u, v);
    const q = id === "echo-heist" ? unproject(lens, p) : p;
    return { x: clamp(q.x, 67, 893), y: clamp(q.y, 102, 461) };
  }
  function move(index, x, y, size, face = 1, angle = 0, opacity = 1) {
    const el = actors[index];
    if (!el) return;
    el.hidden = false;
    const at = toStage(view, { x, y });
    el.style.left = at.x * 100 + "%";
    el.style.top = at.y * 100 + "%";
    el.style.transform =
      "translate(-50%, -50%) rotate(" + angle + "rad) scale(" + size * face + "," + size + ")";
    el.style.opacity = opacity;
  }
  function deck(x, y, angle, powered) {
    group(x, y, angle);
    glow(0, 0, 55, powered ? "#ffcd55a0" : "#9afcff90");
    path([-51, 1, -29, -7, 31, -7, 54, -15, 41, 3, 14, 9, -38, 7], "#101f42", "#fffcec", 3);
    line([-38, 2, 24, 2, 43, -5], powered ? "#ffd04d" : "#4fffee", 4);
    line([-43, 1, -64, 6], powered ? "#fff5b0" : "#d0fffc", 5);
    end();
  }
  function group(x = 0, y = 0, r = 0, s = 1, z = s) {
    c.save();
    c.translate(x, y);
    if (r) c.rotate(r);
    c.scale(s, z);
  }
  const end = () => c.restore();
  function paint(fill, edge, w = 1) {
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (edge) {
      c.lineJoin = "round";
      c.lineCap = "round";
      c.strokeStyle = edge;
      c.lineWidth = w;
      c.stroke();
    }
  }
  function oval(x, y, w, h, f, l, a) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, TAU);
    paint(f, l, a);
  }
  function dot(x, y, r, f, l, a) {
    oval(x, y, r, r, f, l, a);
  }
  function box(x, y, w, h, r, f, l, a) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    paint(f, l, a);
  }
  function path(p, f, l, a, close = true) {
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    if (close) c.closePath();
    paint(f, l, a);
  }
  const line = (p, l, a) => path(p, null, l, a, false);
  function grad(y, h, ...colors) {
    let g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function glow(x, y, r, co) {
    let g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, co);
    g.addColorStop(1, co.slice(0, 7) + "00");
    dot(x, y, r, g);
  }
  function label(str, x, y, size, fill = "#fff", font = "Studio", edge = null, align = "center") {
    c.textAlign = align;
    c.textBaseline = "middle";
    c.font = "900 " + size + "px system-ui, sans-serif";
    if (edge) {
      c.lineWidth = size * 0.23;
      c.strokeStyle = edge;
      c.lineJoin = "round";
      c.strokeText(str, x, y);
    }
    c.fillStyle = fill;
    c.fillText(str, x, y);
  }
  function star(x, y, r, co = "#ffe14f", edge = "#fff7cc") {
    group(x, y);
    path(
      [
        0,
        -r * 1.25,
        r * 0.35,
        -r * 0.3,
        r,
        0,
        r * 0.3,
        r * 0.31,
        0,
        r * 1.25,
        -r * 0.32,
        r * 0.31,
        -r,
        0,
        -r * 0.33,
        -r * 0.32,
      ],
      co,
      edge,
      2,
    );
    path([0, 0, r, 0, r * 0.3, r * 0.31, 0, r * 1.25], "#fa812d");
    path([0, -r * 1.25, 0, 0, -r, 0, -r * 0.33, -r * 0.32], "#ffffffa0");
    end();
  }
  function burst(x, y, col, n = 13) {
    if (low) return;
    if (fx.length > 105) fx.splice(0, n);
    for (let i = 0; i < n; i++) {
      let a = (TAU * i) / n,
        v = 55 + Math.random() * 160;
      fx.push({ x, y, vx: cos(a) * v, vy: sin(a) * v - 50, col, age: 0 });
    }
  }
  function say(txt, x, y, color = "#fff") {
    words.push({ txt, x: clamp(x, view.x + 108, view.x + view.w - 108), y: clamp(y, view.y + 126, view.y + view.h - footer - 55), color, age: 0 });
  }
  function effects(dt) {
    for (let ring of ripples) {
      ring.age += dt;
      group(ring.x, ring.y);
      c.globalAlpha = clamp(1 - ring.age * 2, 0, 1);
      dot(0, 0, 15 + ring.age * 192, null, ring.col, 5);
      end();
    }
    ripples = ripples.filter((r) => r.age < 0.5);
    for (let f of fx) {
      f.age += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 380 * dt;
      group(f.x, f.y, f.age * 7);
      c.globalAlpha = clamp(1 - f.age * 1.8, 0, 1);
      box(-5, -2, 11, 5, 2, f.col);
      end();
    }
    for (let w of words) {
      w.age += dt;
      group(w.x, w.y - (low ? 0 : w.age * 55), -0.05, 1 + (low ? 0 : 0.17 * Math.exp(-w.age * 11)));
      c.globalAlpha = clamp((1 - w.age) * 3, 0, 1);
      label(w.txt, 0, 0, 34, w.color, "Turbo", "#11183c");
      end();
    }
    fx = fx.filter((f) => f.age < 0.57);
    words = words.filter((f) => f.age < 1);
  }
  function tip(str) {
    const y = view.y + view.h - footer - 32;
    c.font = "900 19px system-ui";
    let w = c.measureText(str).width + 44;
    const x = view.x + view.w / 2;
    box(x - w / 2, y - 21, w, 42, 19, "#091533ed", "#e6fbff80", 1.2);
    label(str, x, y, 19, "#fff");
  }

  function signal({ cue, x, y, points }) {
    const col = cue === "drop" ? "#ff9eff" : cue === "gem" || cue === "lift" ? "#76fff5" : "#ffd367";
    if (cue === "finish") {
      if (!low) for (const x of [130, 480, 830]) burst(x, 150, "#ffe064", 21);
      return;
    }
    if (["dash", "drop", "gem", "bank"].includes(cue)) {
      const q = project(lens, x, y);
      x = q.x;
      y = q.y;
    } else if (
      chase &&
      (["lift", "star", "gate-clear", "rush"].includes(cue) || (cue === "miss" && x === 265))
    ) {
      const q = flight(0, y);
      x = q.x + 48;
      y = q.y;
    }
    if (!low && cue !== "lift") ripples.push({ x, y, col, age: 0 });
    if (cue === "dash") say(he ? "זינוק!" : "Dash!", x, y - 45, "#93ffff");
    burst(x, y, col, cue === "lift" ? 5 : 15);
    if (points)
      say((cue === "rush" ? "×2  " : "") + "+" + points, x, y + (cue === "berry" ? 54 : -45), "#fff9b0");
    else if (cue === "miss") say(he ? "כמעט!" : "So close!", x, y - 50);
    else if (cue === "drop") say(he ? "צל!" : "Tagged!", x, y - 52, "#ffc1ff");
  }
  function gate(x, y, r, gold, front, drift) {
    let light = gold ? "#fff193" : "#a4ffff",
      mid = gold ? "#ffae14" : "#35eadf",
      deep = gold ? "#ae4133" : "#0a6795",
      dark = gold ? "#782941" : "#093559",
      w = r * 0.36;
    group(x, y);
    if (!front) {
      oval(0, 0, w, r, gold ? "#ffcb264a" : "#7ffff928", dark, 12);
      oval(0, 0, w, r, null, mid, 7);
      oval(0, 0, w - 2, r - 2, null, "#fffada", 2);
      glow(0, 0, 42, "#ffef7488");
      star(0, 0, 19 + 1.6 * sin(clock * 4));
      if (gold) label("250", 3, -r - 29, 23, "#fff593", "Turbo", dark);
      if (drift) {
        for (let k of [-1, 1]) line([w + 12, k * 14, w + 20, k * 24, w + 28, k * 14], dark, 4);
      }
    } else {
      for (let k of [-1, 1]) {
        group(0, 0, 0, 1, k);
        path(
          [-w - 12, r - 34, -w + 4, r - 40, -6, r - 12, w, r - 19, w + 9, r - 6, 7, r + 15, -w, r + 5],
          dark,
          "#f8ffed",
          2,
        );
        path([-w - 10, r - 31, -w + 3, r - 38, -5, r - 11, w, r - 17, w + 7, r - 6, -6, r + 4], mid);
        line([-w - 4, r - 30, -6, r - 5, w, r - 12], light, 4);
        line([-w + 7, r + 4, -13, r + 8], deep, 5);
        end();
      }
    }
    end();
  }

  function portal(projected, r, gold, near, drift) {
    const { x, y, k } = projected;
    const radius = r * k,
      thick = clamp(16 * k, 6, 36);
    const mid = gold ? "#ffb120" : "#20eadf",
      shadow = gold ? "#742238" : "#063076";
    group(x, y);
    // Metal rim with a deeper outer barrel, luminous inset and traveling lamps.
    dot(0, -3 * k, radius + thick * 0.3, null, shadow, thick * 1.35);
    dot(
      0,
      0,
      radius,
      near ? (gold ? "#ffa60028" : "#30ffec22") : null,
      grad(-radius, radius * 2, "#fffde0", mid, shadow, mid, "#fffeef"),
      thick,
    );
    dot(0, 0, Math.max(1, radius - thick * 0.28), null, "#f7ffff", 2.4 * k);
    for (let i = 0; i < 12; i++) {
      group(0, 0, (i * TAU) / 12);
      if (i % 3 === 0) {
        box(
          -thick * 0.94,
          -radius - thick * 0.99,
          1.88 * thick,
          thick * 1.36,
          thick * 0.26,
          shadow,
          "#eaffff",
          1.3,
        );
        box(-thick * 0.57, -radius - thick * 0.67, 1.14 * thick, thick * 0.45, thick * 0.18, mid);
      } else dot(0, -radius, Math.max(1, thick * 0.17), "#fffdeb");
      end();
    }
    if (near) {
      for (let i = 0; i < 3; i++) {
        group(0, 0, clock * 1.5 + (TAU * i) / 3);
        glow(0, -radius, 24 * k, "#ffffe0cf");
        end();
      }
      glow(0, 0, 48 * k, "#ffdd4988");
      star(0, 0, (24 + 2 * sin(clock * 4)) * k);
      if (gold) label("250", 0, -radius - thick - 22, 27, "#fff599", "", shadow);
      if (drift)
        for (let d of [-1, 1]) line([radius + 15, 0, radius + 26, d * 10, radius + 37, 0], shadow, 4);
    }
    end();
  }

  // Keep weather behind the gates. Two ridgelines move at different depths,
  // with a low tree line on blue and sunlit snow caps on the high route.
  function skyline(g, progress) {
    const x0 = view.x, w = view.w, y0 = view.y, h = view.h;
    const travel = low ? 0 : g.run;
    const night = clamp((progress - 0.64) * 8, 0, 1);
    const rain = clamp(1 - abs(progress - 0.47) * 7, 0, 1);
    group();
    c.globalAlpha = 0.75;
    const sunX = x0 + w * 0.8, sunY = y0 + h * 0.25;
    glow(sunX, sunY, 114, night > 0.5 ? "#a5cbff" : "#fff1a8da");
    dot(sunX, sunY, 31, "#fffde0");
    for (let layer = 0; layer < 2; layer++) {
      const size = layer ? 125 : 214;
      const scroll = travel * (layer ? 0.12 : 0.04);
      const bottom = y0 + h;
      const offset = Math.floor(scroll / size);
      for (let i = -1; i <= Math.ceil(w / size); i++) {
        const x = x0 + i * size - scroll % size;
        const high = g.route === "gulls" && !layer ? 0.08 : 0;
        const peak = bottom - h * ((layer ? 0.11 : 0.19) + 0.08 * sin((i + offset) * 2.7) + high);
        c.globalAlpha = layer ? 0.78 : 0.48;
        path([x - size, bottom, x, peak, x + size, bottom], layer ? "#14345a" : "#313977");
        if (!layer) {
          const a = size * 0.23, b = (bottom - peak) * 0.23;
          path([x - a, peak + b, x, peak, x + a, peak + b, x + a * 0.3, peak + b * 0.72,
            x - a * 0.25, peak + b * 1.15], "#eaffff");
        } else if (g.route === "valley") {
          for (let m = -1; m <= 1; m++) {
            const tx = x + 19 * m, ty = peak + (m ? 14 : 0);
            path([tx - 15, ty + 8, tx, ty - 43, tx + 15, ty + 8], "#093559");
            path([tx - 8, ty - 12, tx, ty - 43, tx, ty - 15], "#14d2cc");
          }
        }
      }
    }
    if (rain && !low) {
      c.globalAlpha = rain * 0.46;
      for (let i = 0; i < 34; i++) {
        const x = x0 + ((i * 151 + 97 * sin(i * 47) + 5000 - travel * 0.48) % w);
        const y = y0 + ((i * 83 + 61 * cos(i * 21) + travel * 0.78) % h);
        line([x, y, x - 6, y + 11], "#eaffff", 2);
      }
    }
    if (night) {
      c.globalAlpha = night * 0.28;
      for (let j = 0; j < 3; j++) {
        const ribbon = [];
        for (let i = 0; i <= 36; i++) {
          const x = i / 36;
          ribbon.push(x0 + x * w, y0 + h * (0.21 + sin(x * 8 + clock * 0.45 + j * 0.28) * 0.068 + j * 0.03));
        }
        line(ribbon, j ? "#4fffee" : "#bba2ff", 12 - j * 3);
      }
    }
    end();
  }

  function pilotFriends(g, x, y) {
    // A single flock travelling behind the pilot, one bird per gold route.
    for (let i = 0; i < g.gold; i++) {
      const birdY = clamp(y - 64 + (i % 2) * 30 + sin(clock * 3 + i) * 4, 45, 491);
      group(x - 55 - i * 24, birdY, 0, 1 - i * 0.08);
      const flap = 9 * sin(8 * clock + i);
      path([-16, flap - 2, -10, -4, -2, 0, 7, -5, 14, flap - 4, 6, 3, -4, 6], "#fffcec", "#14345a", 2);
      dot(6, 0, 5, "#fffcec", "#14345a", 1.5);
      dot(7, -1, 1.5, "#14345a");
      path([10, 0, 16, 2, 10, 3], "#ffae14");
      end();
    }
  }

  function guideMark(guide, x, y) {
    group(x, y);
    const tint = guide.gold ? "#ffe167" : "#a4ffff";
    dot(0, 0, 17, "#14345a", tint, 2);
    const sign = guide.direction;
    if (sign) line([-8, -4 * sign, 0, 5 * sign, 8, -4 * sign], tint, 5);
    else dot(0, 0, 5, tint);
    end();
  }

  function chaseArt(g) {
    const powered = g.rush > 0;
    flight = flightLens(g.run, g.y);
    // Pairs of racing beacons recede towards the vanishing point. Hold
    // the camera clear of the pilot and favour the next actionable ring.
    for (const side of [-1, 1]) {
      const rail = [];
      for (let z = 1770; z >= -160; z -= 26) {
        const f = flight(z, 538, side * 251);
        rail.push(f.x, f.y);
      }
      line(rail, "#071f4b77", 7);
      line(rail, side < 0 ? "#ffae79" : "#5bf2fc", 4);
      line(rail, "#fffff2", 1.3);
    }
    for (let i = 12; i >= 0; i--) {
      const z = 150 * i - ((g.run + 30) % 150);
      for (let side of [-1, 1]) {
        const p = flight(z, 496, side * 251);
        if (p.x < view.x - 50 || p.x > view.x + view.w + 50) continue;
        group(p.x, p.y, 0, p.k);
        box(-4, -21, 8, 64, 4, "#264476");
        oval(0, 42, 19, 7, "#275baa", "#98faff", 2);
        glow(0, 46, 22, "#4ffffdab");
        oval(0, 48, 10, 3, "#fbfffa");
        box(-9, -25, 18, 28, 6, "#ff7335", "#fffbd2", 2);
        dot(0, -20, 4, "#fff9cf");
        path(
          [0, -14, side * (39 + sin(clock * 6 + i) * 5), -5 + sin(clock * 7 + i) * 4, 0, 4],
          side < 0 ? "#f66047" : "#14d2cc",
          "#fff",
          1.5,
        );
        end();
      }
    }
    for (let i = Math.min(g.passed + 3, g.gates.length - 1); i >= Math.max(0, g.passed - 1); i--) {
      const a = g.gates[i],
        z = a.x - g.run - 210;
      if (z < -204) continue;
      group();
      c.globalAlpha = i < g.passed ? 0.48 * clamp(1 + z / 204, 0, 1) : 1 / (1 + (i - g.passed) * 1.6);
      for (let [y, r, b] of doors(a, t, g.pace)) portal(flight(z, y), r, b, i === g.passed, a.drift);
      end();
    }
    const pilot = flight(0, g.y),
      x = pilot.x,
      y = pilot.y;
    const bank = low ? 0 : sin(g.run / 165) * 0.16 + g.vy * 0.00044;
    for (const side of [-1, 1]) {
      const jet = [];
      for (let i = g.tail.length - 1; i >= 0; i -= 2) {
        const p = g.tail[i],
          z = (p.x - g.run) * 2.1;
        const f = flight(z, p.y + 37, side * 30);
        jet.push(f.x, f.y + side * bank * 32);
      }
      if (jet.length >= 4) {
        line(jet, powered ? "#ff900680" : "#2472dc85", powered ? 28 : 17);
        line(jet, powered ? "#ffd928" : "#55fffb", 10);
        line(jet, "#ffffea", 4);
      }
    }
    if (!low)
      for (let i = 0; i < (powered ? 64 : 24); i++) {
        const a = i * 13.8,
          p = ((i * 29 + g.run * (powered ? 1.8 : 1)) % 720) / 720;
        const r = 130 + p * p * 530,
          b = powered ? 1.22 : 1.07;
        line(
          [480 + r * cos(a), 235 + r * sin(a), 480 + r * b * cos(a), 235 + r * b * sin(a)],
          powered ? "#fff1a8da" : "#ffffff82",
          1 + p * 2,
        );
      }
    glow(x, y + 47, 78, powered ? "#ffdd74ce" : "#73fffa96");
    glider3D(c, x, y + 55, 1.32, bank, 0.21 + 0.16 * sin(g.run / 300), powered);
    for (const side of [-1, 1]) {
      const ax = x + side * 35,
        ay = y + 63 + side * bank * 32;
      glow(ax, ay, powered ? 42 : 25, powered ? "#ffaf1ad9" : "#4ffffdce");
      oval(ax, ay, 10, 4, powered ? "#fff1a7" : "#cfffff");
    }
    move(0, x, y - 4, 1.59, 1, bank * 0.65, g.hurt > 0 ? 0.64 : 1);
    pilotFriends(g, x + 142 + 24 * g.gold, y);
    const next = g.gates[g.passed];
    const guide = g.flightGuide();
    if (guide) guideMark(guide, x - 103, y);
    else if (next) {
      const holes = doors(next, t, g.pace);
      const [gy, rad] = holes.reduce((best, p) => (abs(p[0] - g.y) < abs(best[0] - g.y) ? p : best));
      const dir = abs(gy - g.y) > rad * 0.52 ? Math.sign(gy - g.y) : 0;
      // The altitude cue remains visible when the pilot fills the ring.
      group(x - 103, y);
      box(-15, -53, 30, 106, 14, "#0b214cb8", "#daffffbf", 2);
      const q = clamp((gy - g.y) * 0.29, -37, 37);
      box(-9, q - 9, 18, 18, 6, "#ffe167");
      line([-15, 0, 15, 0], "#fff", 5);
      if (dir) line([-9, dir * 62, 0, dir * 71, 9, dir * 62], "#fffef1", 6);
      end();
    }
    if (next?.fork) tip(he ? "זהב 250     •     כחול 100" : "Gold 250     •     Blue 100");
  }
  function skyArt(g) {
    const d = g.run,
      progress = g.run / (g.gates.at(-1).x - 210),
      biome = progress < 0.31 ? 0 : progress < 0.67 ? 1 : 2;
    if (!scene(-28 * sin(d / 630), clamp((270 - g.y) * 0.069, -16, 16)))
      wash("#0879b8", "#56cfff", "#ffe7bc");
    if (biome) {
      group();
      c.globalAlpha = clamp((progress - 0.31) * 4, 0, 1);
      wash("#8729a273", "#ff83297b", "#f78d4280");
      end();
      if (biome === 2) {
        group();
        c.globalAlpha = clamp((progress - 0.67) * 6, 0, 1);
        wash("#051139f5", "#19165acc", "#2346938c");
        end();
      }
    }
    skyline(g, progress);
    if (biome === 2)
      for (let i = 0; i < 75; i++)
        dot(
          view.x + ((61 * i + 987 - d * 0.014) % view.w),
          view.y + view.h * (0.06 + 0.42 * (0.5 + 0.49 * sin(i * 44))),
          (i % 4) * 0.36,
          "#fffae8",
        );
    // Distant gulls flap independently from the flight and camera.
    for (let i = 0; i < 5; i++) {
      const x = 893 - i * 39 - ((clock * 32) % 1140),
        y = 91 + 18 * sin(i + clock * 0.5),
        flap = sin(clock * 5 + i) * 6;
      line([x - 13, y + flap, x - 6, y - 2, x, y + 3, x + 6, y - 2, x + 14, y + flap], "#2240678a", 2);
    }
    if (chase) return chaseArt(g);
    if (!low)
      for (let i = 0; i < 12; i++) {
        let x = ((155 * i + 11100 - d * 1.24) % 1200) - 110;
        line([x, i * 37 + 72, x + 25 + i * 6, i * 37 + 72], "#fff9da99", 1 + (i % 3));
      }
    let visible = g.gates.filter((a) => a.x - d > -68 && a.x - d < view.x + view.w + 80);
    for (let a of visible) {
      group();
      if (a.i < g.passed) c.globalAlpha = 0.35;
      for (let [y, r, b] of doors(a, t, g.pace)) {
        gate(a.x - d, y, r, b, 0, a.drift);
        gate(a.x - d, y, r, b, 1, a.drift);
      }
      end();
    }
    let power = g.rush > 0;
    if (power && !low)
      for (let i = 0; i < 25; i++) {
        let x = (((i + 1) * 357 + 26032 - d * 2.7) % 1140) - 140;
        line([x, i * 20 + 52, x + 108, i * 20 + 52], "#fffa8a99", 1 + (i % 3));
      }
    if (g.tail.length > 2) {
      let p = g.tail.flatMap((v) => [182 + v.x - d, v.y + 19]);
      line(p, power ? "#ffb21f98" : "#5af9ff8c", power ? 20 : 11);
      line(p, power ? "#fff780" : "#fffced", 4);
    }
    group();
    if (g.hurt > 0) c.globalAlpha = 0.52;
    if (power) glow(202, g.y, 83, "#ffea6bb5");

    end();
    const tilt = low ? 0 : g.vy * 0.00094;
    deck(210, g.y + 38, tilt, power);
    move(0, 210, g.y - 5, 1.08, 1, tilt, g.hurt > 0 ? 0.6 : 1);
    pilotFriends(g, 210, g.y);
    const next = g.gates[g.passed];
    const guide = g.flightGuide();
    if (guide) guideMark(guide, 282, g.y);
    if (next && next.fork && next.x - d < 860)
      tip(he ? "זהב 250     •     כחול 100" : "Gold 250     •     Blue 100");
  }
  function cake(x, y, r = 0, s = 1, syrup = false) {
    group(x, y, r, s);
    box(-37, -6, 74, 15, 7, grad(-6, 15, "#fff69c", "#ffbe3d", "#cb591b"), "#8f3317", 2);
    oval(0, -4, 36, 9.5, "#ffdc62", "#fff2bc", 2);
    oval(-1, -5, 31, 7.3, "#ec8420");
    oval(-3, -6, 25, 5.5, "#ffa933");
    if (syrup) {
      oval(0, -5, 21, 5, "#b9420d");
      box(12, -5, 6, 14, 3, "#c44910");
      path([-9, -7, -2, -12, 12, -10, 5, -4], "#fff4a8", "#ffe955", 2);
    }
    end();
  }
  function berry(x, y, s) {
    group(x, y, 0, s);
    glow(0, 0, 29, "#fff99cb0");
    dot(0, 0, 13, "#343875", "#fffbea", 2.2);
    dot(1, -2, 10, "#575bb1");
    dot(-3, -5, 4, "#a5cbff");
    path([2, 1, 9, -3, 6, 3, 9, 6, 2, 5, -1, 7], "#252057");
    end();
  }

  function topping(kind, x, y, size, turn = 0) {
    if (kind === "blueberry") return berry(x, y, size);
    group(x, y, turn, size);
    glow(0, 0, 28, "#fff99cb0");
    if (kind === "lemon") {
      dot(0, 0, 14, "#fff98b", "#692e21", 1.6);
      dot(0, 0, 11, "#ffbe3d", "#fffbea", 2);
      for (let i = 0; i < 6; i++) {
        c.rotate(TAU / 6);
        line([0, 0, 0, 10], "#fffbea", 1.7);
      }
    } else {
      path([-13,-6,-8,-11,8,-11,13,-6,10,5,0,16,-10,5], "#ff446b", "#fffbea", 2);
      path([-10,-14,0,-11,10,-14,5,-8,0,-5,-6,-8], "#32ffbd", "#14345a", 1.2);
      for (const [a, b] of [[-6,-3],[5,-3],[0,2],[0,8]]) oval(a, b, 1.4, 2.2, "#fff98b");
    }
    end();
  }

  function flipArt(g) {
    let order = orders[Math.min(g.shot, g.tosses - 1)],
      px = g.plateX(),
      b = g.ball,
      land = b ? landing(b) : g.aimX();
    // The painted counter stays under the plates on any screen.
    if (!scene(0, 0, { at: 0.79, y: 462 })) wash("#fda645", "#fff1a8", "#de773a");
    oval(795, 460, 89, 13, "#96311455");
    oval(129, 457, 95, 16, "#96311455");
    const relay = g.relay && g.wait > 0;
    const age = 1.03 - g.wait;
    const catchBeat = low || !relay ? 0 : Math.max(0, 1 - abs(age - 0.62) / 0.15);
    const hat = !low && g.landed === 1 && g.splash > 0 ? sin(g.splash * 23) * g.splash : 0;
    const bounce = hat * 10;
    if (ready(art.chock)) {
      group();
      c.beginPath();
      c.rect(671, 335, 252, 131);
      c.clip();
      // Chock ducks under the hat and tips it back into balance.
      c.translate(794, 453);
      c.rotate(hat * 0.3);
      c.drawImage(art.chock, -74, -107 + bounce, 148, 292);
      end();
    } else label(he ? "כובע" : "HAT", 794, 416, 24, "#fff", "Studio", "#773322");
    box(686, 458, 218, 16, 8, "#783523");
    box(683, 455, 223, 13, 6, "#feb557");
    if (ready(art.pep)) {
      const hop = catchBeat * 24 + (low || !b ? 0 : Math.max(0, sin(b.age * 5)) * 21);
      oval(304, 457, 48, 8, "#6e321f49");
      group(303, 460 - hop, -0.24 * catchBeat);
      c.drawImage(art.pep, -47, -109, 94, 109);
      end();
    }
    move(0, 81, 369 - (b && !low ? Math.max(0, 1 - b.age * 3) * 31 : 0), 2.02, 1, b && !low ? -0.11 : 0);
    group(panX, panY + 13, b ? -0.27 * Math.max(0, 1 - b.age * 3) : 0);
    box(-110, -1, 74, 16, 6, "#30263c", "#ffeaad", 2);
    path([-67, 0, 65, 0, 50, 21, -45, 21], "#36374f", "#1f182f", 2);
    oval(0, -1, 66, 8, "#343345", "#8a8792", 3);
    line([-38, 16, 43, 16], "#757185", 3);
    end();

    oval(px, 459, 98, 11, "#97422655");
    box(px - 14, 352, 28, 102, 7, "#eee4c4", "#b8694d", 3);
    oval(px, 450, 50, 10, "#fff6d8", "#ce6749", 3);
    oval(px, 361, 85, 14, "#7bbac0", "#82432f", 3);
    oval(px, 355, 85, 12, "#fffdf3", "#6eb7c6", 3);
    for (let j = 0; j < 2; j++) {
      let x = j ? 794 : px;
      group(x, panY);
      if (!low && g.landed === j && g.splash > 0) c.rotate((0.06 * sin(26 * g.splash) * g.splash) / 0.45);
      c.translate(-x, -panY);
      for (let i = 0; i < Math.min(g.cakes[j], 5); i++)
        cake(x, panY - i * 6, 0, 1.13, i === Math.min(g.cakes[j], 5) - 1);
      end();
      let y = g.targetY(j);
      if (j === order && g.wait <= 0 && !g.done) {
        oval(x, y + 3, j ? 58 : 71, 19, null, "#472c36", 6);
        oval(x, y + 3, j ? 58 : 71, 19, null, "#fff859", 3.6);
        let top = y - 93;
        box(x - 58, top - 19, 116, 38, 15, "#192146");
        label(j ? (he ? "כובע" : "HAT") : he ? "צלחת" : "PLATE", x, top + 1, 24, "#fff98b", "Turbo");
      }
    }
    if (g.wait <= 0 && !g.done) {
      // The aiming marks and the flying arc both use the flight equations.
      const goal = order ? 794 : px;
      const lined =
        abs(land - goal) <= (order ? 53 : 64) + (g.pace === "gentle" ? 16 : g.pace === "classic" ? 8 : 0);
      if (!b) {
        for (let i = 1; i < 22; i++) {
          const f = i / 22;
          const x = panX + (land - panX) * f,
            y = panY - (gravity * T * T * f * (1 - f)) / 2;
          dot(x, y, 4.2, lined ? "#b1ffed" : "#fffcdd", "#692e21", 1.8);
        }
        if (!low)
          for (let j = 0; j < 3; j++) {
            const age = (clock * 0.85 + j * 0.3) % 1;
            group(panX - 26 + j * 23, panY - 24);
            c.globalAlpha = 1 - age;
            line([0, 0, -6, -12 - age * 10, 3, -23 - age * 20, -1, -36 - age * 32], "#fffce9ac", 4);
            end();
          }
      }
      if (land < 952) {
        const y = g.targetY(order) - 18;
        glow(land, y, 33, lined ? "#6affc9cc" : "#ff6935bb");
        path([land, y, land - 13, y - 22, land + 13, y - 22], lined ? "#32ffbd" : "#ff663e", "#571f26", 3);
      }
      for (const item of g.blue) if (!item.off) topping(g.fruit, item.x, item.y, 1.32);
    }
    if (relay) {
      // The stack launches one topping. Pep pops it back up, then balances it.
      // No timers or hitboxes here. The same still picture is used with reduced motion.
      const f = low ? 1 : clamp((age - 0.06) / 0.56, 0, 1);
      const juggle = low ? 1 : clamp((age - 0.62) / 0.37, 0, 1);
      const fromX = g.landed ? 794 : px;
      const fromY = g.targetY(g.landed) - 14;
      const x = fromX + (303 - fromX) * f;
      const y = fromY + (336 - fromY) * f - 400 * f * (1 - f) - 250 * juggle * (1 - juggle) - catchBeat * 24;
      topping(g.fruit, x, y, 1.19, TAU * (f + juggle));
      if (!low && catchBeat > 0) {
        star(266, 302, 12 * catchBeat);
        star(338, 290, 10 * catchBeat);
      }
    }
    if (b) {
      // A spinning solid casts a lengthening shadow on the counter. Only
      // the trail uses past positions; puff changes the remaining flight.
      const lift = clamp((panY - b.y) / 241, 0, 1);
      oval(b.x, 460, 43 - 18 * lift, 7 - 3 * lift, "#76321a52");
      if (!low)
        for (const [i, p] of g.trail.entries()) {
          group();
          c.globalAlpha = ((i + 1) / g.trail.length) * 0.62;
          dot(p.x, p.y, 4 + (i / g.trail.length) * 6, b.puff ? "#abfffc" : "#fff7b2", "#f4932b", 1);
          end();
        }
      flapjack3D(
        c,
        b.x,
        b.y,
        1.27 + lift * 0.36,
        low ? 0 : (b.age / T) * TAU * 1.5 + (b.puff ? (b.age - b.puffAt) * 6.7 : 0),
        low ? 0 : 0.19 * b.age,
      );
    } else if (g.wait <= 0 && !g.done) flapjack3D(c, panX, panY - 4, 1.08, 0, 0);
    if (b && g.caught) {
      // Collected fruit rides on the spinning cake until it lands.
      for (let i = 0; i < g.caught; i++) topping(g.fruit, b.x + (i - (g.caught - 1) / 2) * 22, b.y - 16, 0.82);
    }
    if (g.splash > 0 && !low) {
      const f = 1 - g.splash / 0.45;
      const x = g.landed ? 794 : px,
        y = g.targetY(g.landed);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        dot(
          x + cos(a) * (42 + f * 72),
          y - f * (1 - f) * (238 + 80 * sin(a)),
          5 * (1 - f) + 1,
          "#e97712",
          "#fff1a7",
          1,
        );
      }
    }
  }
  function echoArt(g) {
    lens = roofLens(g, low, view.upright);
    const at = (x, y, z = 0) => project(lens, x, y, z);
    if (!scene((480 - g.x) * 0.04, (270 - g.y) * 0.048))
      wash("#161652", "#6b398f", "#121638");
    const vertices = [
      [90, 54],
      [866, 54],
      [934, 122],
      [934, 425],
      [872, 491],
      [85, 491],
      [26, 425],
      [26, 120],
    ];
    const coords = (pairs, z = 0) =>
      pairs.flatMap(([x, y]) => {
        const p = at(x, y, z);
        return [p.x, p.y];
      });
    // A thick, bevelled platform above the city, with visible panel edges,
    // a traveling light rail, recessed tiles and reflected pools of light.
    path(coords(vertices, -53), "#0a0c28", "#080c20", 10);
    for (let i = 0; i < 8; i++) {
      const a = vertices[i],
        b = vertices[(i + 1) % 8];
      path([...coords([a, b]), ...coords([b, a], -53)], i % 2 ? "#23327d" : "#121853", "#221855", 3);
      line(coords([a, b], -35), "#ed6cf0", 3);
    }
    path(coords(vertices), grad(65, 400, "#313977", "#16265b", "#231c55"), "#0f1339", 18);
    group();
    c.clip();
    for (let row = 0; row < 6; row++)
      for (let col = 0; col < 10; col++) {
        const x = col * 96,
          y = 45 + row * 75;
        path(
          coords([
            [x + 2, y + 2],
            [x + 94, y + 2],
            [x + 94, y + 73],
            [x + 2, y + 73],
          ]),
          (row + col) % 2 ? "#749dd712" : "#15184844",
          "#92c5ef2d",
          1.3,
        );
      }
    glow(200, 166, 224, "#00c1ee42");
    glow(758, 377, 230, "#ad54fd46");
    for (let i = 0; i < 8; i++) {
      const p = at(100 + i * 103, 90);
      line([p.x, p.y, p.x + 15, p.y], "#e4faff82", 3);
    }
    end();
    path(coords(vertices), null, "#5abffc", 5);
    for (let i = 0; i < 8; i++) {
      const a = vertices[i],
        b = vertices[(i + 1) % 8];
      const f = low ? 0.5 : (clock * 0.38 + i / 4) % 1;
      const p = at(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
      glow(p.x, p.y, 31, "#64fffcaa");
      dot(p.x, p.y, 4, "#fff");
    }
    // Line up the tails with the very same delayed poses used by collisions.
    for (let j = 0; j <= g.copies.length; j++) {
      const h = g.history.length - j * g.echoDelay - 1,
        pts = [];
      for (let i = Math.max(0, h - 117); i <= h; i += 4) {
        const a = g.skateAt(j, i),
          p = at(a.x, a.y);
        pts.push(p.x, p.y);
      }
      if (pts.length > 3) {
        const col = j === 0 ? "#29ffe9" : g.pace === "gentle" ? "#bba2ff" : g.mirrors(j) ? "#ffb344" : "#ff56cd";
        line(pts, col + "40", j === 0 && g.dashLeft > 0 ? 36 : 14);
        line(pts, col + "ce", j === 0 && g.dashLeft > 0 ? 9 : 4);
      }
    }
    const bank = at(480, 277),
      bx = bank.x,
      by = bank.y;
    const r = (g.pace === "gentle" ? 80 : 58) * bank.k,
      lit = g.carried > 0;
    glow(bx, by, 147, g.pop > 0 ? "#fffa8aca" : lit ? "#ffcc497a" : "#ffcd3c33");
    oval(bx, by + 10, r, r * 0.79, "#612b53", "#ff943d", 3);
    oval(bx, by, r, r * 0.79, "#452849", lit ? "#fff179" : "#ffb039", 6);
    oval(bx, by, r - 10, (r - 10) * 0.79, "#613152", "#ef7841", 2);
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12 + clock * 0.45;
      dot(bx + (r + 1) * cos(a), by + (r + 1) * 0.79 * sin(a), 3.7, "#fffecc");
    }
    // Rotating iris opens on approach. Its visible radius matches the bank.
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6 + clock * 0.45;
      const radius = r * (lit ? 0.71 : 0.59);
      const blade = (angle, scale) => [
        bx + cos(angle) * radius * scale,
        by + sin(angle) * radius * scale * 0.79,
      ];
      path(
        [
          ...blade(a, 1),
          ...blade(a + 0.94, 1),
          ...blade(a + 1.6, lit ? 0.72 : 0.16),
          ...blade(a + 0.62, lit ? 0.72 : 0.16),
        ],
        i % 2 ? "#ffb344" : "#f58333",
        "#ffd775",
        1.5,
      );
    }
    if (lit) {
      glow(bx, by, 60, "#ffd653ab");
      star(bx, by, 17, "#fff9b3");
    }
    // A projected route to the first pickup, then back to the real bank.
    // The line of chevrons remains readable with motion and sound off.
    const goal = g.destination();
    if (lit || (!g.target && !g.direction.x && !g.direction.y)) {
      const a = at(g.x, g.y), b = at(goal.x, goal.y);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > 90) {
        const u = (b.x-a.x)/len, v = (b.y-a.y)/len;
        for (let k = 46 + (low ? 0 : clock * 43 % 32); k < len - 31; k += 32) {
          const x = a.x + k*u, y = a.y + k*v;
          const arrow = [x-u*8-v*7,y-v*8+u*7,x,y,x-u*8+v*7,y-v*8-u*7];
          line(arrow, "#101b46", 9);
          line(arrow, lit ? "#ffe287" : "#adfff6", 5);
        }
      }
    }
    label(
      lit ? "+" + value(g.carried) : he ? "כספת" : "BANK",
      bx,
      by + (r * 0.8 + 23),
      24,
      "#fff19c",
      "Turbo",
      "#121635",
    );
    for (let i = 0; i < g.diamonds.length; i++) {
      const d = g.diamonds[i];
      if (d.off) continue;
      const p = at(d.x, d.y),
        phase = clock * 2.7 + i;
      group();
      if (d.blocked) c.globalAlpha = 0.38;
      oval(p.x, p.y + 5, 29 * p.k, 11 * p.k, "#021635a0", "#2ffadacc", 2);
      glow(p.x, p.y - 17, 60, "#27ffee8a");
      crystal3D(c, p.x, p.y - 22 + (low ? 0 : 4 * sin(phase)), 1.28 * p.k, clock * 1.6 + i);
      if (!d.blocked && (g.carried || d === goal)) {
        const offset = Math.abs(d.x-480) < 90 ? 63 : 0;
        label("+" + (g.carried + 1) * 100, p.x + offset, p.y + (offset ? 16 : 36), 28, "#c3fff8", "Turbo", "#101430");
      }
      if (!low && sin(phase) > 0.64) star(p.x + 15, p.y - 38, 10 * (sin(phase) - 0.64) * 2.8, "#ffffff");
      end();
    }
    if (g.target) {
      const p = at(g.target.x, g.target.y);
      oval(p.x, p.y, 20 + 6 * sin(8 * clock), 13 + 4 * sin(8 * clock), null, "#eaffffea", 3);
      dot(p.x, p.y, 5, "#fffca4");
    }
    const h = at(g.x, g.y);
    for (let j = 1; j <= 3; j++) {
      const a = g.copies[j - 1];
      if (!a) {
        if (actors[j]) actors[j].hidden = true;
        continue;
      }
      const p = at(a.x, a.y);
      // Show the next 0.55 s of actual recorded travel. The leading
      // double ring marks the crossing before the shadow reaches it.
      if (g.pace !== "gentle") {
        let from = p;
        const head = g.history.length - j * g.echoDelay - 1;
        for (let n = 11; n <= 66; n += 11) {
          const future = g.skateAt(j, head + n);
          const to = at(future.x, future.y);
          line([from.x,from.y,(from.x+to.x)*.5,(from.y+to.y)*.5], "#ffd0f8", 4);
          from = to;
        }
        if (Math.hypot(p.x - from.x, p.y - from.y) > 32) {
          oval(from.x,from.y,17,12,null,"#ffd0f8",3);
          oval(from.x,from.y,10,7,null,"#ffd0f8",2);
        }
      }
      const near = g.carried > 0 && Math.hypot(a.x - g.x, a.y - g.y) < 108 && g.pace !== "gentle" && g.safe <= 0;
      glow(p.x, p.y - 21, 63, near ? "#ff446bbb" : "#f644ec77");
      oval(p.x, p.y, 33 * p.k, 18 * p.k, null, near ? "#ff876f" : "#e795ff", 3);
      if (g.mirrors(j)) {
        // Two facing brackets distinguish the mirrored skater without colour.
        for (const side of [-1, 1]) {
          const x = p.x + side * 44 * p.k;
          line([x + side * 8, p.y - 10, x, p.y, x + side * 8, p.y + 10], "#ffb344", 5);
        }
      }
      if (near) {
        // Static hazard marker survives reduced motion and muted audio.
        label("!", p.x + 34 * p.k, p.y - 65 * p.k, 31, "#fff9b3", "Turbo", "#121635");
      }
      move(j, p.x, p.y - 36 * p.k, 0.99 * p.k, view.upright ? 1 : a.f, 0, 0.68);
    }
    const last = g.history.at(-4);
    const lean = low || !last ? 0 : clamp((h.x - at(last.x, last.y).x) * 0.018, -0.32, 0.32);
    if (Math.abs(lean) > 0.02) facing = Math.sign(lean);
    oval(h.x, h.y, 38 * h.k, 10 * h.k, "#07102fb0", "#49fefe", 3);
    if (g.safe > 0) dot(h.x, h.y - 38 * h.k, 58 * h.k, "#9bfff825", "#85fffd", 3);
    if (g.guardLeft > 0) {
      const x = h.x, y = h.y - 38 * h.k, r = 66 * h.k;
      path([x-r,y-r*.65,x,y-r,x+r,y-r*.65,x+r*.8,y+r*.36,x,y+r,x-r*.8,y+r*.36], null, "#adfff6", 5);
    }
    move(0, h.x, h.y - 44 * h.k, 1.22 * h.k, view.upright ? facing : g.face, lean);
    for (let i = 0; i < g.carried; i++) {
      const a = clock * 2 + (i * TAU) / g.carried;
      crystal3D(c, h.x + 48 * cos(a) * h.k, h.y - 48 * h.k + 16 * sin(a) * h.k, 0.39 * h.k, clock + i);
    }
  }

  function draw(g, dt, readyPhase = false) {
    const s = view.s;
    c.setTransform(s, 0, 0, s, -s * view.x, -s * view.y);
    if (readyPhase) readyTime += dt;
    t = g.time;
    clock = low ? 0 : t + readyTime;
    c.fillStyle = "#101838";
    c.fillRect(view.x, view.y, view.w, view.h);
    if (g.id === "skyshift") skyArt(g);
    else if (g.id === "flip-fever") flipArt(g);
    else echoArt(g);
    effects(dt);
  }
  return {
    draw,
    frame,
    signal,
    pointer,
    view: (enabled) => {
      chase = enabled;
      fx = [];
      ripples = [];
      words = [];
    },
  };
}
