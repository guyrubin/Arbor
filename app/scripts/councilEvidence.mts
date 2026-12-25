/** Release checks only. Keep words and profile data out of receipts. */
export function councilEvidence(body: any) {
  const coverage = body?.councilCoverage;
  const takes = Array.isArray(body?.council) ? body.council : [];
  const ids = new Set(takes.filter((t: any) =>
    typeof t?.scholarId === "string" && t.scholarId && [t.takeaway,t.suggestion].some(
      x => typeof x === "string" && x.trim())).map((t: any) => t.scholarId));
  const c = body?.contract;
  const list = (v: any): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string" && x.length);
  const cites = c?.citedCardIds, offered = c?.suppliedCardIds, shown = c?.sourceCardsUsed;
  const expected = list(cites) && list(offered) ? [...new Set(cites.filter(id => offered.includes(id)))] : null;
  const grounded = !!expected && list(shown) && Array.isArray(c?.sourceCards)
    && shown.length === expected.length && c.sourceCards.length === expected.length
    && expected.every((id, i) => shown[i] === id && c.sourceCards[i]?.id === id);
  const usable = !body?.outputBlocked && typeof body?.text === "string" && !!body.text.trim()
    && ids.size >= 2 && ids.size === takes.length && coverage?.answered >= ids.size
    && Array.isArray(coverage?.missing) && coverage.answered + coverage.missing.length === coverage.convened;
  return { usable, grounded, perspectives: ids.size, shownSources: expected?.length ?? null };
}
