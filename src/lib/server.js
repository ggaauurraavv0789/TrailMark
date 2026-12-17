// The TRAILMARK server (Supabase). Off until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set at build time.
// The anon key is the public one Supabase makes for apps; the row rules in supabase/migrations protect the data.
// Secret keys (service role, Gemini) live only on the server. File sharing works with or without the server.
import { Capacitor } from '@capacitor/core';
import { getMedia, putMedia, saveTrail, me } from './trails.js';

const URL_ = import.meta.env?.VITE_SUPABASE_URL, KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY;
export const serverReady = Boolean(URL_ && KEY);
export const REDIRECT = 'in.teamcyprus.trailmark://login';
const native = Capacitor.isNativePlatform();
let client = null;

export async function sb() {
  if (!serverReady) throw new Error('The server is not set up yet');
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(URL_, KEY, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: !native } });
    if (native) {
      const { App } = await import('@capacitor/app');
      App.addListener('appUrlOpen', async ({ url }) => {
        if (!url.startsWith(REDIRECT)) return;
        const code = new URL(url.replace(REDIRECT, 'https://x/login')).searchParams.get('code');
        if (code) await client.auth.exchangeCodeForSession(code);
      });
    }
  }
  return client;
}
const must = ({ data, error }) => { if (error) throw error; return data; };

export async function user() { if (!serverReady) return null; const { data } = await (await sb()).auth.getUser(); return data?.user ?? null; }
export async function onUser(cb) { if (!serverReady) return () => {}; const { data } = (await sb()).auth.onAuthStateChange((_e, s) => cb(s?.user ?? null)); return () => data.subscription.unsubscribe(); }

/** Google sign-in. On the phone it opens the browser and comes back through in.teamcyprus.trailmark://login. */
export async function signIn() {
  const c = await sb();
  const data = must(await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: native ? REDIRECT : location.origin + location.pathname, skipBrowserRedirect: native } }));
  if (native) location.assign(data.url);
}
export const signOut = async () => (await sb()).auth.signOut();

export async function profile() {
  const c = await sb(), u = await user(); if (!u) return null;
  const p = must(await c.from('profiles').select('*').eq('id', u.id).maybeSingle());
  return p || must(await c.from('profiles').insert({ id: u.id }).select('*').single());
}
export async function saveProfile(changes) {
  const c = await sb(), u = await user();
  return must(await c.from('profiles').update(changes).eq('id', u.id).select('*').single());
}
export async function points() { return must(await (await sb()).from('my_points').select('*').single()); }

const toBlob = async (v) => (typeof v === 'string' ? (await fetch(v)).blob() : v);

/** Uploads a trail you made, its photos and clip, then asks the server to check the gate code and pick a checker. */
export async function uploadTrail(t) {
  const c = await sb(), u = await user(); if (!u) throw new Error('Sign in first');
  const row = { id: t.id, place: t.place, gate: t.gate, tower: t.tower, line: t.line, stops: t.stops || [], inside: t.inside || [],
    proof: t.proof ? { gate: t.proof.gate ?? null, startedAt: t.proof.startedAt, endedAt: t.proof.endedAt, steps: t.proof.steps, secs: t.proof.secs, checks: t.proof.checks, wifi: t.wifi ?? null } : null };
  const existing = must(await c.from('trails').select('id, owner, status').eq('id', t.id).maybeSingle());
  if (existing && existing.owner !== u.id) throw new Error('Someone else already shared this trail');
  if (existing && existing.status !== 'new') throw new Error('This trail is being checked or is checked, so it cannot be changed. To change it, share a new trail.');
  if (existing) must(await c.from('trails').update({ place: row.place, gate: row.gate, tower: row.tower, stops: row.stops, inside: row.inside }).eq('id', t.id));
  else must(await c.from('trails').insert(row));
  for (const id of [...row.stops.map((s) => s.photo), ...row.inside.map((x) => x.media)].filter(Boolean)) {
    const data = await getMedia(id); if (!data) continue;
    must(await c.storage.from('trail-media').upload(`${t.id}/${id}`, await toBlob(data), { upsert: true }));
  }
  if (t.proof?.gate?.code) await c.functions.invoke('gate-verify', { body: { trail_id: t.id } }).catch(() => {});
  return must(await c.functions.invoke('assign-checker', { body: { trail_id: t.id } }));
}

/** Checks the server gave you: open assignments with their trails. */
export async function myChecks() {
  const c = await sb(), u = await user(); if (!u) return [];
  return must(await c.from('check_assignments').select('id, state, expires_at, trail:trails(*)').eq('checker', u.id).eq('state', 'open'));
}

/** Saves a server trail on this phone so it can be followed offline. */
export async function downloadTrail(row, assignmentId = null) {
  const c = await sb(), u = await user();
  for (const s of row.stops || []) if (s.photo) await getOrFetch(c, row.id, s.photo, false);
  for (const x of row.inside || []) if (x.media) await getOrFetch(c, row.id, x.media, x.kind === 'clip');
  const t = { id: row.id, place: row.place, gate: row.gate, tower: row.tower, line: row.line, stops: row.stops, inside: row.inside,
    createdBy: row.owner === u?.id ? await me() : row.owner, createdAt: Date.parse(row.created_at) || Date.now(), checks: [], wifi: row.proof?.wifi ?? null, fromServer: true, checkAssignment: assignmentId };
  return saveTrail(t);
}
async function getOrFetch(c, trailId, id, isClip) {
  if (await getMedia(id)) return;
  const blob = must(await c.storage.from('trail-media').download(`${trailId}/${id}`));
  await putMedia(id, isClip ? blob : await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }));
}

/** Sends the walk for a check the server gave you. The server decides the result. */
export async function submitCheck(assignmentId, raw, steps, wifi = null) {
  return must(await (await sb()).functions.invoke('submit-check', { body: { assignment_id: assignmentId, raw, steps, wifi } }));
}

/** Registers a gate on the server; returns the secret for the guard screen. */
export async function registerGate(place, gate) {
  return must(await (await sb()).functions.invoke('gate-register', { body: { place, gate } }));
}

/** Gemini looks at the tower clip on the server. Advice only: yes, no or not_sure. */
export async function clipCheck(trailId) {
  return must(await (await sb()).functions.invoke('clip-check', { body: { trail_id: trailId } }));
}
