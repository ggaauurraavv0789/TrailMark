// The TRAILMARK server (Supabase). Off until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set at build time.
// The anon key is the public one Supabase makes for apps; the row rules in supabase/migrations protect the data.
// Secret keys (service role, AI model) live only on the server. File sharing works with or without the server.
import { Capacitor } from '@capacitor/core';
import { getMedia, putMedia, saveTrail, getTrail, me, account, setAccount } from './trails.js';
import { mergeReports } from './reports.js';
import { LIMITS } from './limits.js';
import { cleanRules } from './rules.js';

const URL_ = import.meta.env?.VITE_SUPABASE_URL, KEY = import.meta.env?.VITE_SUPABASE_ANON_KEY;
export const serverReady = Boolean(URL_ && KEY);
export const REDIRECT = 'in.teamcyprus.trailmark://login';
const native = Capacitor.isNativePlatform();
let client = null;   // a promise, so two callers at the same moment share one client and one sign-in listener

export async function sb() {
  if (!serverReady) throw new Error('The server is not set up yet');
  client ||= connect().catch((e) => { client = null; throw e; });
  return client;
}
async function connect() {
  const { createClient } = await import('@supabase/supabase-js');
  const c = createClient(URL_, KEY, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: !native } });
  // Only a real sign-out forgets the account: without internet the session can look empty for a while.
  c.auth.onAuthStateChange((event, s) => { if (s?.user) setAccount(s.user.id); else if (event === 'SIGNED_OUT') setAccount(null); });
  if (native) {
    const { App } = await import('@capacitor/app');
    App.addListener('appUrlOpen', async ({ url }) => {
      if (!url.startsWith(REDIRECT)) return;
      const code = new URL(url.replace(REDIRECT, 'https://x/login')).searchParams.get('code');
      if (code) await c.auth.exchangeCodeForSession(code);
    });
  }
  return c;
}
const must = ({ data, error }) => { if (error) throw error; return data; };
/** Calls a server function. On an error, throws with the server's own message (for example "Go within 25 m"). */
async function call(name, body) {
  const { data, error } = await (await sb()).functions.invoke(name, { body });
  if (!error) return data;
  let msg = error.message; try { msg = (await error.context?.json?.())?.error || msg; } catch { /* keep the plain message */ }
  throw new Error(msg);
}

/** Is this trail shared on the server, and is someone signed in? Then reports go through the server. */
export async function reportsOnline(t) { return serverReady && !!(t?.onServer || t?.fromServer) && !t?.demo && !!(await user()); }
const lastFixes = (fixes = []) => fixes.slice(-LIMITS.nearKeep).map(({ lat, lng, acc, t, mock }) => ({ lat, lng, acc, t, mock: !!mock }));

/** Sends a report with the last GPS readings. The server checks the rider is on the path and works out the place. */
export const sendReport = (trailId, r, fixes) => call('report-add', { trail_id: trailId, id: r.id, kind: r.kind, what: r.what, at_m: r.at, fixes: lastFixes(fixes) });
/** Says a report is still there (yes) or gone. The server checks the rider is near the place now. */
export const sendAnswer = (reportId, yes, fixes) => call('report-answer', { report_id: reportId, yes, fixes: lastFixes(fixes) });

/** Reports on a shared trail, in the app's form. Your own reports and answers carry this phone's id, like local ones. */
export async function serverReports(trailId) {
  const c = await sb(), u = await user(), mine = await me();
  const rows = must(await c.from('reports').select('id, kind, what, at_m, pos, by, created_at, report_answers(by, yes, at)').eq('trail_id', trailId));
  const who = (id) => (id === u?.id ? mine : id), ms = (x) => new Date(x).getTime();
  const answers = (r, yes) => (r.report_answers || []).filter((a) => a.yes === yes).map((a) => ({ by: who(a.by), at: ms(a.at) }));
  return rows.map((r) => ({ id: r.id, kind: r.kind, what: r.what, at: r.at_m, pos: r.pos, by: who(r.by), createdAt: ms(r.created_at), confirms: answers(r, true), clears: answers(r, false), pretend: false, server: true }));
}
/** Joins the server's reports into the trail on this phone, so they work offline and travel in shared files. */
export async function pullReports(t) {
  const next = { ...t, reports: mergeReports(t.reports, await serverReports(t.id)) };
  await saveTrail(next); return next;
}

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
  const row = { id: t.id, place: t.place, gate: t.gate, tower: t.tower, line: t.line, stops: t.stops || [], inside: t.inside || [], rules: cleanRules(t.rules),
    source_tag: t.sourceTag || 'rider', maker_phone: await phoneMark(t.id),
    proof: t.proof ? { gate: t.proof.gate ?? null, startedAt: t.proof.startedAt, endedAt: t.proof.endedAt, steps: t.proof.steps, secs: t.proof.secs, checks: t.proof.checks, wifi: t.wifi ?? null } : null };
  const existing = must(await c.from('trails').select('id, owner, status').eq('id', t.id).maybeSingle());
  if (existing && existing.owner !== u.id) throw new Error('Someone else already shared this trail');
  if (existing && existing.status !== 'new') throw new Error('This trail is being checked or is checked, so it cannot be changed. To change it, share a new trail.');
  const send = ({ id, line, proof, ...change }) => (existing ? c.from('trails').update(change).eq('id', t.id) : c.from('trails').insert({ id, line, proof, ...change }));
  // A server without one of the newer columns (PGRST204) still takes the trail, and the rider is told when the rules stayed here.
  let sent = await send(row), rest = row, noRules = false;
  for (let gone; (gone = sent.error?.code === 'PGRST204' && ['rules', 'source_tag', 'maker_phone'].find((k) => k in rest && sent.error.message.includes(`'${k}'`)));) {
    const { [gone]: _, ...less } = rest; rest = less; noRules ||= gone === 'rules'; sent = await send(rest);
  }
  if (sent.error?.code === '23505') throw new Error('Someone else already shared this trail');   // the server does not show us other people's trails
  must(sent);
  for (const id of [...row.stops.map((s) => s.photo), ...row.inside.map((x) => x.media)].filter(Boolean)) {
    const data = await getMedia(id); if (!data) continue;
    must(await c.storage.from('trail-media').upload(`${t.id}/${id}`, await toBlob(data), { upsert: true }));
  }
  if (t.proof?.gate?.code) await c.functions.invoke('gate-verify', { body: { trail_id: t.id } }).catch(() => {});
  const r = must(await c.functions.invoke('assign-checker', { body: { trail_id: t.id } }));
  return noRules && row.rules ? { ...r, rulesLeft: true } : r;
}

