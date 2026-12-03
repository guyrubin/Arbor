import { ArborMascot, type MascotMood } from '../../../../ui/ArborMascot';
import { useGameVoice, type GameVoiceOptions } from '../../../game/useGameVoice';

/** One contextual voice, never a second engine: the adventures' name for the
 * shared game voice (KS3-I B1, game/useGameVoice). Navigation, mute and
 * hidden-tab hush cancel pending lines as well as playback. */
export function useAdventureVoice(options: GameVoiceOptions & { text: string }) {
  return useGameVoice(options);
}

export type SproutAction = 'welcome' | 'think' | 'listen' | 'show' | 'celebrate' | 'comfort';
const MOOD: Record<SproutAction, MascotMood> = { welcome: 'wave', think: 'think', listen: 'calm', show: 'wave', celebrate: 'proud', comfort: 'calm' };
/** Keep the approved Sprout drawing. His body language follows actual play;
 * the voice rings only animate while this guide's utterance is speaking. */
export function AdventureSprout({ action = 'welcome', speaking = false, size = 132, beat = 0, className = '' }: { action?: SproutAction; speaking?: boolean; size?: number; beat?: number; className?: string }) {
  return <span className={`adventure-sprout ${className}`} data-action={action} data-speaking={speaking} aria-hidden="true" style={{ width: size, height: size }}>
    <span className="adventure-sprout__ground" />
    <span className="adventure-sprout__actor" key={`${action}:${beat}`}><ArborMascot detailed size={size} mood={speaking ? 'cheer' : MOOD[action]} animate={false} /></span>
    <span className="adventure-sprout__voice"><i /><i /><i /></span>
  </span>;
}
