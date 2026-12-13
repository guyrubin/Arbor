import type { HorizonId } from "./catalogue";

const artwork = {
  skyshift: new URL("./skyshift.svg", import.meta.url).href,
  "flip-fever": new URL("./flip-fever.svg", import.meta.url).href,
  "echo-heist": new URL("./echo-heist.svg", import.meta.url).href,
};

/** Original room and shelf marks. Reuse the anchor's sizing and hit area. */
export function HorizonBadge({ id, pin }: { id: HorizonId; pin?: boolean }) {
  return (
    <img
      alt=""
      src={artwork[id]}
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
        filter: pin ? "drop-shadow(0 5px 6px rgb(9 28 77 / 33%))" : undefined,
      }}
    />
  );
}
