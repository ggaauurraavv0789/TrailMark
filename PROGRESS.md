# Progress

**Overall: about 51%.** Last updated 18 December 2026. These numbers describe the `full` branch (app "TRAILMARK full", `trailmark-full.apk`). `main` holds only the GPS test (tag `gps-test`); `next` holds parts 1 to 11 without the server. This is a simple average of the parts below, so update both together.

A part reaches 100% only after it works on a real Android phone. Passing tests on a computer counts for at most 70%.

| # | Part | Done | What is true now |
|---|---|---|---|
| 1 | Location maths | 70% | 8 tests pass with pretend GPS. Never tried with real GPS |
| 2 | Sign reading | 60% | Used for the tower sign check. Answers "Not sure" honestly on an unclear picture. ML Kit not tried on a phone |
| 3 | APK build | 100% | GitHub Actions builds trailmark.apk on every push. It installs and opens on Kunal's phone (model not recorded yet) |
| 4 | GPS test screen | 60% | Screen built: permission help, live accuracy, 5 walks with redo, saved on the phone, drawing, result, Copy result. 111 tests pass in the whole project. Copy result names the location provider. Back during a walk asks first. Clicked through in a browser with demo GPS. Not yet used outside on a phone |
| 5 | Live GPS, steps, compass | 40% | Android plugin builds in GitHub Actions. Asks for high-accuracy GPS on Android 12+. Not yet run on a phone |
| 6 | Record a trail | 55% | Screen built: names with a privacy check, wait for ±12 m, walk, stop photos, arrive, review, save. Tried in a browser with demo GPS and a fake camera. Not yet on a phone |
| 7 | Radar and follow | 55% | Heading-up radar, next turn, distance left, "You have left the path", "Show me a photo", voice in English and Hindi, demo trail. Tried with demo GPS in a browser. Compass and real GPS not tried |
| 8 | Google Maps handoff | 30% | Buttons on the trail page and when far from the gate. Not tried on a phone |
| 9 | Inside the tower: clip and photos | 50% | 5-second clip with no sound, lift photo, sign check. Clip recorded and played in a browser. Not tried on a phone |
| 10 | Second-person check | 55% | confirms() after following; own trail, demo trail and demo GPS never count. Sharing by file with checks joined. A real passing check needs two people and real GPS |
| 11 | Closed paths and reroute | 55% | Fixed-choice reports, a second nearby person confirms, expire after 24 or 72 hours. "Find a way around" joins saved trails of the same society where they meet and finds the shortest way avoiding closed parts; says so when there is none. When signed in, reports and answers go through the server, which checks the person's recent GPS is near. Tested with pretend paths, a fake server and in a browser |
| 12 | Sign-in and shared trails | 35% | Supabase tables, access rules and server functions, tested against a local copy of Postgres with fake users. App screens tested with a fake server. A trail and its files are locked once a check starts. Never run against a real Supabase project; Google sign-in never tried |
| 13 | Points wallet | 35% | Server locks 10 points when a trail is uploaded, releases them only after a server-chosen second person passes, and gives the checker 5. No points for a near-copy of a shared path, or for deleting and sharing a checked path again. Tested in the local database only |
| 14 | AI clip check | 25% | Server function asks Gemini 3.8 Flash (low thinking) yes, no or not sure, as advice only, 20 a day per person. The address and key style can be changed for another provider. Tested with a fake key and fake answers. Never called the real model |
| 15 | Arrival feedback and clip editing | 55% | Easy, Wrong gate, Path closed after arriving (one per person per day). The maker can add or replace the tower clip later. Browser only |
| 16 | Gate code | 50% | Guard screen with a 6-digit code that changes every 30 seconds; typed when recording starts and checked by the server; does not count from the maker's own gate or outside the recording time. Browser only; no guard has used it |
| 17 | Nearby Wi-Fi | 30% | Router ids scanned at the gate and tower, stored only as scrambled values per trail. Can support a check, never fails one. Android scan builds but was never run on a phone |
| 18 | 3D view | 55% | Tilted view of the society's recorded paths with plain tower blocks, offline, drag to turn. Tower size and height are not measured. Browser only |

Website: built separately by Gaurav.

## Next

1. Kunal: walk one route 5 times with the GPS test (main APK) and send the copied result
2. Kunal: try trailmark-full.apk on the phone: record a short trail, follow it, share it with a teammate who follows it
3. Kunal: create the Supabase project and keys with `docs/server-setup.md`, then try sign-in and a server check on two phones
4. Change limits in `src/lib/limits.js` after real walks, and write down why

Prototype round ends 20 December 2026.

## Not tested yet

- Anything on a real phone except opening the app
- The GPS test outside, permission prompts, step counter and Copy result on a phone
- Everything on the server: no real Supabase project or Gemini key exists yet
- Google sign-in coming back to the app, the Wi-Fi scan, the guard screen staying awake
- On the next and full builds: camera, clip recording, compass on the radar, Hindi voice on the phone, Google Maps opening, sharing a file between two phones, opening a shared file
- GPS beside tall towers
- Hindi voice
- Signs in poor light
- A real rider using the app

## Log

| Date | Change |
|---|---|
| 17 Dec | New start: location maths with tests, emerald icon, build moved to Node 24, Android project regenerated to match Capacitor 9 (Android 8 and newer) |
| 17 Dec | First APK built by GitHub Actions and opened on Kunal's phone |
| 17 Dec | GPS test screen and Android plugin for live GPS, steps and compass. Tried in a browser with demo GPS only |
| 17 Dec | High-accuracy GPS request on Android 12+, provider in Copy result, phone Back button asks before leaving a walk |
| 18 Dec | next branch: limits file, saved trails, home, record, radar and follow, voice, tower clip and sign check, file sharing and second-person check, path reports. Browser and demo GPS only |
| 18 Dec | full branch: arrival feedback, clip editing, rerouting over saved paths, gate code, Supabase server with tests, AI clip check, Wi-Fi as a soft signal, 3D view. Browser, demo GPS and fake server only |
| 18 Dec | full branch fixes: trails and files locked once a check starts, stricter gate code, no points for copied paths or re-uploads, reports through the server with a nearby check, settable Gemini address. Tested with a local database and fake keys only |
| 18 Dec | full branch: light redesign (theme, logo, splash animation, home screen, app icon). Browser only |
