/** H36 (Arbor 2.0 Release 2): the caregiver's client. Every read and write goes
 * through /api/carer on the server, which rechecks the live carer grant. */
import { authHeaders } from "./api";
import type { CarerTask } from "./familyPlan/carerView";

export class CarerError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/carer/${path}`, { method: body === undefined ? "GET" : "POST", headers: await authHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new CarerError(response.status, result.error ?? "unavailable");
  }
  return response.json() as Promise<T>;
}
export interface CarerAsk { id: string; askedBy: string; endsAt: string | null }
export const carerApi = {
  /** Owner: a carer grant for one date (the client then writes the ask on the date). */
  invite: (childId: string, dateId: string, recipientEmail: string, date: string) => request<{ id: string; expiresAt: string | null }>("invitations", { childId, dateId, recipientEmail, date }),
  asks: () => request<{ asks: CarerAsk[] }>("invitations"),
  accept: (id: string) => request<{ id: string; endsAt: string | null }>(`${encodeURIComponent(id)}/accept`, {}),
  task: (id: string) => request<CarerTask>(`${encodeURIComponent(id)}/task`),
  answer: (id: string, answer: "yes" | "no", version: number) => request<CarerTask>(`${encodeURIComponent(id)}/answer`, { answer, version }),
  pickedUp: (id: string) => request<CarerTask>(`${encodeURIComponent(id)}/picked-up`, {}),
  handBack: (id: string) => request<CarerTask>(`${encodeURIComponent(id)}/hand-back`, {}),
};
/** The link the parent sends the carer (opens their one ask after sign-in). */
export const carerLink = (id: string) => `${window.location.origin}/?carer-ask=${encodeURIComponent(id)}`;
