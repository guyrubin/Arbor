/** Small procedural solids. Vertices are rotated in object space and lit by a
 * camera-left key. Draw far faces before near faces. No texture reads, WebGL,
 * external models, or frame-sized render targets required on older phones. */
const tau = Math.PI * 2;
const ring = (count, radius, y, angle = 0, depth = radius) =>
  Array.from({ length: count }, (_, i) => {
    const a = (i * tau) / count + angle;
    return [radius * Math.cos(a), y, depth * Math.sin(a)];
  });
function strip(a, b, color) {
  return a.map((v, i) => {
    const j = (i + 1) % a.length;
    return [[v, a[j], b[j], b[i]], typeof color === "function" ? color(i) : color];
  });
}
function solid(c, mesh, x, y, size, rx, ry, rz = 0) {
  const ca = Math.cos(rx),
    sa = Math.sin(rx),
    cb = Math.cos(ry),
    sb = Math.sin(ry),
    cc = Math.cos(rz),
    sc = Math.sin(rz);
  const pts = new Map();
  function rotate(v) {
    if (pts.has(v)) return pts.get(v);
    const u = v[0] * cb - v[2] * sb,
      z0 = v[0] * sb + v[2] * cb;
    const w = v[1] * ca - z0 * sa,
      z = v[1] * sa + z0 * ca;
    const k = (size * 430) / (430 - z);
    const point = [(u * cc - w * sc) * k, (u * sc + w * cc) * k, z];
    pts.set(v, point);
    return point;
  }
  const faces = mesh
    .map(([vertices, color]) => {
      const points = vertices.map(rotate);
      const [a, b, d] = points;
      const ux = b[0] - a[0],
        uy = b[1] - a[1],
        uz = (b[2] - a[2]) * size;
      const vx = d[0] - a[0],
        vy = d[1] - a[1],
        vz = (d[2] - a[2]) * size;
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const n = Math.hypot(nx, ny, nz) || 1;
      const light = Math.max(0, (Math.sign(nz) * (-0.41 * nx - 0.74 * ny + 0.53 * nz)) / n);
      const spec = Math.pow(light, 9) * 112;
      const rgb = color.map((v) => Math.min(255, Math.round(v * (0.68 + 0.46 * light) + spec)));
      return {
        points,
        color: "rgb(" + rgb.join(",") + ")",
        depth: points.reduce((s, p) => s + p[2], 0) / points.length,
      };
    })
    .sort((a, b) => a.depth - b.depth);
  c.save();
  c.translate(x, y);
  c.lineJoin = "round";
  c.lineWidth = 0.85;
  for (const { points, color } of faces) {
    c.beginPath();
    for (const p of points) c.lineTo(p[0], p[1]);
    c.closePath();
    c.fillStyle = c.strokeStyle = color;
    c.fill();
    c.stroke();
  }
  c.restore();
}

const table = ring(8, 12, -16, Math.PI / 8),
  girdle = ring(8, 25, -5),
  tip = [0, 24, 0];
const crystal = [[table, [191, 255, 255]]];
for (let i = 0; i < 8; i++) {
  const j = (i + 1) % 8;
  crystal.push(
    [[girdle[i], girdle[j], tip], i % 2 ? [20, 211, 242] : [42, 156, 246]],
    [
      [girdle[i], table[i], girdle[j]],
      [75, 251, 238],
    ],
    [[table[i], table[j], girdle[j]], i % 2 ? [146, 255, 255] : [61, 219, 248]],
  );
}
export function crystal3D(c, x, y, scale, clock) {
  solid(c, crystal, x, y, scale, 0.17, clock, 0.09 * Math.sin(clock));
}

// Rounded golden rim, porous crumb, browned top and bottom, maple glaze
// and one bevelled pat of butter. Spin about its actual lateral axis.
const bottom = ring(24, 36, 7),
  base = ring(24, 42, 4),
  rim = ring(24, 42, -3),
  top = ring(24, 36, -7);
const glaze = ring(24, 28, -7.3).map(([x, y, z], i) => [x * (1 + 0.13 * Math.cos(i * 1.5)), y, z]);
const pat = ring(4, 13, -8, 0.2, 10),
  butter = ring(4, 11, -14, 0.2, 9);
const pancake = [
  [bottom, [213, 108, 33]],
  ...strip(bottom, base, [233, 146, 50]),
  ...strip(base, rim, (i) => (i % 4 ? [255, 200, 99] : [255, 187, 86])),
  ...strip(rim, top, [255, 224, 136]),
  [top, [243, 148, 52]],
  [glaze, [189, 74, 15]],
  ...strip(pat, butter, [255, 205, 59]),
  [butter, [255, 246, 132]],
];
export function flapjack3D(c, x, y, scale, spin, roll) {
  solid(c, pancake, x, y, scale, 0.33 + spin, 0.38, roll);
}

// A foreshortened delta-wing board with raised fins, bevels and light strips.
const nose = [0, 0, -58],
  rear = [0, 2, 43],
  keel = [0, 12, 24];
function wings(power) {
  const mesh = [];
  for (const s of [-1, 1]) {
    const a = [s * 30, -3, 19],
      b = [s * 75, -7, 34],
      d = [s * 26, 6, 40],
      f = [s * 61, -30, 37];
    mesh.push(
      [
        [nose, a, b],
        [36, 139, 220],
      ],
      [
        [nose, rear, a],
        [37, 52, 111],
      ],
      [
        [a, rear, d],
        [219, 249, 255],
      ],
      [[a, d, b], power ? [255, 169, 17] : [38, 237, 251]],
      [
        [d, rear, keel],
        [19, 28, 69],
      ],
      [[a, b, f], power ? [255, 230, 92] : [101, 247, 255]],
      [
        [b, [s * 73, -2, 31], d],
        [32, 51, 122],
      ],
      [
        [nose, [s * 13, 0, 9], a],
        [235, 251, 255],
      ],
    );
  }
  return mesh;
}
const regular = wings(false),
  turbo = wings(true);
export function glider3D(c, x, y, size, bank, yaw, power) {
  solid(c, power ? turbo : regular, x, y, size, -0.32, yaw, bank);
}