/** A mark of this phone for one trail. It cannot be turned back into the phone's id or matched between trails. */
export async function phoneMark(trailId) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${await me()}:${trailId}`));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** Would a good walk by this person on this phone check the trail? Asked when following starts. Not sure means no. */
export async function canVerify(t) {
  if (!serverReady || t?.demo || !(await account())) return false;
  const { data } = await (await sb()).rpc('can_verify', { p_trail: t.id, p_phone: await phoneMark(t.id) });
  return data === 'yes';
}
/**
 * Sends a walk of a new trail by someone who is not the maker. The server runs every check again and decides.
 * Returns { ok, points, cover }, { reason, error } when it may not count, or { offline: true } when no answer came.
 */
export async function verifyWalk(trailId, { raw, steps, wifi }, wait = 20000) {
  if (navigator.onLine === false) return { offline: true };
  try {
    const sent = (await sb()).functions.invoke('verify-walk', { body: { trail_id: trailId, raw, steps, wifi, phone: await phoneMark(trailId) } });
    const { data, error } = await Promise.race([sent, new Promise((done) => { setTimeout(() => done({ error: {} }), wait); })]);
    if (!error) return data;
    const status = error.context?.status; if (status === 404) return { reason: 'missing' };      // a server without this function
    if (!(status >= 400 && status < 500) || status === 401) return { offline: true };
    const why = await error.context.json().catch(() => ({})); return { reason: why.reason || 'refused', error: why.error || error.message };
  } catch { return { offline: true }; }
}

/** Asks the server again for a second person, when nobody was free or the last check failed or ran out of time. */
export const askChecker = (trailId) => call('assign-checker', { trail_id: trailId });

/** How the check of a trail you uploaded stands: { status: 'new' (nobody has it), 'checking' or 'checked', gateOk: the guard's code was right }. Null when it is not yours or not there. */
export async function trailStatus(trailId) {
  const c = await sb(), u = await user(); if (!u) return null;
  const t = must(await c.from('trails').select('owner, status, gate_code_ok, check_assignments(state, expires_at)').eq('id', trailId).eq('owner', u.id).maybeSingle());
  if (!t) return null;
  const late = (t.check_assignments || []).some((a) => a.state === 'open' && new Date(a.expires_at) < new Date());
  return { status: t.status === 'checking' && late ? 'new' : t.status, gateOk: t.gate_code_ok === true };
}

/** Trails you uploaded, newest first, without their paths. */
export async function myTrails() {
  const c = await sb(), u = await user(); if (!u) return [];
  return must(await c.from('trails').select('id, place, gate, tower, status, created_at').eq('owner', u.id).order('created_at', { ascending: false }));
}
/** Copies one of your uploaded trails to this phone. A copy already here is left alone. */
export async function downloadMine(id) {
  const here = await getTrail(id); if (here) return here;
  const c = await sb(), u = await user(); if (!u) throw new Error('Sign in first');
  const row = must(await c.from('trails').select('*').eq('id', id).eq('owner', u.id).maybeSingle());
  if (!row) throw new Error('Trail not found');
  return downloadTrail(row);
}

/** Checks the server gave you: open assignments with their trails. */
export async function myChecks() {
  const c = await sb(), u = await user(); if (!u) return [];
  return must(await c.from('check_assignments').select('id, state, expires_at, trail:trails(*)').eq('checker', u.id).eq('state', 'open')).filter((a) => a.trail);
}

/** Saves a server trail on this phone so it can be followed offline. */
export async function downloadTrail(row, assignmentId = null) {
  const c = await sb(), u = await user();
  for (const s of row.stops || []) if (s.photo) await getOrFetch(c, row.id, s.photo, false);
  for (const x of row.inside || []) if (x.media) await getOrFetch(c, row.id, x.media, x.kind === 'clip');
  const t = { id: row.id, place: row.place, gate: row.gate, tower: row.tower, line: row.line, stops: row.stops, inside: row.inside, rules: cleanRules(row.rules), sourceTag: row.source_tag ?? undefined, gateOk: row.gate_code_ok === true,
    createdBy: row.owner === u?.id ? await me() : row.owner, makerAccount: row.owner, ...(row.owner === u?.id && { onServer: true, serverStatus: row.status }), createdAt: Date.parse(row.created_at) || Date.now(), checks: [], wifi: row.proof?.wifi ?? null, fromServer: true, checkAssignment: assignmentId };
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

/** An AI model looks at the tower clip on the server. Advice only: yes, no or not_sure. */
export async function clipCheck(trailId) {
  return must(await (await sb()).functions.invoke('clip-check', { body: { trail_id: trailId } }));
}
