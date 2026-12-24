import { cachedModule, scheduleModulePreload } from '../../lib/modulePreload';
import type { StudioActivityId } from './studioV2/studioCatalog';
import { studioNextFlagOn } from './studioV2/studioNextFlag';
import { studio3FlagOn } from './studioV2/studio3/studio3Flag';

/** One loader authority for both lazy rendering and selected-game warm-up.
 * These factories do not fetch or evaluate a game until called. With the next
 * Studio games switch on (studioNextFlag; on by default since 16 Nov, a device
 * opts out), five tiles open the new game in place of the accepted one;
 * nowhere else is anything changed. The makers are their own activities, so
 * their loaders are plain: one chunk each, never on Home. */
export const STUDIO_ACTIVITY_LOADERS = {
  'skyshift': cachedModule(async () => ({ default: (await import('./studioV2/games/horizon/HorizonGame')).Skyshift })),
  'flip-fever': cachedModule(async () => ({ default: (await import('./studioV2/games/horizon/HorizonGame')).FlipFever })),
  'echo-heist': cachedModule(async () => ({ default: (await import('./studioV2/games/horizon/HorizonGame')).EchoHeist })),
  'river-rescue': cachedModule(async () => studioNextFlagOn() ? await import('./studioV2/games/adventures/RoverDelivery') : await import('./studioV2/games/adventures/RiverRescue')),
  'feelings-forest': cachedModule(() => import('./studioV2/games/adventures/FeelingsForest')),
  'rhythm-garden': cachedModule(async () => studioNextFlagOn() ? await import('./studioV2/games/adventures/HeroBand') : await import('./studioV2/games/adventures/RhythmGarden')),
  memory: cachedModule(async () => studioNextFlagOn() ? await import('./studioV2/games/adventures/WobblyDelivery') : await import('../practice/MindVaultWorld')),
  feelings: cachedModule(() => import('../practice/FeelingsLabTab')),
  pattern: cachedModule(async () => studioNextFlagOn() ? await import('./studioV2/games/adventures/FiveFriendSun') : await import('../practice/PatternPowerWorld')),
  beat: cachedModule(() => import('../practice/BeatKeeperWorld')),
  sneak: cachedModule(() => import('./games/sneakFreeze/SneakFreeze')),
  'calm-builder': cachedModule(() => import('./studioV2/games/CalmBuilder')),
  'find-pep-chock': cachedModule(() => import('./studioV2/games/FindPepChock')),
  puzzle: cachedModule(async () => studioNextFlagOn() ? await import('./studioV2/games/adventures/OopsButton') : await import('./studioV2/games/PuzzlePlanet')),
  'sound-explorer': cachedModule(() => import('./studioV2/games/SoundExplorer')),
  'mend-bowl': cachedModule(() => import('./studioV2/games/makers/mendBowl/MendBowl')),
  'stitch-garden': cachedModule(() => import('./studioV2/games/makers/stitchGarden/StitchGarden')),
  'paper-boat': cachedModule(() => import('./studioV2/games/makers/paperBoat/PaperBoat')),
  'season-dial': cachedModule(() => import('./studioV2/games/makers/seasonDial/SeasonDial')),
  'crank-works': cachedModule(() => import('./studioV2/games/makers/crankWorks/CrankWorks')),
  'windup-race': cachedModule(() => import('./studioV2/games/makers/windupRace/WindupRace')),
  'clay-theatre': cachedModule(() => import('./studioV2/games/makers/clayTheatre/ClayTheatre')),
  'bottle-lab': cachedModule(() => import('./studioV2/games/makers/bottleLab/BottleLab')),
  'ice-age-friend': cachedModule(() => import('./studioV2/games/makers/iceAgeFriend/IceAgeFriend')),
  'tiny-builders': cachedModule(() => import('./studioV2/games/makers/tinyBuilders/TinyBuilders')),
  'fox-trail': cachedModule(() => import('./studioV2/games/makers/foxTrail/FoxTrail')),
  'maker-desk': cachedModule(() => import('./studioV2/games/makers/makerDesk/MakerDesk')),
};

/** Home prepares only navigation shells, not eighteen unrelated activities:
 * for the 2.0 home (?studio3=0), its world page and the game shell. */
export const KID_SURFACE_CHUNKS: readonly (() => Promise<unknown>)[] = [
  cachedModule(() => import('./studioV2/StudioWorld')),
  cachedModule(() => import('./studioV2/StudioGame')),
];
/** KS3-I C3: the 3.0 valley opens rooms, the game shell and the garage, never a 2.0 world page. */
export const KID_STUDIO3_SURFACE_CHUNKS: readonly (() => Promise<unknown>)[] = [
  cachedModule(() => import('./studioV2/studio3/Studio3Room')),
  cachedModule(() => import('./studioV2/StudioGame')),
  cachedModule(() => import('./studioV2/studio3/ChaosGarage')),
];

/** The caller owns cancellation. Repeated mounts reuse the module promises.
 * The home being shown decides the shells: the 3.0 valley's, or the 2.0 home's. */
export function prefetchKidSurfaces(): () => void {
  return scheduleModulePreload(studio3FlagOn() ? KID_STUDIO3_SURFACE_CHUNKS : KID_SURFACE_CHUNKS);
}

/** A selected, eligible game's intro prepares the exact lazy component before
 * Play. No model calls, profile writes, microphone, or camera activation. */
export function preloadStudioActivity(id: StudioActivityId): Promise<unknown> {
  const loader = Object.hasOwn(STUDIO_ACTIVITY_LOADERS, id)
    ? STUDIO_ACTIVITY_LOADERS[id as keyof typeof STUDIO_ACTIVITY_LOADERS] : undefined;
  return loader ? loader() : Promise.resolve();
}
