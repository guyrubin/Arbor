import { useState, type CSSProperties } from "react";
import { STUDIO3_CAST, STUDIO3_FELT, STUDIO3_SPRITES, STUDIO3_VALLEY, type Studio3CastId } from "../../../../lib/studio3Art";
import { kidSay } from "../../audio/kidAudio";
import { studio3CastCopy } from "./studio3CastCopy";

/** The land itself: one plate that fills the screen, felt clouds and a butterfly passing over it.
 *  Pictures only. In Hebrew the plate turns with the houses, so each still stands on its clearing. */
export function ValleyLand({ evening }: { evening: boolean }) {
  const art = evening ? STUDIO3_VALLEY.dusk : STUDIO3_VALLEY.day;
  const wings = STUDIO3_SPRITES.butterfly;
  return <div className="s3-land" aria-hidden="true">
    <picture>
      <source media="(orientation: portrait)" srcSet={`${art.tall640} 640w, ${art.tall} 1080w`} sizes="100vw" />
      <img src={art.wide} srcSet={`${art.wide800} 800w, ${art.wide} 1920w`} sizes="max(100vw, 178vh)" alt="" draggable={false} decoding="async" fetchPriority="high" />
    </picture>
    <img className="s3-land__cloud" src={STUDIO3_FELT.cloud} alt="" draggable={false} decoding="async" />
    <img className="s3-land__cloud" src={STUDIO3_FELT.cloud} alt="" draggable={false} decoding="async" />
    <span className="s3-land__butterfly"><i className="s3-sprite" style={{ "--s3-sheet": `url("${wings.src}")`, "--s3-cell": wings.aspect } as CSSProperties} /></span>
  </div>;
}

const FRIENDS = ["chock", "aya", "pep"] as const satisfies readonly Studio3CastId[];

/** Three companions about the valley. A tap is a hello: a hop and one spoken line, no second
 *  bubble. The flowers only spin; they are decoration for a finger, not controls to tab through. */
export function ValleyFriends({ childId, lang }: { childId: string; lang: "en" | "he" }) {
  const [hello, setHello] = useState<{ who: string; n: number }>({ who: "", n: 0 });
  const cast = studio3CastCopy(lang);
  const touch = (who: string) => setHello(({ n }) => ({ who, n: n + 1 }));
  return <>
    {FRIENDS.map(who => <button key={who} type="button" className="s3-friend" data-studio3-friend={who} aria-label={cast.talkTo(cast.names[who])}
      style={{ "--ar": STUDIO3_CAST[who].aspect } as CSSProperties}
      onClick={() => { touch(who); kidSay(childId, cast.valley[who], lang); }}>
      <img key={hello.who === who ? hello.n : 0} data-hop={hello.who === who || undefined} src={STUDIO3_CAST[who].src360} alt="" draggable={false} decoding="async" />
    </button>)}
    {["one", "two"].map(id => <button key={id} type="button" className="s3-flower" data-flower={id} aria-hidden="true" tabIndex={-1} onClick={() => touch(id)}>
      <img key={hello.who === id ? hello.n : 0} data-hop={hello.who === id || undefined} src={STUDIO3_FELT.flower} alt="" draggable={false} decoding="async" />
    </button>)}
  </>;
}
