/** Only the service's own candidate tag can receive a disposable identity.
 * Read only traffic metadata. Reject a retag, duplicate, or live revision. */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function selectCandidate(traffic, expectedRevision) {
  const tagged = traffic.filter(row => row.tag === 'candidate');
  if (tagged.length !== 1) throw new Error('Expected exactly one candidate');
  const { revisionName, url } = tagged[0];
  if (!/^arbor-api-[a-z0-9-]+$/.test(revisionName) || (expectedRevision !== undefined && revisionName !== expectedRevision)) {
    throw new Error('Missing or changed candidate revision');
  }
  if (traffic.some(row => row.revisionName === revisionName && (row.percent ?? 0) !== 0)) {
    throw new Error('Candidate already receives traffic');
  }
  if (!/^https:\/\/candidate---arbor-api-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app$/.test(url)) {
    throw new Error('Invalid candidate tag URL');
  }
  return { revisionName, url };
}

export function readCandidate(expectedRevision) {
  if (process.env.PROJECT_ID !== 'arborprd-westeu') throw new Error('Unexpected production project');
  const result = execFileSync('gcloud', ['run', 'services', 'describe', 'arbor-api',
    '--region', 'europe-west4', '--project', process.env.PROJECT_ID, '--format=json(status.traffic)'],
  { encoding: 'utf8', timeout: 30000 });
  return selectCandidate(JSON.parse(result).status.traffic, expectedRevision);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  console.log(JSON.stringify(readCandidate(process.argv[2])));
}
