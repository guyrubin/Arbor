import { doors, landing, panX, panY, T, gravity, orders, value } from "./round";

/** A painter per mount. No network, canvas readback, storage, or profile images.
 * The actual StudioPlayHero stays in the DOM above the board. */
export function createPainter(c, art, actors, he, low) {
  const TAU = Math.PI * 2,
    sin = Math.sin,
    cos = Math.cos,
    abs = Math.abs,
    clamp = (n, a, b) => Math.max(a, Math.min(n, b));
  let fx = [],
    words = [],
    clock = 0,
    t = 0;
  function ready(image) {
    return image?.complete && image.naturalWidth > 0;
  }
  function scene(band) {
    if (!ready(art.atlas)) return false;
    const a = art.atlas,
      h = a.naturalHeight / 3;
    c.drawImage(a, 0, h * band + 4, a.naturalWidth, h - 8, 0, 0, 960, 540);
    return true;
  }
  function move(index, x, y, size, face = 1, angle = 0, opacity = 1) {
    const el = actors[index];
    if (!el) return;
    el.hidden = false;
    el.style.left = x / 9.6 + "%";
    el.style.top = y / 5.4 + "%";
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
    if (low) n = 3;
    for (let i = 0; i < n; i++) {
      let a = (TAU * i) / n,
        v = 55 + Math.random() * 160;
      fx.push({ x, y, vx: cos(a) * v, vy: sin(a) * v - 50, col, age: 0 });
    }
  }
  function say(txt, x, y, color = "#fff") {
    words.push({ txt, x: clamp(x, 108, 852), y: clamp(y, 126, 485), color, age: 0 });
  }
  function effects(dt) {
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
      label(w.txt, 0, 0, 27, w.color, "Turbo", "#11183c");
      end();
    }
    fx = fx.filter((f) => f.age < 0.57);
    words = words.filter((f) => f.age < 1);
  }
  function tip(str, y = 488) {
    c.font = "900 19px system-ui";
    let w = c.measureText(str).width + 44;
    box(480 - w / 2, y - 21, w, 42, 19, "#091533ed", "#e6fbff80", 1.2);
    label(str, 480, y, 19, "#fff");
  }

  function signal({ cue, x, y, points }) {
    const col = cue === "drop" ? "#ff9eff" : cue === "gem" || cue === "lift" ? "#76fff5" : "#ffd367";
    if (cue === "finish") return;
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

  function skyArt(g) {
    const d = g.run,
      biome = Math.min(2, Math.floor(g.passed / 6));
    if (!scene(0)) box(0, 0, 960, 540, 0, grad(0, 540, "#0879b8", "#56cfff", "#ffe7bc"));
    if (biome)
      box(
        0,
        0,
        960,
        540,
        0,
        biome === 1
          ? grad(0, 540, "#8729a273", "#ff83297b", "#f78d4280")
          : grad(0, 540, "#051139f5", "#19165acc", "#2346938c"),
      );
    if (biome === 2)
      for (let i = 0; i < 75; i++)
        dot(
          (61 * i + 987 - d * 0.014) % 960,
          30 + 235 * (0.5 + 0.49 * sin(i * 44)),
          (i % 4) * 0.36,
          "#fffae8",
        );
    if (!low)
      for (let i = 0; i < 12; i++) {
        let x = ((155 * i + 11100 - d * 1.24) % 1200) - 110;
        line([x, i * 37 + 72, x + 25 + i * 6, i * 37 + 72], "#fff9da99", 1 + (i % 3));
      }
    let visible = g.gates.filter((a) => a.x - d > -68 && a.x - d < 1040);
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
    let next = g.gates[g.passed];
    if (next && g.pace === "gentle") {
      const [y, radius] = doors(next, t, g.pace)[0];
      if (Math.abs(g.y - y) > radius * 0.62) {
        const sign = g.y > y ? -1 : 1;
        line([265, g.y, 279, g.y + 14 * sign, 293, g.y], "#14345a", 12);
        line([265, g.y, 279, g.y + 14 * sign, 293, g.y], "#fffbb4", 6);
      }
    }
    if (next && next.fork && next.x - d < 860)
      tip(he ? "זהב 250     •     כחול 100" : "Gold 250     •     Blue 100", 502);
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

  function flipArt(g) {
    let order = orders[Math.min(g.shot, 7)],
      px = g.plateX(),
      b = g.ball,
      land = b ? landing(b) : g.aimX();
    if (!scene(1)) box(0, 0, 960, 540, 0, grad(0, 540, "#fda645", "#fff1a8", "#de773a"));
    oval(795, 460, 89, 13, "#96311455");
    oval(129, 457, 95, 16, "#96311455");
    const bounce = low ? 0 : g.splash > 0 && g.landed === 1 ? sin(g.splash * 23) * 4 : 0;
    if (ready(art.chock)) {
      group();
      c.beginPath();
      c.rect(671, 335, 252, 131);
      c.clip();
      c.drawImage(art.chock, 720, 346 + bounce, 148, 292);
      end();
    } else label(he ? "כובע" : "HAT", 794, 416, 24, "#fff", "Studio", "#773322");
    box(686, 458, 218, 16, 8, "#783523");
    box(683, 455, 223, 13, 6, "#feb557");
    if (ready(art.pep)) c.drawImage(art.pep, 265, 356, 90, 104);
    move(0, 81, 369 - (b && !low ? Math.max(0, 1 - b.age * 3) * 31 : 0), 2.02, 1, b && !low ? -0.11 : 0);
    group(panX, panY + 13, b ? -0.27 * Math.max(0, 1 - b.age * 3) : 0);
    box(-110, -1, 74, 16, 6, "#30263c", "#ffeaad", 2);
    path([-67, 0, 65, 0, 50, 21, -45, 21], "#36374f", "#1f182f", 2);
    oval(0, -1, 66, 8, "#343345", "#8a8792", 3);
    line([-38, 16, 43, 16], "#757185", 3);
    end();
    if (!b && g.wait <= 0) cake(panX, panY, 0, 1.13, true);
    oval(px, 459, 98, 11, "#97422655");
    box(px - 14, 352, 28, 102, 7, "#eee4c4", "#b8694d", 3);
    oval(px, 450, 50, 10, "#fff6d8", "#ce6749", 3);
    oval(px, 361, 85, 14, "#7bbac0", "#82432f", 3);
    oval(px, 355, 85, 12, "#fffdf3", "#6eb7c6", 3);
    for (let j = 0; j < 2; j++) {
      let x = j ? 794 : px;
      for (let i = 0; i < Math.min(g.cakes[j], 5); i++)
        cake(x, panY - i * 6, 0, 1.13, i === Math.min(g.cakes[j], 5) - 1);
      let y = g.targetY(j);
      if (j === order) {
        oval(x, y + 3, j ? 58 : 71, 19, null, "#472c36", 6);
        oval(x, y + 3, j ? 58 : 71, 19, null, "#fff859", 3.6);
        let top = y - 65;
        box(x - 53, top - 16, 106, 32, 12, "#192146");
        label(j ? (he ? "כובע" : "HAT") : he ? "צלחת" : "PLATE", x, top + 1, 20, "#fff98b", "Turbo");
      }
    }
    if (g.wait <= 0) {
      if (!b) {
        for (let i = 1; i < 22; i++) {
          let f = i / 22;
          if (f > 0.87) continue;
          dot(
            panX + (land - panX) * f,
            panY - (gravity * T * T * f * (1 - f)) / 2,
            3.8,
            "#fffbe6",
            "#974027",
            1.5,
          );
        }
      }
      if (land < 952) {
        path([land, 319, land - 11, 297, land + 11, 297], "#ff5355", "#451729", 2.7);
      }
      for (let item of g.blue) if (!item.off) berry(item.x, item.y, 1);
    }
    if (b) cake(b.x, b.y, (b.age / T) * TAU * 2 + (b.puff ? (b.age - b.puffAt) * 6.7 : 0), 1.08, true);
  }
  function gem(x, y, s) {
    group(x, y, 0, s);
    glow(0, 0, 45, "#2bfdf176");
    path([-21, -6, -10, -17, 10, -17, 21, -6, 0, 18], "#3affe2", "#e1ffed", 2.4);
    path([-19, -5, -9, -5, 0, 15], "#158ab5");
    path([19, -5, 9, -5, 0, 15], "#158aba");
    path([-9, -5, 9, -5, 0, 15], "#17d4b8");
    path([-7, -6, 0, -15, 8, -6], "#f4fffc");
    line([-17, -6, 17, -6], "#ffffff", 1.8);
    line([-10, -15, -15, -9], "#fff", 3);
    end();
  }

  function roof() {
    if (!scene(2)) box(0, 0, 960, 540, 0, grad(0, 540, "#161652", "#6b398f", "#121638"));
    let p = [79, 72, 881, 72, 927, 119, 927, 437, 876, 490, 84, 490, 32, 437, 32, 121];
    group(0, 18);
    path(p, "#1a123e55", "#ae61ce", 3);
    end();
    path(p, null, "#09133b", 15);
    path(p, grad(72, 422, "#1d224dc4", "#3c347cbf", "#171442df"), "#9978ff", 3);
    group();
    c.clip();
    for (let i = 0; i < 16; i++) line([i * 65, 74, i * 65, 490], "#7e90e228", 2);
    for (let i = 0; i < 8; i++) line([29, 92 + i * 62, 934, 92 + i * 62], "#8683dc28", 2);
    for (let i = 0; i < 82; i++) {
      let x = (i * 349) % 940,
        y = 43 + ((i * 97) % 431);
      box(x, y, 38, 4, 0, "#a098e00e");
    }
    glow(480, 277, 324, "#2cacf22b");
    end();
    for (let side of [-1, 1]) {
      group(480, 282, 0, side, 1);
      line([417, -139, 417, 138], "#a244db", 8);
      line([417, -139, 417, 138], "#ffb6ff", 3);
      for (let y of [-187, 185]) {
        line([364, y, 287, y], "#5cdcff", 5);
        line([78, y, 259, y], "#ada6ff", 2);
      }
      end();
    }
  }

  function echoArt(g) {
    roof();
    let n = g.history.length;
    for (let j = 0; j < g.copies.length + 1; j++) {
      let h = n - j * g.echoDelay - 1,
        pts = [];
      for (let i = Math.max(0, h - 100); i <= h; i += 3) pts.push(g.history[i].x, g.history[i].y + 10);
      if (pts.length > 3) {
        let col = j === 0 ? "#29ffe9" : "#ff56cd";
        line(pts, col + "33", 14);
        line(pts, col + "bd", 3);
      }
    }
    let pulse = low ? 0 : 3 * sin(6 * t);
    if (g.carried && g.pace === "gentle") {
      const dx = 480 - g.x, dy = 277 - g.y;
      for (let k = 1; k < 8; k++) dot(g.x + dx * k / 8, g.y + dy * k / 8, 5, "#ffec80");
    }
    glow(480, 277, 108, g.pop > 0 ? "#effa4fbe" : "#ffcd3c35");
    dot(480, 277, 59 + pulse, "#17254e", "#fecc49", 5);
    dot(480, 277, 49, null, "#ef7841", 2);
    for (let i = 0; i < 8; i++) {
      group(480, 277, (i * TAU) / 8 + (low ? 0 : t * 0.42));
      box(-3, -65, 6, 10, 2, "#fff297");
      end();
    }
    for (let d of g.diamonds)
      if (!d.off) {
        group();
        if (d.blocked) c.globalAlpha = 0.35;
        gem(d.x, d.y + pulse, 1.08);
        end();
      }
    if (g.target) {
      dot(g.target.x, g.target.y, 16, null, "#d7f4ff90", 2);
      dot(g.target.x, g.target.y, 5, "#fffec7");
    }

    for (let j = 1; j <= 3; j++) {
      const a = g.copies[j - 1];
      if (a) {
        glow(a.x, a.y, 55, "#fe36be99");
        move(j, a.x, a.y, 0.83, a.f, 0, 0.7);
      } else if (actors[j]) actors[j].hidden = true;
    }
    oval(g.x, g.y + 28, 32, 8, "#080e3399");
    if (g.safe > 0) dot(g.x, g.y, 41, "#9bfff825", "#85fffd", 3);
    move(0, g.x, g.y, 0.94, g.face);
    label(he ? "כספת" : "BANK", 480, 362, 20, "#fff19c", "Turbo", "#121635");
    if (g.carried) label(value(g.carried), g.x, Math.min(479, g.y + 47), 22, "#b1fff2", "Studio", "#101431");
  }
  function draw(g, dt) {
    c.setTransform(c.canvas.width / 960, 0, 0, c.canvas.height / 540, 0, 0);
    t = g.time;
    clock = low ? 0 : t;
    if (g.id === "skyshift") skyArt(g);
    else if (g.id === "flip-fever") flipArt(g);
    else echoArt(g);
    effects(dt);
  }
  return { draw, signal };
}
