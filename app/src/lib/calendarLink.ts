/**
 * H32 — the client half of the family's calendar subscription
 * (server/calendarFeed.ts). The link is a secret: it is shown once, held in
 * memory for this Settings session only, and never stored on the device.
 */
import { authHeaders } from "./api";
import type { PhoneSettings } from "./phoneSettings";

type Choice = PhoneSettings["calendar"];
const body = (c: Choice, lang: "en" | "he") => JSON.stringify({ kinds: c.kinds, showChildName: c.showChildName, lang });

async function call<T>(method: string, payload?: string): Promise<T> {
  const res = await fetch("/api/calendar/feed", { method, headers: await authHeaders(), ...(payload ? { body: payload } : {}) });
  if (!res.ok) throw new Error(`calendar-feed-${res.status}`);
  return (await res.json()) as T;
}

/** Whether this account has a live link (the link itself is not recoverable). */
export const calendarLinkActive = async (): Promise<boolean> => (await call<{ active?: boolean }>("GET")).active === true;
/** A new link; any earlier link stops working. */
export const makeCalendarLink = async (c: Choice, lang: "en" | "he"): Promise<string> => (await call<{ url: string }>("POST", body(c, lang))).url;
/** The live link follows the kinds, names and language chosen in Settings. */
export const updateCalendarLink = async (c: Choice, lang: "en" | "he"): Promise<boolean> => (await call<{ active?: boolean }>("PATCH", body(c, lang))).active === true;
export const stopCalendarLink = async (): Promise<void> => { await call("DELETE"); };

/** webcal:// opens the subscribe dialog in Apple Calendar and Outlook. */
export const webcalUrl = (url: string): string => url.replace(/^https?:\/\//, "webcal://");
/** Google Calendar's "add by URL" for a subscription. */
export const googleCalendarUrl = (url: string): string => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl(url))}`;
