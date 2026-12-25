import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

// Only main push runs from the repository workflow can authorize a release.
// A newer failed attempt must never fall back to an older green result.
export function releaseState(runs, sha, current) {
  if (!/^[0-9a-f]{40}$/.test(sha) || current !== sha) return 'stale';
  const latest = runs.filter(r => r.head_sha === sha && r.head_branch === 'main' && r.event === 'push'
    && r.path === '.github/workflows/arbor-ci.yml').sort((a, b) => b.id - a.id)[0];
  if (!latest || latest.status !== 'completed') return 'wait';
  return latest.conclusion === 'success' ? 'ready' : 'failed';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha } = process.env;
  const get = route => JSON.parse(execFileSync('gh', ['api', 'repos/' + repo + '/' + route], { encoding: 'utf8' }));
  for (;;) {
    const { workflow_runs: runs } = get('actions/workflows/arbor-ci.yml/runs?branch=main&event=push&head_sha=' + sha);
    const state = releaseState(runs, sha, get('git/ref/heads/main').object.sha);
    if (state === 'ready') { console.log('Arbor CI passed for ' + sha); break; }
    if (state !== 'wait') throw new Error('Release stopped: ' + state);
    await sleep(30000);
  }
}
