/**
 * The painted face of each ready-made routine on the day map: a square crop on the
 * picture's own things (frame and crop measured at a 40 px face; `routineFace` scales both). Decorative identity only, never evidence.
 */
type Face = { src: string; frame: [number, number]; crop: { w: number; h: number; x: number; y: number } };

const FACES: Readonly<Record<string, Face>> = {
  morning: { src: "/visuals/guides/mornings-480.webp", frame: [40, 40], crop: { w: 78.2, h: 44, x: -36, y: -2 } },
  goodbye: { src: "/visuals/guides/drop-off-480.webp", frame: [40, 40], crop: { w: 78.2, h: 44, x: -36, y: -2 } },
  reconnect: { src: "/visuals/parent/v3/area-school-480.webp", frame: [40, 40], crop: { w: 46, h: 46, x: -3, y: -3 } },
  nap: { src: "/visuals/parent/v3/area-sleep-480.webp", frame: [40, 40], crop: { w: 46, h: 46, x: -3, y: -3 } },
  tidy: { src: "/visuals/guides/tidy-up-480.webp", frame: [40, 40], crop: { w: 78.2, h: 44, x: -36, y: -2 } },
  screens: { src: "/visuals/guides/screens-480.webp", frame: [40, 40], crop: { w: 78.2, h: 44, x: -36, y: -2 } },
  meal: { src: "/visuals/guides/meals-480.webp", frame: [40, 40], crop: { w: 78.2, h: 44, x: -36, y: -2 } },
  gratitude: { src: "/visuals/parent/v3/area-family-480.webp", frame: [40, 40], crop: { w: 46, h: 46, x: -3, y: -3 } },
  bedtime: { src: "/visuals/guides/bedtime-480.webp", frame: [40, 40], crop: { w: 78.2, h: 44, x: -36, y: -2 } },
  potty: { src: "/visuals/parent/v3/domain-body-480.webp", frame: [40, 40], crop: { w: 46, h: 46, x: -3, y: -3 } },
  checkup: { src: "/visuals/parent/v3/area-hands-480.webp", frame: [40, 40], crop: { w: 46, h: 46, x: -3, y: -3 } },
  calm: { src: "/visuals/guides/calm-corner-480.webp", frame: [40, 40], crop: { w: 78.2, h: 44, x: -36, y: -2 } },
};

const FALLBACK: Face = { src: "/visuals/parent/v3/together-480.webp", frame: [40, 40], crop: { w: 66, h: 44, x: -13, y: -2 } };

/** The routine's face at `size` px wide (the frame keeps the board's proportion). */
export function routineFace(routineId: string, size: number) {
  const face = FACES[routineId] ?? FALLBACK;
  const k = size / 40;
  const r = (n: number) => Math.round(n * k * 10) / 10;
  return {
    src: face.src,
    width: r(face.frame[0]),
    height: r(face.frame[1]),
    crop: { w: r(face.crop.w), h: r(face.crop.h), x: r(face.crop.x), y: r(face.crop.y) },
  };
}
