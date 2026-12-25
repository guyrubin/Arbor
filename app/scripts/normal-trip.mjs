/** One synthetic account only. Record counts, never response bodies or URLs. */
export async function normalTrip({ visit, api, now = Date.now }) {
  const start = now();
  const first = api.length;
  const loads = { sharing: 0, 'care-team': 0, overview: 0 };
  for (let lap = 0; lap < 3; lap++) {
    for (const route of Object.keys(loads)) {
      await visit(route);
      loads[route]++;
      const events = api.slice(first);
      if (events.some(r => r.status === 429)) throw new Error('HTTP 429 on normal trip at ' + route);
      if (events.some(r => r.failure || r.status >= 400)) throw new Error('Incomplete API evidence at ' + route);
    }
  }
  const elapsedMs = now() - start;
  if (elapsedMs > 60000) throw new Error('Nine loads took more than a minute');
  if (api.length === first) throw new Error('No API responses observed');
  return { loads, elapsedMs, apiResponses: api.length - first, http429: 0 };
}
