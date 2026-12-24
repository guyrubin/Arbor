import { Blocks, Flower2, Sailboat, Sun, Settings, Flag, Drama, FlaskConical, Snowflake, Building, Trees, Palette } from "lucide-react";
import { isHorizon } from "./games/horizon/catalogue";
import { HuntPortrait } from "./games/HuntPortrait";
import { HorizonBadge } from "./games/horizon/HorizonBadge";
import './studioActivityArt.css';
import { Icon } from '../../ui/Icon';
import { useKidTheme } from '../../../hooks/useKidTheme';
import { isStudioCoverId, kidArt, kidArtSrcSet, studioCrewCover, studioNextCover, type KidArtKey } from '../../../lib/kidThemeManifest';
import { isStudioMakerId, studioActivity, type StudioActivityId, type StudioMakerId } from './studioCatalog';
import { StudioMakerCover } from './StudioMakerArt';
import { StudioPlayHero } from './StudioPlayHero';
import { StudioTileHeroContext } from './studioTileHero';
import { WORLD_POSE } from './studio3/heroPose';

// Vector marks also work offline while a maker cover or the icon font is loading.
const makerMarks = {
  "mend-bowl": Palette, "stitch-garden": Flower2, "paper-boat": Sailboat,
  "season-dial": Sun, "crank-works": Settings, "windup-race": Flag,
  "clay-theatre": Drama, "bottle-lab": FlaskConical, "ice-age-friend": Snowflake,
  "tiny-builders": Building, "fox-trail": Trees, "maker-desk": Blocks,
} satisfies Record<StudioMakerId, typeof Blocks>;

const glyphs = { 'river-rescue': 'water', 'feelings-forest': 'mood', 'rhythm-garden': 'graphic_eq', memory: 'psychology', pattern: 'category', puzzle: 'extension', 'find-pep-chock': 'search', 'calm-builder': 'weekend', sneak: 'route', 'mend-bowl': 'palette', 'stitch-garden': 'spa', 'paper-boat': 'auto_stories', 'season-dial': 'wb_sunny', 'crank-works': 'settings', 'windup-race': 'flag', 'clay-theatre': 'celebration', 'bottle-lab': 'science', 'ice-age-friend': 'landscape', 'tiny-builders': 'domain', 'fox-trail': 'park', 'maker-desk': 'monitor' };
/** Distinct game landmarks, with profile identity kept out of shared imagery.
 *  `hero` (KS3-H-3, the 3.0 world pages): no stock-child crew frame; the tile shows the game's
 *  own neutral picture (its Bop card, else its cover or tile, else the world's portal) with the
 *  child's own hero standing in it, in that world's pose (sheet, else portrait, else the mascot). */
/** `crew` false (the 3.0 home's place cards): no Bebe/GobGob crew frame, so the only person on
 *  the home is the child's own hero; the game's own neutral picture shows instead. */
export function StudioActivityArt({ id, hero = false, crew: withCrew = true }: { id: StudioActivityId; hero?: boolean; crew?: boolean }) {
  const theme = useKidTheme();
  const activity = studioActivity(id);
  const key = isStudioCoverId(id) ? `studio.cover.${id}` : `world.${id}.tile`;
  const candidate = kidArt(theme, key as KidArtKey) ?? (activity ? kidArt(theme, `studio.portal.${activity.worldId}`) : null);
  const fallback = activity ? kidArt(theme, `studio.portal.${activity.worldId}`) : null;
  // Bebe and GobGob in the film frame of the game this tile opens (B-KID-171); with the Next
  // Studio switch on, a host tile opens a Bop game, so the crew frame is that game's own.
  const crew = hero || !withCrew ? null : studioCrewCover(id);
  const art = crew ?? (candidate && !candidate.hasHero ? candidate : fallback && !fallback.hasHero ? fallback : null);
  // Without a crew frame, a device that opted in to the next games sees that game's own card.
  const next = studioNextCover(id);
  const cover = crew ? null : next;
  const MakerMark = isStudioMakerId(id) ? makerMarks[id] : null;
  const glyph = next && id === 'river-rescue' ? 'route' : glyphs[id as keyof typeof glyphs] ?? 'category';
  return <span className="studio-activity-picture" data-activity-art={id} aria-hidden="true">
    {isHorizon(id) ? <HorizonBadge id={id} /> : isStudioMakerId(id) ? <StudioTileHeroContext.Provider value={hero}><StudioMakerCover id={id} /></StudioTileHeroContext.Provider> : cover ? <img src={cover.src480} srcSet={cover.srcSet} sizes="(max-width: 640px) 40vw, 280px" alt="" draggable={false} decoding="async" /> : art && <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="(max-width: 640px) 40vw, 280px" alt="" draggable={false} decoding="async" style={{ objectPosition: art.objectPosition }} />}
    {id === "find-pep-chock" && <span className="studio-activity-picture__hunt"><HuntPortrait /></span>}
    {hero && <span className="studio-activity-picture__hero" aria-hidden="true"><StudioPlayHero size={72} pose={activity ? WORLD_POSE[activity.worldId] : 'idle'} /></span>}
    <span className="studio-activity-picture__symbol">{MakerMark ? <MakerMark size={21} /> : <Icon name={glyph} size={21} weight={400} />}</span>
  </span>;
}
