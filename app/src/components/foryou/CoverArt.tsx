import React from "react";
import type { ParentArt } from "../../lib/parentArt";

/**
 * A painting that fills its frame edge to edge. The caller's frame owns the shape (size, radius);
 * the picture is decoration, so it says nothing to a screen reader.
 */
export function CoverArt({ art, className = "", sizes, eager }: { art: Pick<ParentArt, "src" | "srcSet">; className?: string; sizes?: string; eager?: boolean }) {
  return (
    <span className={`cover-art ${className}`.trim()} data-art aria-hidden="true">
      <img src={art.src} srcSet={art.srcSet} sizes={sizes} alt="" decoding="async" loading={eager ? undefined : "lazy"} draggable={false} />
    </span>
  );
}
