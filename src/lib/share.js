// Sharing trails as a file, until there is a server. Photos and clips travel inside the file.
import { getTrail, getMedia, saveTrail, mediaIds, putMedia, withMaker } from './trails.js';
import { mergeChecks } from './checks.js';
import { mergeReports } from './reports.js';
import { mergeFeedback } from './feedback.js';
import { SOURCES } from './format.js';
import { cleanRules } from './rules.js';

export const FORMAT = 'trailmark-trail';

async function toDataUrl(v) {
  if (typeof v === 'string' || v == null) return v;
  const bytes = new Uint8Array(await v.arrayBuffer()); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${v.type || 'application/octet-stream'};base64,${btoa(s)}`;
}
function fromDataUrl(s) {
  const [head, body] = s.split(','), type = head.slice(5).split(';')[0], bin = atob(body), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Everything needed to follow the trail on another phone. The maker's raw GPS stays on this phone. */
export async function exportTrail(id) {
  const t = await withMaker(await getTrail(id)); if (!t) throw new Error('Trail not found');
  const media = {};
  for (const m of mediaIds(t)) media[m] = await toDataUrl(await getMedia(m));
  const { proof, lastDurationSec, lastDurationDone, gateOk, serverCheck, ...rest } = t;   // how long this rider took is theirs; only the server can say the gate was verified
  return { format: FORMAT, version: 1, trail: { ...rest, proof: proof ? { steps: proof.steps, secs: proof.secs, checks: proof.checks } : undefined }, media };
}

/** Saves a shared trail. If it is already here, the checks are joined. Returns the trail. */
export async function importTrail(bundle) {
  if (bundle?.format !== FORMAT || !bundle.trail?.id) throw new Error('This is not a TRAILMARK trail file');
  const clips = new Set((bundle.trail.inside || []).filter((x) => x.kind === 'clip').map((x) => x.media));
  for (const [id, data] of Object.entries(bundle.media || {})) {
    if (typeof data !== 'string' || !data.startsWith('data:')) continue;
    await putMedia(id, clips.has(id) ? fromDataUrl(data) : data);
  }
  const old = await getTrail(bundle.trail.id);
  const { lastDurationSec, lastDurationDone, gateOk, serverCheck, ...sent } = bundle.trail;
  if (!SOURCES.includes(sent.sourceTag)) delete sent.sourceTag;
  const t = { ...(old || {}), ...sent, rules: cleanRules(sent.rules) ?? old?.rules ?? null, proof: old?.proof || bundle.trail.proof, checks: mergeChecks(old?.checks, bundle.trail.checks), reports: mergeReports(old?.reports, bundle.trail.reports), feedback: mergeFeedback(old?.feedback, bundle.trail.feedback) };
  return saveTrail(t);
}

export const fileName = (t) => `trailmark-${(t.place + '-' + t.tower).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}.json`;
