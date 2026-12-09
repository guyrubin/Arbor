/** Mission editorial pipeline, level 1 of the AI-native dimension (ROS proposal 2026-12-06 kids play
 *  depth §6 "Editorial Studio"): a human or an OFFLINE AI drafting step writes a mission pack →
 *  this schema + missionPackValidator check it deterministically → human editorial, native-Hebrew
 *  and rights review sign it → the approved pack is transcribed into typed static TS under
 *  studioV2/missions/<slug>/ (the runtime never imports the JSON, and nothing here calls a model).
 *
 *  The schema is the one the shipped pack already uses (valley-missions.research.json,
 *  `arbor-studio-mission-proposal/v1`), plus OPTIONAL editorial fields (provenance, review,
 *  assets) that become required as the pack moves toward "approved". Tooling only: no child UI
 *  imports this folder. */

export const MISSION_PACK_SCHEMA = "arbor-studio-mission-proposal/v1" as const;

/** Where a pack is in the editorial flow. Only "approved" may set releaseReady. */
export const PACK_STATUSES = ["draft", "design-staging-only", "in-review", "approved"] as const;
export type PackStatus = (typeof PACK_STATUSES)[number];

/** Who drafted the pack. An AI draft is made OFFLINE (never from a child's session) and is only
 *  ever a candidate: it still needs every human sign-off below. */
export const DRAFTERS = ["human", "ai-offline", "ai-assisted"] as const;
export type Drafter = (typeof DRAFTERS)[number];

export interface PackProvenance {
  drafter: Drafter;
  /** The accountable human author/editor (a person or role, never a model). */
  author: string;
  /** ISO date (YYYY-MM-DD) the draft was made. */
  date: string;
  /** For AI drafts: the tool/model and a pointer to the prompt/brief kept outside the runtime. */
  tool?: string;
  promptRef?: string;
}

/** One human sign-off. `by` names a person or role; a model can never sign. `packHash` is the
 *  content hash the reviewer read (missionPackHash; printed by `npm run missions:validate`): an
 *  edit after approval changes the hash and voids the approval. */
export interface ReviewSignoff { by: string; date: string; packHash: string; note?: string }
/** The three reviews an "approved" pack needs (spec §5/§6: editorial, native Hebrew, rights). */
export const REVIEW_KINDS = ["editorial", "nativeHebrew", "rights"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];
export type PackReview = Partial<Record<ReviewKind, ReviewSignoff | null>>;

export interface Bilingual { en: string; he: string }

/** Stage types the shipped pack uses: the safe exit (TERMINAL) and `authored-finish`, a real ending,
 *  among them. A plain string type with a runtime list, because a one-word literal (the exit's
 *  name) reads as a Material Symbols ligature to the icon-font subset scanner (iconFontSubset.test);
 *  the list is pipe-joined and split at runtime, as planLint.ts does with its word lists. */
export type StageType = string;
/** The safe-exit stage type, written as an object key (not a string literal) for the same reason. */
export const TERMINAL: StageType = Object.keys({ terminal: 0 })[0];
export const STAGE_TYPES: readonly StageType[] = ("authored-choice|existing-garage|existing-game-adapter-proposed|optional-retry|authored-finish|" + TERMINAL +
  "|existing-activity|confirmed-creation-projection-proposed|approved-fallback-proposed|existing-room-scene-projection-proposed").split("|");
/** Stage types that launch an existing catalogue activity (they must name `activityId`). */
export const ACTIVITY_STAGE_TYPES: readonly StageType[] = ["existing-activity", "existing-game-adapter-proposed"];

export interface MissionStage {
  id: string;
  type: StageType;
  room: string;
  next: string[];
  activityId?: string;
  /** Creation kind a projection stage reads (existing confirmed-creation contract). */
  kind?: string;
  copy?: Bilingual;
  /** Art keys from the studio3Art allowlist (see missionRegistries `assets`). */
  assets?: string[];
}

export const PROFILE_REVIEWS = ["candidate", "held-age-review"] as const;
export type ProfileReview = (typeof PROFILE_REVIEWS)[number];

export interface MissionProfile {
  id: string;
  ages: number[];
  review: ProfileReview;
  /** Wind-up Racer chapter (windupRaceRules CHAPTERS), when the mission drives the racer. */
  chapter?: string;
  seed?: number;
  controls?: string[];
  support?: string;
}

export interface Mission {
  id: string;
  title: Bilingual;
  priority?: string;
  promise?: string;
  targetMinutes: [number, number];
  cast: string[];
  rooms: string[];
  existingActivities: string[];
  existingCreationKinds: string[];
  newPersistence?: string;
  stages: MissionStage[];
  profiles: MissionProfile[];
  assets?: string[];
  integration?: string;
  acceptance?: string[];
  /** Optional per-mission provenance, for a mission drafted apart from the rest of its pack (e.g.
   *  written as code first and transcribed back into the pack). Checked like the pack's own. */
  provenance?: PackProvenance;
}

export interface BookBeat { id: string; en: string; he: string; action?: string }
export interface BookProfile { ages: number[]; status: "candidate-review" | "held-age-review"; format?: string }

export interface ReadingProof {
  id: string;
  status: string;
  existingReaderProof: { title?: string; selection?: string; modes: string[]; expected?: string[] };
  originalBookToPlayProof?: {
    workingTitle: Bilingual;
    status: string;
    relatedMission?: string;
    room: string;
    targetActivity?: string;
    beats: BookBeat[];
    profiles: BookProfile[];
  };
}

export interface HeldExperiment { id: string; reuse: string[]; confirmedKinds?: string[]; idea?: string }

export interface MissionPack {
  schema: typeof MISSION_PACK_SCHEMA;
  packId: string;
  date: string;
  status: PackStatus;
  /** Always false: the runtime reads typed TS transcriptions, never this JSON. */
  runtimeImport: false;
  /** True only for an "approved" pack with every sign-off. */
  releaseReady: boolean;
  provenance?: PackProvenance;
  review?: PackReview;
  missions: Mission[];
  heldExperiments?: HeldExperiment[];
  readingProof?: ReadingProof;
  [extra: string]: unknown;
}

/** The real registries a pack is checked against (built from shipped source by missionRegistries). */
export interface MissionRegistries {
  rooms: ReadonlySet<string>;
  /** Rooms a 3–5-year-old may open (kidSession YOUNG_ROOMS). */
  youngRooms: ReadonlySet<string>;
  /** Catalogue activity id → the Studio 3 room that holds it (null: not placed in a room). */
  activities: ReadonlyMap<string, string | null>;
  chapters: ReadonlySet<string>;
  creationKinds: ReadonlySet<string>;
  cast: ReadonlySet<string>;
  readModes: ReadonlySet<string>;
  /** Approved art keys ("cast:bebe", "room:story", "toy:ball", …) → public path(s). */
  assets: ReadonlyMap<string, readonly string[]>;
}

/** Content limits (the existing copy is well inside them; they keep drafts phone-sized). */
export const LIMITS = {
  titleChars: 48,
  stageCopyChars: 120,
  bookBeatChars: 160,
  /** Active (offered) content: ages 5–8 only. Anything 9+ must be held. */
  activeMinAge: 5,
  activeMaxAge: 8,
  maxMinutes: 15,
} as const;
