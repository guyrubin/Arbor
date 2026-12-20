import React, { useState } from "react";
import { kidArtSrcSet, type KidArt } from "../../lib/kidThemeManifest";
import { StoryLandscape } from "./StoryIllustration";

/** H23 · one shared backdrop for books awaiting a complete set. Keep a local,
 * motionless landscape under a slow image and on failure. The caller owns
 * the portrait, prop and words. Reviewed beat art keeps its explicit retry. */
export function StoryScene({ art, sizes, cover = false, scale = "" }: {
  art: KidArt;
  sizes: string;
  cover?: boolean;
  scale?: string;
}) {
  return <SceneImage key={art.src} art={art} sizes={sizes} cover={cover} scale={scale} />;
}

function SceneImage({ art, sizes, cover, scale }: Parameters<typeof StoryScene>[0]) {
  const [state, setState] = useState<"pending" | "ready" | "failed">("pending");
  return <>
    {state !== "ready" && <span data-scene-fallback={state} className="absolute inset-0">
      <StoryLandscape seed={art.provenanceId} className="absolute inset-0 h-full w-full" />
    </span>}
    {state !== "failed" && <img
      src={art.src480} srcSet={kidArtSrcSet(art)} sizes={sizes}
      alt="" aria-hidden="true" draggable={false} decoding="async" loading={cover ? "lazy" : "eager"}
      data-story-scene="" data-kid-book-fallback-img={cover ? "" : undefined}
      className={`absolute inset-0 h-full w-full object-cover ${scale}`}
      style={{ objectPosition: art.objectPosition, transformOrigin: art.objectPosition, opacity: state === "ready" ? 1 : 0 }}
      onLoad={() => setState("ready")} onError={() => setState("failed")}
    />}
  </>;
}
