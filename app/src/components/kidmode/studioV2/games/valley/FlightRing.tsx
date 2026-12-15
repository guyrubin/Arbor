import { useEffect, useRef } from "react";

// A small orthographic torus, split at the flight plane. The ball passes
// behind the near rim and in front of the far one. Shade once when the
// pad changes, never in the animation loop. CSS is the no-canvas fallback.
function renderRim(canvas: HTMLCanvasElement, near: boolean, aligned: boolean) {
  const context = canvas.getContext("2d");
  if (!context) return false;
  const style = getComputedStyle(canvas);
  const colour = (token: string) => style.getPropertyValue("--mk-" + token).trim();
  const gold = colour("butter");
  const enamel = colour(aligned ? "teal" : "orange");
  const dim = colour("shadow");
  const light = colour("white");
  const segments = 56;
  const sides = 14;
  const yaw = .78;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const faces = [];
  const vertex = (i: number, j: number) => {
    const u = i * 2 * Math.PI / segments;
    const v = j * 2 * Math.PI / sides;
    const x = Math.cos(u), y = Math.sin(u), r = 74 + 15 * Math.cos(v);
    const a = r * x, b = 15 * Math.sin(v);
    return { x: 96 + c * a - s * b, y: 96 + r * y, z: s * a + c * b,
      nx: c * x * Math.cos(v) - s * Math.sin(v), ny: y * Math.cos(v),
      nz: s * x * Math.cos(v) + c * Math.sin(v) };
  };
  for (let i = 0; i < segments; i++) {
    if ((Math.cos((i + .5) * 2 * Math.PI / segments) > 0) !== near) continue;
    for (let j = 0; j < sides; j++) {
      const mid = vertex(i + .5, j + .5);
      if (mid.nz < -.2) continue;
      const diffuse = -.45 * mid.nx - .72 * mid.ny + .52 * mid.nz;
      const shine = Math.pow(Math.max(0, -.25 * mid.nx - .42 * mid.ny + .87 * mid.nz), 14);
      const weight = Math.min(.9, Math.max(-.48, .42 * diffuse + .64 * shine - .16));
      const base = i % 14 < 2 ? gold : enamel;
      faces.push({ z: mid.z, points: [vertex(i,j), vertex(i+1,j), vertex(i+1,j+1), vertex(i,j+1)],
        tone: "color-mix(in srgb, " + (weight < 0 ? dim : light) + " " + Math.round(100 * Math.abs(weight)) + "%, " + base + ")" });
    }
  }
  context.clearRect(0, 0, 192, 192);
  context.lineWidth = 1.2;
  context.lineJoin = "round";
  for (const {points, tone} of faces.sort((a,b) => a.z - b.z)) {
    context.fillStyle = context.strokeStyle = tone;
    context.beginPath();
    points.forEach(p => context.lineTo(p.x, p.y));
    context.closePath();
    context.fill();
    context.stroke();
  }
  return true;
}

export function FlightRing({ aligned, x, y }: { aligned: boolean; x: number; y: number }) {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!back.current || !front.current || !window.CSS?.supports("color", "color-mix(in srgb, white, black)")) return;
    const ready = renderRim(back.current, false, aligned) && renderRim(front.current, true, aligned);
    if (back.current.parentElement) back.current.parentElement.dataset.rendered = String(ready);
  }, [aligned]);
  return <div className="vg-hoop" data-aligned={aligned} aria-hidden="true" style={{ left: x + "%", top: y + "%" }}>
    <canvas width={192} height={192} ref={back} />
    <canvas width={192} height={192} ref={front} />
    {aligned && <span className="vg-aligned-mark" />}
  </div>;
}
