// Deno entry for Supabase. The logic is in handler.js, which the tests run.
// Needs the secret GEMINI_API_KEY (set with: supabase secrets set GEMINI_API_KEY=...). Never put it in the app.
// Optional: GEMINI_BASE_URL and GEMINI_AUTH for another provider that serves the same Gemini request (see handler.js).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { serve } from '../_shared/http.js';
import { depsFromRequest } from '../_shared/store.js';
import { handler } from './handler.js';

Deno.serve(serve(handler, (req) => depsFromRequest(req, createClient, Deno.env)));
