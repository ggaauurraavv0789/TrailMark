// Deno entry for Supabase. The logic is in handler.js, which the tests run.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { serve } from '../_shared/http.js';
import { depsFromRequest } from '../_shared/store.js';
import { handler } from './handler.js';

Deno.serve(serve(handler, (req) => depsFromRequest(req, createClient, Deno.env)));
