# Setting up the server

The app works without a server: recording, following, file sharing and the guard screen all stay on the phone. These steps turn on Google sign-in, shared trails, server-chosen checkers, points and the AI clip check.

Keep every key in a password manager. Never paste a key into a chat, an issue, a commit or a file in this repository.

You need: a Google account, a Supabase account, a Mac with Homebrew, and this repository on the Mac.

## 1. Create the Supabase project

1. Go to supabase.com and sign up (free plan is enough to try).
2. Click **New project**. Name: `trailmark`. Region: **Mumbai** (closest to the riders). Make a database password and save it in your password manager.
3. When it is ready, open **Project Settings → General** and note the **Project ID** (a short code like `abcdxyz...`). It is not a secret.

## 2. Load the tables and server functions

In Terminal, inside this repository:

```
brew install supabase/tap/supabase
supabase login
supabase link --project-ref YOUR_PROJECT_ID
supabase db push --remote --dry-run
supabase db push --remote
supabase functions deploy
```

- `supabase login` opens the browser; you sign in there, not in Terminal.
- If any step asks for the database password, type it into Terminal only.
- `--dry-run` only lists the files that would be loaded. Check the list, then run the real one.
- `supabase db push --remote` creates the tables, access rules and the photo store from `supabase/migrations/`. Without `--remote`, newer versions of the tool look for a database on your Mac instead.
- `supabase functions deploy` uploads the eight server functions: `assign-checker`, `submit-check`, `verify-walk`, `gate-register`, `gate-verify`, `clip-check`, `report-add`, `report-answer`.

Check: in the Supabase dashboard, **Table Editor** shows `trails`, `points_ledger`, `gates` and others, and **Edge Functions** lists eight functions.

### Later changes to the tables

When a new file appears in `supabase/migrations/`, look first and load it after:

```
supabase db push --remote --dry-run
supabase db push --remote
```

Files that are already loaded are skipped. If a function changed, run `supabase functions deploy` too. An app that is newer than the tables still works: a server without the society rules column takes the trail and the app says the rules were not uploaded.

## 3. Turn on Google sign-in

1. Go to console.cloud.google.com and create a project called `trailmark`.
2. **APIs & Services → OAuth consent screen**: choose **External**, app name `TRAILMARK`, your email as support and developer contact. Leave it in **Testing** and add the Google accounts of your team as **test users**.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**. Type: **Web application**. Under **Authorised redirect URIs** add:
   `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback`
4. Google shows a **Client ID** and a **Client secret**. Do not paste them anywhere except the next step.
5. In the Supabase dashboard: **Authentication → Sign In / Providers → Google**. Turn it on and paste the Client ID and Client secret. Save.
6. In the Supabase dashboard: **Authentication → URL Configuration → Redirect URLs**, add:
   `in.teamcyprus.trailmark://login`

The app signs in through the phone's browser, so no Android client or SHA-1 is needed for this.

## 4. Add the Gemini key (AI clip check)

The clip check asks Gemini 3.8 Flash through OpenRouter, so the key is an OpenRouter key.

1. Go to openrouter.ai, sign in and add a little credit. The check does not work without credit.
2. Open **Keys → Create key**. Name: `trailmark`. Set a small credit limit on the key, so a mistake cannot cost much.
3. In the Supabase dashboard: **Edge Functions → Secrets → Add new secret**.
   Name: `GEMINI_API_KEY`. Value: the OpenRouter key. Save.
4. If you deployed the functions before this change, run `supabase functions deploy clip-check` again.

That is the only place the key lives. The app never sees it.

The clip is sent to OpenRouter, which passes it to Google. Look at openrouter.ai/settings/privacy and choose what they may keep.

Optional secrets:
- `GEMINI_PROVIDER` = `openrouter` (used when it is not set) or `google`.
- `GEMINI_MODEL` = another model name. OpenRouter names start with the company, for example `google/gemini-3.8-flash`. The model must accept video.

### Using Google directly instead

1. Go to aistudio.google.com, sign in, and click **Get API key → Create API key**.
2. Set `GEMINI_PROVIDER` = `google`, and put the Google key in `GEMINI_API_KEY`.
3. If you set `GEMINI_MODEL`, use Google's name without `google/`, for example `gemini-3.8-flash`.

These work only with `google`, and are ignored with OpenRouter:
- `GEMINI_THINKING_LEVEL` = `LOW` (the code sends `low`; some Google pages write it in capitals).
- `GEMINI_BASE_URL` = another address up to `/models`, for a provider that accepts Gemini's own `generateContent` request, for example `https://provider.example/v1beta`. If the address has the model name in the middle, write the whole address with `{model}` where the name goes. It must start with `https://`.
- `GEMINI_AUTH` = `bearer` if that provider wants the key as `Authorization: Bearer`. Leave it out for the Google style (`x-goog-api-key`).

If `GEMINI_PROVIDER` or the settings for Google are wrong, the app says the AI check settings are not valid, and the key is not sent anywhere.

Each person can ask for at most 20 clip checks a day. The answer is advice only (yes, no or not sure).

## 5. Tell the app where the server is

The app needs two values. Both are public by design (they are inside every copy of the app); the access rules protect the data.

1. In the Supabase dashboard: **Project Settings → API** (or **API Keys**). Copy the **Project URL** and the **anon public** key (it may be called the **publishable** key).
   Never use the **service_role** or **secret** key here. That one stays on the server.
2. On GitHub: the repository's **Settings → Secrets and variables → Actions → Variables → New repository variable**:
   - `SUPABASE_URL` = the Project URL
   - `SUPABASE_ANON_KEY` = the anon public key

Only the repository owner (Gaurav) can open Settings. Send him these two steps; the values are not secret, but send them by a private message anyway.

## 6. Build and try it

1. Push any change to the `main` branch, or open **Actions → the latest build of main → Re-run all jobs**.
2. Install the new `trailmark.apk` from the `TRAILMARK prototype` release.
3. Home → **Account** should now show **Sign in with Google** instead of "not set up".

A first test with two phones and two Google accounts:

1. Both sign in. On phone B, open **Account**, tick **I can check other riders' trails** and type the society under **My usual society**.
2. Phone A records a short trail in that society, opens it and taps **Upload and ask for a check**. Account on phone A shows +10 points waiting for a second person.
3. Phone B: Account → **Checks for you → Get this trail**, then follows it outside with real GPS, starting at the gate.
4. If the walk passes, phone A's 10 points are released. Phone B gets 5 points for checking either way.

## If something goes wrong

- Sign-in opens the browser but never comes back: check the redirect URL in step 3.6.
- "Not set up" still shows: the variables in step 5 were added after the build. Rebuild.
- Clip check says it is not set up yet: the `GEMINI_API_KEY` secret is missing.
- Clip check always says the AI could not be reached: look at the `clip-check` logs. `openrouter 401` means a wrong key, `openrouter 402` means no credit left, `openrouter 400` or `404` usually means a wrong model name, and a timeout means no answer within 20 seconds.
- Function errors: Supabase dashboard → **Edge Functions → (function) → Logs**.

To stop everything later: pause or delete the project in Supabase, and delete the API key at OpenRouter (or in Google AI Studio).
