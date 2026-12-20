// Data access for server functions, using the service role (bypasses row rules, so every handler checks who may do what).
export function makeStore(admin) {
  const one = async (q) => { const { data, error } = await q; if (error) throw error; return data; };
  return {
    trail: (id) => one(admin.from('trails').select('*').eq('id', id).maybeSingle()),
    assignment: (id) => one(admin.from('check_assignments').select('*').eq('id', id).maybeSingle()),
    /** Was this person picked to check the trail? Same rule as is_checker_of() in the database. */
    isChecker: async (trailId, userId) => (await one(admin.from('check_assignments').select('id').eq('trail_id', trailId).eq('checker', userId).neq('state', 'expired').limit(1))).length > 0,
    pickChecker: async (trailId, pay = true) => one(admin.rpc('pick_checker', { p_trail: trailId, p_pay: pay })),
    /** Paths starting near this trail's start: other trails shared before it, and every path that ever passed a check. */
    pathsNear: async (t, box = 0.002) => {
      const near = (q) => q.gte('start_lat', t.start_lat - box).lte('start_lat', t.start_lat + box).gte('start_lng', t.start_lng - box).lte('start_lng', t.start_lng + box);
      const shared = await one(near(admin.from('trails').select('id, line').neq('id', t.id).lt('created_at', t.created_at)));
      const checked = await one(near(admin.from('checked_paths').select('trail_id, line')));
      return [...shared, ...checked];
    },
    recordCheck: (id, ok, result) => one(admin.rpc('record_check', { p_assignment: id, p_ok: ok, p_result: result })),
    /** 'yes', or why this person's walk cannot count on this trail now. */
    verifyState: (trailId, userId, phone) => one(admin.rpc('verify_state', { p_trail: trailId, p_user: userId, p_phone: phone })),
    recordVerification: (trailId, userId, phone, pay, result) => one(admin.rpc('record_verification', { p_trail: trailId, p_user: userId, p_phone: phone, p_pay: pay, p_result: result })),
    expireChecks: () => one(admin.rpc('expire_checks')),
    gatesFor: (place, gate) => one(admin.from('gates').select('id, owner, place, gate, secret').ilike('place', place).ilike('gate', gate)),
    insertGate: (g) => one(admin.from('gates').insert(g).select('id').single()),
    setGateResult: (trailId, ok) => one(admin.rpc('set_gate_result', { p_trail: trailId, p_ok: ok })),
    countClipChecks: async (userId, sinceMs) => { const { count, error } = await admin.from('clip_checks').select('id', { count: 'exact', head: true }).eq('asked_by', userId).gte('created_at', new Date(sinceMs).toISOString()); if (error) throw error; return count ?? 0; },
    insertClipCheck: (row) => one(admin.from('clip_checks').insert(row).select('id').single()),
    report: (id) => one(admin.from('reports').select('*').eq('id', id).maybeSingle()),
    countReports: async (userId, sinceMs) => { const { count, error } = await admin.from('reports').select('id', { count: 'exact', head: true }).eq('by', userId).gte('created_at', new Date(sinceMs).toISOString()); if (error) throw error; return count ?? 0; },
    insertReport: (row) => one(admin.from('reports').insert(row).select('id').single()),
    answersFor: (reportId) => one(admin.from('report_answers').select('by, yes, at').eq('report_id', reportId)),
    saveAnswer: (row) => one(admin.from('report_answers').upsert(row, { onConflict: 'report_id,by' }).select('report_id').single()),
    download: async (bucket, path) => { const { data, error } = await admin.storage.from(bucket).download(path); if (error) throw error; return data; },
  };
}

/** Builds deps for serve(): checks the rider's token and returns their id plus a service-role store. */
export async function depsFromRequest(req, createClient, env) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const admin = createClient(env.get('SUPABASE_URL'), env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;
  return { userId: data.user.id, store: makeStore(admin), env };
}
