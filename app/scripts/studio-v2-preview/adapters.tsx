/** Synthetic preview boundary. No real account, profile, telemetry or cloud writes. */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { translate } from '../../src/lib/i18n';
import { dayKey, daysPracticed, developmentScore, soundStats, streakDays, weeklyActivity } from '../../src/practice/signals';
const Language = createContext({ uiLang: 'en' as 'en' | 'he', setUiLang: (_: 'en' | 'he') => {} });
export function PreviewProvider({ children }: { children: React.ReactNode }) {
  const [uiLang, setUiLang] = useState<'en' | 'he'>(() => new URLSearchParams(location.search).get('lang') === 'he' ? 'he' : 'en');
  useEffect(() => { document.documentElement.lang = uiLang; document.documentElement.dir = uiLang === 'he' ? 'rtl' : 'ltr'; }, [uiLang]);
  return <Language.Provider value={{uiLang, setUiLang}}>{children}</Language.Provider>;
}
export function useLanguage() { const state = useContext(Language); return { ...state, aiLang: state.uiLang, t: (key: string, vars?: Record<string, unknown>) => translate(state.uiLang, key, vars as never) }; }
const childProfile = { id: 'studio-v2-synthetic-review', name: '', age: 5, ageMonths: 62, ageMonthsAsOf: '2026-10-15', kidTheme: 'film3d', primaryLanguage: 'en', languages: ['en','he'] };
/** Configure only the synthetic child before a dedicated review mounts. */
export function configurePreviewChild(profile: Record<string, unknown>) { Object.assign(childProfile, profile); }
const arbor = { childProfile, childProfiles: [childProfile], settings: {}, activities: [], behaviorLogs: [], updateChildProfile: () => {} };
export const useArbor = () => arbor;
export const useArborOptional = useArbor;
export const useAuth = () => ({ user: { uid: 'local-sandbox' }, loading: false });
export const isKidModeActive = () => true;
/** Kid Mode persistence for the overlay review (?studio3Overlay): the same key and JSON shape
 *  as lib/kidModeGate, so a reload inside Kid Mode restores the persisted view. */
const KIDMODE_KEY = 'arbor.kidmode.active';
export function readKidModeState(): { open: boolean; view?: string; worldId?: string | null } {
  try { const v = JSON.parse(localStorage.getItem(KIDMODE_KEY) ?? 'null'); return v?.open === true ? { open: true, view: typeof v.view === 'string' ? v.view : undefined, worldId: typeof v.worldId === 'string' ? v.worldId : null } : { open: false }; }
  catch { return { open: false }; }
}
export function writeKidModeState(state: { open: boolean; view?: string; worldId?: string | null }) {
  try { if (state.open) localStorage.setItem(KIDMODE_KEY, JSON.stringify({ open: true, view: state.view, worldId: state.worldId ?? undefined })); else localStorage.removeItem(KIDMODE_KEY); } catch { /* preview only */ }
}
export const setKidModeActive = () => {};
/** Synthetic KidModeContext: open on first load (the review starts inside Kid Mode), closed only
 *  by the real hold-to-exit gate; the parent side is a plain marker. */
const KidMode = createContext({ isKidModeOpen: false, openKidMode: (_?: unknown) => {}, closeKidMode: () => {} });
export function KidModeProvider({ children }: { children: React.ReactNode }) {
  const [isKidModeOpen, setOpen] = useState(() => {
    if (!localStorage.getItem(KIDMODE_KEY) && !sessionStorage.getItem('arbor.v2-design-preview.closed')) writeKidModeState({ open: true, view: 'home', worldId: null });
    return readKidModeState().open;
  });
  const openKidMode = () => { writeKidModeState({ open: true, view: 'home', worldId: null }); setOpen(true); };
  const closeKidMode = () => { writeKidModeState({ open: false }); sessionStorage.setItem('arbor.v2-design-preview.closed', '1'); setOpen(false); };
  return <KidMode.Provider value={{ isKidModeOpen, openKidMode, closeKidMode }}>{children}</KidMode.Provider>;
}
export const useKidMode = () => useContext(KidMode);
export const subscribeKidMode = () => () => {};
export const noteKidActivity = () => {};
export const track = () => {};
const rows = new Map<string, any[]>(), listeners = new Set<() => void>();
export function useChildCollection<T extends {id: string}>(childId: string, name: string) {
  const key = `arbor.v2-design-preview.${childId}.${name}`;
  if (!rows.has(key)) { try { const value = JSON.parse(localStorage.getItem(key) || '[]'); rows.set(key, Array.isArray(value) ? value.slice(-100) : []); } catch { rows.set(key, []); } }
  const [, redraw] = useState(0); const active = useRef(true);
  useEffect(() => { active.current = true; const update = () => redraw(n => n + 1); listeners.add(update); return () => { active.current = false; listeners.delete(update); }; }, [key]);
  return useMemo(() => {
    const persist = async (next: T[]) => { const bounded = next.slice(-100); localStorage.setItem(key, JSON.stringify(bounded)); rows.set(key, bounded); listeners.forEach(fn => fn()); };
    return { items: rows.get(key) as T[], loaded: true, confirmed: true, remote: false, error: false, isCurrent: () => active.current,
      // { merge: true } keeps the row's other fields, as the real collection does (a plan try patch).
      upsert: (item: T, options?: { merge?: boolean }) => { const prior = (rows.get(key) as T[]).find(row => row.id === item.id); return persist([...(rows.get(key) as T[]).filter(row => row.id !== item.id), options?.merge && prior ? { ...prior, ...item } : item]); },
      remove: (id: string) => persist((rows.get(key) as T[]).filter(row => row.id !== id)), replaceAll: persist };
  }, [key, rows.get(key)]);
}
export function usePracticeData(childId: string) {
  const events = useChildCollection<any>(childId, 'previewPracticeEvents');
  const speech = useChildCollection<any>(childId, 'previewSpeechAttempts');
  const mimic = useChildCollection<any>(childId, 'previewMimicSessions');
  const missions = useChildCollection<any>(childId, 'previewMissionRecords');
  const adventures = useChildCollection<any>(childId, 'previewAdventureResults');
  const today = dayKey(new Date());
  const week = weeklyActivity(speech.items, mimic.items, missions.items, adventures.items, today, events.items);
  return { events, speech, mimic, missions, adventures, today, week,
    stats: soundStats(speech.items), score: developmentScore(week),
    streak: streakDays(missions.items, today), daysPracticed: daysPracticed(missions.items) };
}
export const voiceSupported = () => typeof speechSynthesis !== 'undefined';
export const stopVoice = () => { if (voiceSupported()) speechSynthesis.cancel(); };
export const registerVoiceGate = () => () => {};
export const voiceState = () => ({ engine: 'browser', status: 'idle' });
let utteranceId = 0;
export function speakText(text: string, handlers: { onEnd?: () => void } = {}, lang: 'en' | 'he' = 'en') {
  if (!voiceSupported()) return 0;
  stopVoice(); const speech = new SpeechSynthesisUtterance(text);
  speech.lang = lang === 'he' ? 'he-IL' : 'en-US'; speech.rate = .88;
  speech.onend = () => handlers.onEnd?.(); speechSynthesis.speak(speech); return ++utteranceId;
}
export const setNaturalSynth = () => {};
export const setVoiceEngine = () => {};
export const setDeviceVoiceAllowed = () => {};
export const isDeviceVoiceAllowed = () => true;

export const useKidModeEntry = () => ({ request: () => {}, step: null });
export const isActive = (id: number) => voiceSupported() && speechSynthesis.speaking && id === utteranceId;
export const subscribeVoice = () => () => {};
