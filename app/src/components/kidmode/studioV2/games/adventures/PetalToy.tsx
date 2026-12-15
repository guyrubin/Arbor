import { useEffect, useRef } from 'react';
import { Cloud, Flower2, Heart, Leaf, Moon, Sparkle, Sun } from 'lucide-react';
import type { PetalId } from './oopsButtonRules';

// In the local space of each hinge, x follows the pin, y points away from
// the hub and z toward us. Trace the front intersection of an orthographic
// ray with a tilted ellipsoid. Only the moving petal needs a new buffer.
// No GPU context, image download or ongoing loop while the toy is still.
const ENAMEL = [[255, 160, 43], [82, 160, 242], [46, 196, 168], [255, 119, 112], [174, 137, 232]];
const EMBLEMS = [Sun, Cloud, Leaf, Heart, Moon];
const WIDTH = 80, HEIGHT = 142, HUB = 138;

function enamel(ctx: CanvasRenderingContext2D, buffer: ImageData, id: PetalId, amount: number) {
  const { width, height, data } = buffer;
  const scale = width / WIDTH;
  const tilt = (1 - amount) * .72 + .10;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const a = 29, b = 41, c = 13;
  const centre = HUB - 45 - b * cos;
  // Quadratic form of the rotated ellipsoid in (y,z).
  const yy = cos * cos / (b * b) + sin * sin / (c * c);
  const yz = sin * cos * (1 / (b * b) - 1 / (c * c));
  const zz = sin * sin / (b * b) + cos * cos / (c * c);
  const theta = id * Math.PI * 2 / 5;
  const lx = -.48 * Math.cos(theta) - .54 * Math.sin(theta);
  const ly = -.48 * Math.sin(theta) + .54 * Math.cos(theta);
  const [r, g, blue] = ENAMEL[id];
  data.fill(0);
  for (let j = 0; j < height; j++) {
    const y = centre - (j + .5) / scale;
    for (let i = 0; i < width; i++) {
      const x = (i + .5) / scale - WIDTH / 2;
      const edge = 1 - x * x / (a * a) - y * y * (yy - yz * yz / zz);
      if (edge <= 0) continue;
      const z = (Math.sqrt(zz * edge) - y * yz) / zz;
      const nx = x / (a * a), ny = yy * y + yz * z, nz = yz * y + zz * z;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const key = (lx * nx + ly * ny + .69 * nz) * inv;
      const half = ((lx * nx + ly * ny + 1.69 * nz) * inv) / 1.84;
      const brass = edge < .125 || (edge > .195 && edge < .225);
      const rim = (1 - nz * inv) ** 2;
      const light = .64 + .44 * Math.max(0, key) + .17 * amount;
      // The same exponent of 32 by squaring. Avoid a general power per lit pixel.
      const h = Math.max(0, half), h2 = h * h, h4 = h2 * h2, h8 = h4 * h4, h16 = h8 * h8;
      const shine = 152 * (h16 * h16) + 60 * rim + (brass ? 40 : 0);
      const k = (j * width + i) * 4;
      data[k] = (brass ? 242 : r) * light + shine;
      data[k + 1] = (brass ? 177 : g) * light + shine;
      data[k + 2] = (brass ? 80 : blue) * light + shine;
      data[k + 3] = Math.min(1, edge * 25 * scale) * 255;
    }
  }
  ctx.putImageData(buffer, 0, 0);
}

/** The underlying Studio illustration remains in place until first paint.
 * One button still owns input, focus, order marks and accessible names. */
export function Petal({ id, angle }: { id: PetalId; angle: number }) {
  const surface = useRef<HTMLCanvasElement>(null);
  const current = useRef(angle);
  const Icon = EMBLEMS[id];
  useEffect(() => {
    const canvas = surface.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, Math.ceil(window.devicePixelRatio || 1));
    if (canvas.width !== WIDTH * dpr) {
      canvas.width = WIDTH * dpr; canvas.height = HEIGHT * dpr;
    }
    const buffer = ctx.createImageData(canvas.width, canvas.height);
    const initial = current.current;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const start = performance.now();
    const render = (now: number) => {
      const t = initial === angle || media.matches ? 1 : Math.max(0, Math.min(1, (now - start) / 315));
      current.current = initial + (angle - initial) * (t * t * (3 - 2 * t));
      enamel(ctx, buffer, id, current.current);
      canvas.dataset.ready = 'true';
      if (t < 1) frame = requestAnimationFrame(render);
    };
    render(start);
    return () => cancelAnimationFrame(frame);
  }, [id, angle]);
  return <>
    <span className="oops-link" aria-hidden="true" />
    <canvas className="oops-enamel" ref={surface} aria-hidden="true" />
    <Icon aria-hidden="true" className="oops-mark" size={21} strokeWidth={2.6} />
  </>;
}

export function PetalCue({ sequence, shown, help, label }: {
  sequence: readonly PetalId[]; shown: number; help?: () => void; label: string;
}) {
  return <div className="oops-guide">
    <span className="oops-track" aria-hidden="true">
      {sequence.map((id, index) => {
        const Icon = EMBLEMS[id];
        return <i key={id} data-seen={index < shown}>{index < shown && <Icon size={18} />}</i>;
      })}
    </span>
    {help && <button type="button" className="studio-game-button-v2" data-oops-clue="" onClick={help}>
      <Sparkle size={18} aria-hidden="true" />{label}
    </button>}
    {!help && <Flower2 aria-hidden="true" size={26} />}
  </div>;
}
