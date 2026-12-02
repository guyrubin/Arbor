/** Kids Studio 3.0 (flag `studio3`): the art seam for the playable valley, the five rooms and
 *  Chaos Garage. Kid components name no /visuals/ path (B-KID-70); they read this table.
 *  Reuse first: the valley, portals, rooms and hosts are files the Studio already ships; the
 *  pack under /visuals/studio-v2/kids3 holds only what had no shipped equivalent (three rooms,
 *  a v30 stage, a canal garden, five toys, the Wind-up Racer rover in side view and its parts).
 *  No person, no text, no likeness in any of it. Provenance: docs/design/kids-studio-3-art.json. */
import { STUDIO_WORLD_HOSTS, STUDIO_CREW_CHEER, type CrewId } from "./studioStageArt";

const K3 = "/visuals/studio-v2/kids3";
const V30 = "/visuals/studio-v2/v30";
const FILM = "/visuals/studio-v2/film";
/** Rooms v2 (B-KID-180): four felt-diorama rooms in the Chaos Garage style, their props and
 *  looping toy sprites. Provenance: docs/design/kids-studio-3-art.json (pack "rooms-v2"). */
const K3V2 = "/visuals/studio-v2/kids3/rooms-v2";

export type Studio3RoomId = "toybox" | "story" | "sound" | "trail" | "cozy";

export interface Studio3Plate { src800: string; srcLarge: string; largeWidth: number; /** width / height of the picture */ aspect: number }

/** Each room's plate. Coordinates in studio3Rooms are percentages of this picture. */
export const STUDIO3_ROOM_PLATES: Record<Studio3RoomId, Studio3Plate> = {
  toybox: { src800: `${K3}/toybox-room-800.webp`, srcLarge: `${K3}/toybox-room.webp`, largeWidth: 1600, aspect: 1600 / 905 },
  story: { src800: `${K3V2}/story-room-800.webp`, srcLarge: `${K3V2}/story-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
  sound: { src800: `${K3V2}/sound-room-800.webp`, srcLarge: `${K3V2}/sound-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
  trail: { src800: `${K3V2}/trail-room-800.webp`, srcLarge: `${K3V2}/trail-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
  cozy: { src800: `${K3V2}/cozy-room-800.webp`, srcLarge: `${K3V2}/cozy-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
};

/** The portal picture each room wears on the valley (shipped v30 doors and film rooms). */
export const STUDIO3_PORTALS: Record<Studio3RoomId, { src: string; position: string }> = {
  toybox: { src: `${V30}/portal-studio-480.webp`, position: "50% 55%" },
  story: { src: `${V30}/portal-stories-480.webp`, position: "50% 55%" },
  sound: { src: `${FILM}/room-music-480.webp`, position: "50% 82%" },
  trail: { src: `${FILM}/room-canal-480.webp`, position: "50% 62%" },
  cozy: { src: `${V30}/portal-feelings-480.webp`, position: "50% 55%" },
};

/** One shipped host per room (the same crew cut-outs StudioWorld uses) and its cheer pose. */
const ROOM_CREW: Record<Studio3RoomId, CrewId> = { toybox: "chock", story: "aya", sound: "pep", trail: "pep", cozy: "aya" };
const HOST_BY_CREW: Record<CrewId, { src: string; src480: string }> = {
  chock: { src: "/visuals/studio-v2/makers/kit-chock-front.webp", src480: "/visuals/studio-v2/makers/kit-chock-front-480.webp" },
  pep: STUDIO_WORLD_HOSTS.playbank,
  aya: STUDIO_WORLD_HOSTS.stories,
};
export function studio3Host(room: Studio3RoomId): { crew: CrewId; src: string; src480: string; cheer: string } {
  const crew = ROOM_CREW[room];
  const cheer = STUDIO_CREW_CHEER.find((c) => c.crew === crew)!.src;
  return { crew, ...HOST_BY_CREW[crew], cheer };
}

/** Toys and prop sprites (transparent webp). Story props come from the shipped kit sheet in code (CSS crop is not used). */
export const STUDIO3_TOYS = {
  ball: `${K3}/toy-ball.webp`, jack: `${K3}/toy-jack.webp`, blocks: `${K3}/toy-blocks.webp`, mouse: `${K3}/toy-mouse.webp`, crank: `${K3}/toy-crank.webp`,
  feltCrown: `${K3V2}/toy-crown.webp`, maracas: `${K3V2}/toy-maracas.webp`, magnifier: `${K3V2}/toy-magnifier.webp`, teacup: `${K3V2}/toy-teacup.webp`,
} as const;
export type Studio3ToyId = keyof typeof STUDIO3_TOYS;

/** A looping toy drawn from a 4x4 sprite sheet (16 frames, 12 fps): cells fill left to right,
 *  top to bottom. Played by CSS alone (studio3.css .s3-sprite); reduced motion shows frame 1. */
export interface Studio3Sprite { src: string; cols: 4; rows: 4; /** cell width / height */ aspect: number }
const sprite = (name: string, w: number, h: number): Studio3Sprite => ({ src: `${K3V2}/sprite-${name}.webp`, cols: 4, rows: 4, aspect: w / h });
export const STUDIO3_SPRITES = {
  book: sprite("book", 229, 256), rockboat: sprite("rockboat", 221, 256),
  drum: sprite("drum", 256, 243), chimes: sprite("chimes", 145, 256),
  butterfly: sprite("butterfly", 256, 189), sailboat: sprite("sailboat", 214, 256),
  cloud: sprite("cloud", 256, 216), horse: sprite("horse", 256, 234),
} as const;
export type Studio3SpriteId = keyof typeof STUDIO3_SPRITES;

/** Chaos Garage: the shipped Wind-up Racer rover, drawn side-on without wheels, and its parts. */
export const STUDIO3_GARAGE = {
  plate: { src800: `${K3}/garage-turntable-800.webp`, srcLarge: `${K3}/garage-turntable.webp`, largeWidth: 1600 },
  course: { src: `${K3}/chaos-run-course.webp`, src1000: `${K3}/chaos-run-course-1000.webp`, aspect: 2000 / 857 },
  rover: `${K3}/rover-side.webp`,
  wheels: { big: `${K3}/toy-wheel-big.webp`, small: `${K3}/toy-wheel-small.webp`, bouncy: `${K3}/toy-wheel-bouncy.webp` },
  addons: { wing: `${K3}/toy-addon-wing.webp`, bumper: `${K3}/toy-addon-bumper.webp`, flag: `${K3}/toy-addon-flag.webp` },
} as const;

/** The valley the home stands in: the shipped v30 plate (tall crop on phones). */
export const STUDIO3_VALLEY = { wide: `${V30}/valley-wide.webp`, wide480: `${V30}/valley-wide-480.webp`, tall: `${V30}/valley-tall.webp`, tall480: `${V30}/valley-tall-480.webp` } as const;
