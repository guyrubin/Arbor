// One in-memory invitation. Never put a parent prompt, note, outcome or a
// family identifier in the URL, local storage or Studio's saved creations.
type Invitation = { child: string; play: { en: string; he: string }; expires: number };
let invitation: Invitation | undefined;
export function invite(child: string, play: Invitation["play"]) {
  invitation = { child, play: { en: play.en, he: play.he }, expires: Date.now() + 45000 };
}
export function peek(child: string) {
  return invitation?.child === child && Date.now() < invitation.expires ? invitation.play : undefined;
}
export function clearInvite() { invitation = undefined; }
