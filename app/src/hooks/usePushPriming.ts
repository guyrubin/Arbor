import { useEffect, useState } from "react";
import { readPushPermission, type PushPermission } from "../lib/pushPriming";

/**
 * B-GROWTH-03 — the Gentle reminders card's state (ENG-23).
 *
 * H29 (Release 3): phone alerts now exist, for family-plan asks and reminders,
 * and their ONE switch is Settings › On your phone (lib/phoneSettings). This
 * card's own switch promised "one reminder a day" from a nudge sender that was
 * never built, so it would be a second switch for the same phone delivering
 * nothing: `capable` stays false here, the card keeps its honest in-app state
 * and its words point to Settings (elev.rh.push.inapp.*).
 */
export interface PushPrimingState {
  capable: boolean;
  permission: PushPermission;
  registered: boolean;
  pending: boolean;
  onToggle: () => Promise<void>;
}

const noop = async () => {};

export function usePushPriming(): PushPrimingState {
  const [permission, setPermission] = useState<PushPermission>("unsupported");
  useEffect(() => { setPermission(readPushPermission()); }, []);
  return { capable: false, permission, registered: false, pending: false, onToggle: noop };
}
