/** Original, local assets. See scripts/sneak-courtyard.py for models and cameras.
 * The small actor set travels in the game chunk so turning, changing a pose
 * and winning a prize never wait on another request. The larger plates are
 * separate, fingerprinted resources. */
import type { SyntheticEvent } from "react";
import type { ArtSprite, SneakArt, WatcherSlot } from "./sneakArt";
import type { CoverId } from "../../game/fieldLayout";
import type { PrizeId } from "./rules";
import dayWide from "./courtyard/landscape-morning.webp";
import dayTall from "./courtyard/portrait-morning.webp";
import nightWide from "./courtyard/landscape-dusk.webp";
import nightTall from "./courtyard/portrait-dusk.webp";
import waiting from "./courtyard/waiting.webp?inline";
import counting from "./courtyard/counting.webp?inline";
import tell from "./courtyard/tell.webp?inline";
import looking from "./courtyard/looking.webp?inline";
import laughing from "./courtyard/laughing.webp?inline";
import sunglasses from "./courtyard/sunglasses.webp?inline";
import tree from "./courtyard/lemon-tree.webp?inline";
import bench from "./courtyard/bench.webp?inline";
import lantern from "./courtyard/lantern.webp?inline";
import bell from "./courtyard/bell.webp?inline";
import lemon from "./courtyard/lemon.webp?inline";
import wool from "./courtyard/wool.webp?inline";

const sprite = (url: string, w: number, h: number, y: number): ArtSprite => ({ url, w, h, anchor: { x: w / 2, y } });
const cat = (url: string) => sprite(url, 406, 480, 460);
const prize = (url: string) => sprite(url, 220, 220, 110);
const day: SneakArt = {
  source: "courtyard",
  plate: { landscape: dayWide, portrait: dayTall },
  watcher: {
    counting: cat(counting), tell: cat(tell), looking: cat(looking),
    waiting: cat(waiting), laughing: cat(laughing), sunglasses: cat(sunglasses),
  },
  covers: {
    "lemon-tree": sprite(tree, 336, 516, 500),
    bench: sprite(bench, 568, 400, 371),
    lantern: sprite(lantern, 154, 512, 495),
  },
  prizes: { lemon: prize(lemon), wool: prize(wool), bell: prize(bell) },
};
const dusk: SneakArt = { ...day, source: "lanterns", plate: { landscape: nightWide, portrait: nightTall } };

export function courtyardArt(night: boolean): SneakArt {
  return night ? dusk : day;
}

/** Preserve every supplied slot. Change only our own backdrops on replay. */
export function eveningFor(art: SneakArt): SneakArt {
  if (art === day) return dusk;
  return {
    ...art,
    plate: {
      landscape: art.plate.landscape === dayWide ? nightWide : art.plate.landscape,
      portrait: art.plate.portrait === dayTall ? nightTall : art.plate.portrait,
    },
  };
}

// Last resort for an offline orientation change. Draw a small arched gate,
// wall and tiled floor without fetching any additional resources.
const offline = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" preserveAspectRatio="none">' +
  '<path fill="bisque" d="M0 0h800v800H0z"/><path fill="darksalmon" d="M0 0h800v350H0z"/>' +
  '<path fill="teal" stroke="cornsilk" stroke-width="12" d="M285 350V230a115 115 0 0 1 230 0v120"/>' +
  '<path stroke="burlywood" stroke-width="3" d="M0 406h800M0 506h800M0 665h800M350 350 0 800M450 350 800 800"/></svg>',
);

/** Restore just the missing layer. Never substitute or read hero images. */
export function replaceBrokenSlot(e: SyntheticEvent<HTMLDivElement>) {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  const { sneakPlate, watcherSlot, cover, sneakGoal, prize } = img.dataset;
  if (sneakPlate === undefined && !watcherSlot && !cover && !sneakGoal && !prize) return;
  const current = img.getAttribute("src");
  let fallback: string | undefined;
  if (sneakPlate !== undefined) {
    const orientation = img.closest("[data-play-field]")?.getAttribute("data-play-field") === "portrait" ? "portrait" : "landscape";
    if (current === offline) return;
    fallback = current === day.plate[orientation] ? offline : day.plate[orientation];
  } else if (watcherSlot) fallback = day.watcher[watcherSlot as WatcherSlot]?.url;
  else if (cover) fallback = day.covers[cover as CoverId]?.url;
  else if (sneakGoal || prize) fallback = day.prizes[(sneakGoal || prize) as PrizeId]?.url;
  if (fallback && fallback !== current) img.src = fallback;
}
