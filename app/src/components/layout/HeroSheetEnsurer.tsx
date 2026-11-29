/**
 * HeroSheetEnsurer — K1, moved out of the retired chrome Kid Mode door (B-SHELL-35).
 *
 * The parent shell starts the pose sheet of a hero made before sheets existed
 * (B-GAME-13), so the child plays as their own hero. The chrome door used to do
 * this on mount; Kid Mode now opens only from Together's hand-over, so the shell
 * keeps the job and renders nothing. Deduped per child and hero inside
 * ensureHeroSheet; quota-checked by the server. A complete sheet of the current
 * hero is never redrawn, and an admin-uploaded book sheet is never replaced
 * (B-BOOK-71: no child id here). Named narration is NOT prepared here: the
 * shared entry seam (useKidModeEntry) prepares it only after a real hand-over.
 */
import { useEffect } from "react";
import { useArborOptional } from "../../context/ArborContext";
import { ensureHeroSheet } from "../kidmode/hero/buildHeroSheet";

export default function HeroSheetEnsurer() {
  const child = useArborOptional()?.childProfile;
  useEffect(() => { if (child) void ensureHeroSheet(child); }, [child?.id, child?.photoUrl]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
