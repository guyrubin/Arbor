import { authHeaders } from "./api";
import type { ShareGrant } from "../types";
import type { CoParentWorkspace, CoParentActivitySelection } from "../sharing/coParentTypes";
import type { CoParentFamilyPlan, CoParentPlanDate } from "./familyPlan/coParentView";

export class CoParentError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/co-parent/${path}`, { method: body === undefined ? "GET" : "POST", headers: await authHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new CoParentError(response.status, result.error ?? "unavailable");
  }
  return response.json() as Promise<T>;
}
export const coParentApi = {
  activities: (childId: string, language: "en" | "he") => request<CoParentActivitySelection>(`children/${encodeURIComponent(childId)}/activity?language=${language}`),
  chooseActivity: (childId: string, practiceId: string, requestId: string, language: "en" | "he") => request<{ saved: true }>(`children/${encodeURIComponent(childId)}/activity`, { practiceId, requestId, language }),
  completeOwnedActivity: (childId: string, activityId: string) => request<{ saved: true }>(`children/${encodeURIComponent(childId)}/activity/complete`, { activityId }),
  invite: (childId: string, childName: string, recipientEmail: string) => request<ShareGrant>("invitations", { childId, childName, recipientEmail }),
  invitations: () => request<{ shares: ShareGrant[] }>("invitations"),
  accept: (id: string) => request<ShareGrant>(`${encodeURIComponent(id)}/accept`, {}),
  workspace: (id: string) => request<CoParentWorkspace>(`${encodeURIComponent(id)}/workspace`),
  note: (id: string, text: string, requestId: string) => request<{ saved: true }>(`${encodeURIComponent(id)}/workspace/moments`, { text, requestId }),
  complete: (id: string, activityId: string) => request<{ saved: true }>(`${encodeURIComponent(id)}/workspace/complete`, { activityId }),
  /** Family plan v1: the plan's dates on this grant, and the co-parent's answer to a request. */
  familyPlan: (id: string) => request<CoParentFamilyPlan>(`${encodeURIComponent(id)}/family-plan`),
  answerFamilyPlan: (id: string, dateId: string, answer: "yes" | "no", version: number) => request<CoParentPlanDate>(`${encodeURIComponent(id)}/family-plan/${encodeURIComponent(dateId)}/answer`, { answer, version }),
  doneFamilyPlan: (id: string, dateId: string) => request<CoParentPlanDate>(`${encodeURIComponent(id)}/family-plan/${encodeURIComponent(dateId)}/done`, {}),
  /** H36: hand back a date the co-parent has; it returns to Nobody yet for the owner. */
  handBackFamilyPlan: (id: string, dateId: string) => request<CoParentPlanDate>(`${encodeURIComponent(id)}/family-plan/${encodeURIComponent(dateId)}/handback`, {}),
};
export const coParentLink = (id: string) => `${window.location.origin}/?family-invite=${encodeURIComponent(id)}`;
