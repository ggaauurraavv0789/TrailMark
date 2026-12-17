// Small helpers shared by every server function.
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
export const reply = (status, body) => ({ status, body });
export const toResponse = ({ status, body }) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/**
 * Wraps a handler(body, { userId, store, env }) for Deno.serve. The caller must be signed in.
 * makeDeps(req) returns { userId, store, env } or null when the token is not valid.
 */
export function serve(handler, makeDeps) {
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return toResponse(reply(405, { error: 'Use POST' }));
    let body; try { body = await req.json(); } catch { return toResponse(reply(400, { error: 'Send JSON' })); }
    const deps = await makeDeps(req);
    if (!deps?.userId) return toResponse(reply(401, { error: 'Sign in first' }));
    try { return toResponse(await handler(body, deps)); }
    catch (e) { console.error(e); return toResponse(reply(500, { error: 'Server error' })); }
  };
}
