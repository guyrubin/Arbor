/** Kids Studio 3.0 (flag `studio3`): the art seam for the playable valley, the five rooms and
 *  Chaos Garage. Kid components name no /visuals/ path (B-KID-70); they read this table.
 *  Reuse first: the valley, portals, rooms and hosts are files the Studio already ships; the
 *  pack under /visuals/studio-v2/kids3 holds only what had no shipped equivalent (three rooms,
 *  a v30 stage, a canal garden, five toys, the Wind-up Racer rover in side view and its parts).
 *  No person, no text, no likeness in any of it, except the Season v52 cast cards below. Provenance: docs/design/kids-studio-3-art.json. */
import { STUDIO_WORLD_HOSTS, STUDIO_CREW_CHEER, type CrewId } from "./studioStageArt";
import { studioArt, type StudioArtKey } from "./kidThemeManifest";

const K3 = "/visuals/studio-v2/kids3";
const FILM = "/visuals/studio-v2/film";
/** Rooms v2 (B-KID-180): four felt-diorama rooms in the Chaos Garage style, their props and
 *  looping toy sprites. Provenance: docs/design/kids-studio-3-art.json (pack "rooms-v2"). */
const K3V2 = "/visuals/studio-v2/kids3/rooms-v2";

/** The felt pack (rooms): places and props rebuilt in needle felt and painted wood. No person, no
 *  character. Provenance: docs/design/kids-studio-felt-art-rooms.json. */
const FELT_DIR = "/visuals/studio-v2/felt";

/** Original coastal environments commissioned for the arcade (December 2026).
 * Generated without characters or text. Only the selected stage loads in full.
 * The current hero stays on the client in a separate layer. */
const ARCADE = "/visuals/studio-v2/horizon";
export const STUDIO3_HORIZON = {
  stage: {
    skyshift: `${ARCADE}/skyshift-port.webp`,
    "flip-fever": `${ARCADE}/flip-fever-port.webp`,
    "echo-heist": `${ARCADE}/echo-heist-port.webp`,
  },
  cards: {
    skyshift: `${ARCADE}/skyshift-card.webp`,
    "flip-fever": `${ARCADE}/flip-fever-card.webp`,
    "echo-heist": `${ARCADE}/echo-heist-card.webp`,
  },
  badges: {
    skyshift: `${ARCADE}/skyshift.svg`,
    "flip-fever": `${ARCADE}/flip-fever.svg`,
    "echo-heist": `${ARCADE}/echo-heist.svg`,
  },
} as const;

/** Felt Valley openings and endings (24 Dec 2026): one felt cloth, one play button, twelve step
 *  pictures and twelve pieces of confetti, shared by every game and maker. The two sheets are
 *  4 x 3 equal cells. No people, characters or text. Provenance: docs/design/kids-studio-felt-art-open.json. */
export const STUDIO3_OPEN_FELT = {
  cloth: "/visuals/studio-v2/felt/open-felt.webp",
  play: "/visuals/studio-v2/felt/open-play.webp",
  steps: "/visuals/studio-v2/felt/open-steps.webp",
  confetti: "/visuals/studio-v2/felt/open-confetti.webp",
} as const;
/** The step sheet's cells, left to right, top to bottom. */
export const STUDIO3_FELT_STEPS = ["look", "listen", "tap", "turn", "carry", "star", "heart", "cosy", "lamp", "pair", "flag", "music"] as const;
export type Studio3FeltStep = (typeof STUDIO3_FELT_STEPS)[number];
/** Where a cell of a 4 x 3 sheet sits, as a CSS background-position. */
export function feltCell(index: number): string {
  return `${((index % 4) * 100) / 3}% ${Math.floor(index / 4) * 50}%`;
}

export type Studio3RoomId = "toybox" | "story" | "sound" | "trail" | "cozy";

export interface Studio3Plate { src800: string; srcLarge: string; largeWidth: number; /** width / height of the picture */ aspect: number }

