import { approvedUntil, type Moment } from "./model";
// One in-memory invitation. Never put a parent prompt, note, outcome or a
// family identifier in the URL, local storage or Studio's saved creations.
type Invitation = { child: string; play: { en: string; he: string; until: number }; expires: number };
let invitation: Invitation | undefined;
export function invite(child: string, m: Moment, age: number) {
  clearInvite();
  const until=approvedUntil(m,age);
  if (!child || !until) return;
  invitation = { child, play: { en: m.en.play, he: m.he.play, until }, expires: Math.min(until, Date.now() + 45000) };
}
export function peek(child: string) {
  return invitation?.child === child && Date.now() < invitation.expires ? invitation.play : undefined;
}
export function clearInvite() { invitation = undefined; }
