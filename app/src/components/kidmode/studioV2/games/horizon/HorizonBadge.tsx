import { STUDIO3_HORIZON } from "../../../../../lib/studio3Art";
import type { HorizonId } from "./catalogue";

/** Original room and shelf marks. Reuse the anchor's sizing and hit area. */
export function HorizonBadge({ id, pin }: { id: HorizonId; pin?: boolean }) {
  return (
    <img
      alt=""
      src={STUDIO3_HORIZON.badges[id]}
      draggable={false}
      data-horizon-art={id}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        objectFit: "contain",
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        filter: pin
          ? "drop-shadow(0 5px 6px color-mix(in srgb, var(--studio-graphite) 33%, transparent))"
          : undefined,
      }}
    />
  );
}