/** Each room's plate. Coordinates in studio3Rooms are percentages of this picture. */
export const STUDIO3_ROOM_PLATES: Record<Studio3RoomId, Studio3Plate> = {
  toybox: { src800: `${FELT_DIR}/toybox-room-800.webp`, srcLarge: `${FELT_DIR}/toybox-room.webp`, largeWidth: 1600, aspect: 1600 / 905 },
  story: { src800: `${K3V2}/story-room-800.webp`, srcLarge: `${K3V2}/story-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
  sound: { src800: `${K3V2}/sound-room-800.webp`, srcLarge: `${K3V2}/sound-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
  trail: { src800: `${K3V2}/trail-room-800.webp`, srcLarge: `${K3V2}/trail-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
  cozy: { src800: `${K3V2}/cozy-room-800.webp`, srcLarge: `${K3V2}/cozy-room.webp`, largeWidth: 1600, aspect: 1600 / 893 },
};

/** A shipped v30 door, read from the Studio's own art table (one source for its URL, KS3-I C4). */
const v30Portal = (key: StudioArtKey) => { const art = studioArt(key); return { src: art.src480, position: art.objectPosition }; };
/** The portal picture each room wears on the valley (shipped v30 doors and film rooms). */
export const STUDIO3_PORTALS: Record<Studio3RoomId, { src: string; position: string }> = {
  toybox: v30Portal("studio.portal.studio"),
  story: v30Portal("studio.portal.stories"),
  sound: { src: `${FILM}/room-music-480.webp`, position: "50% 82%" },
  trail: { src: `${FILM}/room-canal-480.webp`, position: "50% 62%" },
  cozy: v30Portal("studio.portal.feelings"),
};

/** Season v52 (Guy, 5 Dec): the cast in the season's frame of a room, a shelf cover in My creations.
 *  Bebe and GobGob are the shared cast, never a child's own hero; the files carry `crew` in their
 *  stem and are named in lib/childLikenessFiles.named.ts under Guy's 5 Dec approval. Source:
 *  docs/design/kids-studio-3-art.json (pack "season-v52"). */
export interface Studio3CastCard { src: string; src480: string; position: string }
const castCard = (stem: string, position = "50% 50%"): Studio3CastCard => ({ src: `${FILM}/${stem}.webp`, src480: `${FILM}/${stem}-480.webp`, position });
export const STUDIO3_CAST_CARDS: { story: Studio3CastCard } = {
  story: castCard("s52-room-story-crew", "62% 55%"),
};

/** Season v52 cast cut-outs (Guy, 5 Dec): the show's five, cut from the season's locked
 *  character plates (02_SEASON_LOCKS). Bebe and GobGob are named in childLikenessFiles.named.ts. */
export type Studio3CastId = "bebe" | "gobgob" | "aya" | "chock" | "pep";
export interface Studio3CastArt { src: string; src360: string; /** width / height */ aspect: number }
const cast = (stem: string, aspect: number): Studio3CastArt => ({ src: `${FILM}/s52-cast-${stem}.webp`, src360: `${FILM}/s52-cast-${stem}-360.webp`, aspect });
export const STUDIO3_CAST: Record<Studio3CastId, Studio3CastArt> = {
  bebe: cast("bebe", 0.33), gobgob: cast("gobgob", 0.415), aya: cast("aya", 0.51), chock: cast("chock-front", 0.46), pep: cast("pep", 0.866),
};
/** Who stands where in each room: plate percentages like a spot (x = centre, y = feet, h = height),
 *  on floor the room's objects leave free and clear of both bottom corners, where the room's guide
 *  stands (left in English, right in Hebrew): no friend is ever drawn on top of another. */
export interface Studio3CastPlace { who: Studio3CastId; x: number; y: number; h: number; flip?: boolean }
export const STUDIO3_ROOM_CAST: Record<Studio3RoomId, readonly Studio3CastPlace[]> = {
  toybox: [{ who: "gobgob", x: 76, y: 77, h: 33 }, { who: "pep", x: 21, y: 80, h: 20 }],
  story: [{ who: "aya", x: 70, y: 65, h: 22 }, { who: "bebe", x: 82.5, y: 65, h: 33, flip: true }],
  sound: [{ who: "gobgob", x: 89.3, y: 80, h: 28 }, { who: "aya", x: 63.5, y: 80, h: 21 }],
  trail: [{ who: "chock", x: 82.6, y: 64, h: 24 }, { who: "pep", x: 71, y: 60, h: 16, flip: true }, { who: "bebe", x: 92.5, y: 69, h: 34, flip: true }],
  cozy: [{ who: "gobgob", x: 15.7, y: 74.8, h: 28 }, { who: "aya", x: 84, y: 74, h: 23, flip: true }],
};

/** One shipped host per room (the same crew cut-outs StudioWorld uses) and its cheer pose. The host
 *  is the crew friend who is NOT already standing in that room's cast: one body per friend. */
const ROOM_CREW: Record<Studio3RoomId, CrewId> = { toybox: "chock", story: "pep", sound: "pep", trail: "aya", cozy: "chock" };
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
  plate: { src800: `${FELT_DIR}/garage-turntable-800.webp`, srcLarge: `${FELT_DIR}/garage-turntable.webp`, largeWidth: 1600 },
  course: { src: `${K3}/chaos-run-course.webp`, src1000: `${K3}/chaos-run-course-1000.webp`, aspect: 2000 / 857 },
  rover: `${K3}/rover-side.webp`,
  wheels: { big: `${K3}/toy-wheel-big.webp`, small: `${K3}/toy-wheel-small.webp`, bouncy: `${K3}/toy-wheel-bouncy.webp` },
  addons: { wing: `${K3}/toy-addon-wing.webp`, bumper: `${K3}/toy-addon-bumper.webp`, flag: `${K3}/toy-addon-flag.webp` },
} as const;

/** KS-05 Story Stage (KIDS-07): the shipped v30 toy theatre (curtains open, three painted spots on
 *  the boards) and the shipped story-props-v2 sheet (3 x 2 cells) for the prop tray. Both are on
 *  disk and in docs/design/kids-studio-3-art.json / the adventures pack already; no new art. */
export const STUDIO3_STAGE = {
  plate: { src800: `${K3}/story-stage-v30-800.webp`, srcLarge: `${K3}/story-stage-v30.webp`, largeWidth: 1600, aspect: 1600 / 905 },
  props: "/visuals/studio-v2/adventures/story-props-v2.webp",
  /** A2-09 joins: the Paper Boat's "Play this moment" piece, the boat cell of the shipped
   *  canal-pieces-v2 sheet (the KS-10 "canal-pieces boat"; same 3 x 2 grid). */
  moments: "/visuals/studio-v2/adventures/canal-pieces-v2.webp",
} as const;

/** KS-08 Cozy World (A2-09): the board's lamp (KS-05-Worlds, bop/item-lamp), the shipped Bop item
 *  that stands on the cozy room's table. Already on disk; no new art. */
export const STUDIO3_COZY = {
  lamp: { src: "/visuals/studio-v2/bop/item-lamp.webp", aspect: 245 / 300 },
} as const;

/** The rooms' handmade parts: the oak bench under the beat pads and the cozy controls, the stitched
 *  felt pads, Cozy World's wall shelf and little lights, and the cloud behind the windows. */
export const STUDIO3_ROOM_FELT = {
  bench: `${FELT_DIR}/oak-bench.webp`,
  pads: { rest: `${FELT_DIR}/beat-pad-cream.webp`, star: `${FELT_DIR}/beat-pad-amber.webp`, chimes: `${FELT_DIR}/beat-pad-violet.webp`, drum: `${FELT_DIR}/beat-pad-blue.webp` },
  shelf: `${FELT_DIR}/cozy-shelf.webp`,
  bulb: `${FELT_DIR}/string-bulb.webp`,
  cloud: `${FELT_DIR}/room-cloud.webp`,
} as const;

/** Wool Run (games/valley): two felt skies and the toys its ball of wool rolls past. Places and props
 *  only. Provenance: docs/design/kids-studio-felt-art-wool.json. */
export const STUDIO3_WOOL = {
  sky: {
    day: { src: `${FELT_DIR}/wool-day.webp`, src800: `${FELT_DIR}/wool-day-800.webp` },
    evening: { src: `${FELT_DIR}/wool-eve.webp`, src800: `${FELT_DIR}/wool-eve-800.webp` },
  },
  card: `${FELT_DIR}/wool-card.webp`,
  ball: `${FELT_DIR}/wool-ball.webp`, basket: `${FELT_DIR}/wool-basket.webp`, spool: `${FELT_DIR}/wool-spool.webp`,
  hills: { green: `${FELT_DIR}/wool-hill-green.webp`, sage: `${FELT_DIR}/wool-hill-sage.webp` },
  mushroom: `${FELT_DIR}/wool-mushroom.webp`, cloud: `${FELT_DIR}/wool-cloud.webp`, post: `${FELT_DIR}/wool-post.webp`,
  sail: `${FELT_DIR}/wool-sail.webp`, stick: `${FELT_DIR}/wool-stick.webp`,
  /** Six sewing buttons in a row. */
  buttons: `${FELT_DIR}/wool-buttons.webp`,
  meadow: `${FELT_DIR}/wool-meadow.webp`,
} as const;

/** A2-11 (Guy, 7 Dec 2026): Bottle Lab's glass shelf in the Toybox. Bottle Lab's own shipped
 *  tint discs (makers/bottle-lab-disc-*, recoloured from bop/item-disc; bottleKit.ts records them),
 *  stood in a little stack on the Toybox's window sill. Already on disk; no new art. */
export const STUDIO3_GLASS_SHELF = {
  discs: (["clear", "sea", "amber", "rose"] as const).map((tint) => ({ tint, src: `/visuals/studio-v2/makers/bottle-lab-disc-${tint}-480.webp` })),
  /** width / height of each disc picture */
  aspect: 295 / 141,
} as const;

/** The felt valley (24 Dec 2026): the home as one place. Two empty plates (landscape and portrait),
 *  the same two at dusk, one landmark house per room, and the small felt and wood pieces the home is
 *  made of. No person, no text, no likeness. Provenance: docs/design/kids-studio-felt-art-home.json. */
const valley = (suffix: string) => ({
  wide: `${FELT_DIR}/valley-wide${suffix}.webp`, wide800: `${FELT_DIR}/valley-wide${suffix}-800.webp`,
  tall: `${FELT_DIR}/valley-tall${suffix}.webp`, tall640: `${FELT_DIR}/valley-tall${suffix}-640.webp`,
});
export const STUDIO3_VALLEY = { day: valley(""), dusk: valley("-dusk") } as const;

/** A room's house in the valley. `lights` are its windows and lanterns at dusk: centre x, centre y
 *  and width, in % of the picture. */
export interface Studio3House { src: string; /** width / height */ aspect: number; lights: readonly (readonly [x: number, y: number, w: number])[] }
const house = (room: Studio3RoomId, aspect: number, lights: Studio3House["lights"]): Studio3House => ({ src: `${FELT_DIR}/place-${room}.webp`, aspect, lights });
export const STUDIO3_HOUSES: Record<Studio3RoomId, Studio3House> = {
  toybox: house("toybox", 0.895, [[19, 69, 17], [56.5, 70, 17], [48, 47, 44]]),
  story: house("story", 0.864, [[49, 60, 46]]),
  sound: house("sound", 0.964, [[24.5, 50, 16], [76, 50, 16], [49, 57, 24]]),
  trail: house("trail", 1.042, [[49, 66, 30], [78, 40, 18]]),
  cozy: house("cozy", 1.019, [[26, 56, 26], [67, 66, 34], [39, 82, 16]]),
};
export const STUDIO3_FELT = {
  sign: `${FELT_DIR}/sign.webp`, paper: `${FELT_DIR}/paper.webp`, cloud: `${FELT_DIR}/cloud.webp`, flower: `${FELT_DIR}/flower.webp`,
  dock: { games: `${FELT_DIR}/dock-games.webp`, make: `${FELT_DIR}/dock-make.webp`, books: `${FELT_DIR}/dock-books.webp`, mine: `${FELT_DIR}/dock-mine.webp` },
} as const;
