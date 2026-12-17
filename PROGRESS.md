# Progress

**Overall: about 44%.** Last updated 18 December 2026. These numbers describe the `next` branch; `main` holds only the GPS test (tag `gps-test`). This is a simple average of the parts below, so update both together.

A part reaches 100% only after it works on a real Android phone. Passing tests on a computer counts for at most 70%.

| # | Part | Done | What is true now |
|---|---|---|---|
| 1 | Location maths | 70% | 8 tests pass with pretend GPS. Never tried with real GPS |
| 2 | Sign reading | 60% | Used for the tower sign check. Answers "Not sure" honestly on an unclear picture. ML Kit not tried on a phone |
| 3 | APK build | 100% | GitHub Actions builds trailmark.apk on every push. It installs and opens on Kunal's phone (model not recorded yet) |
| 4 | GPS test screen | 60% | Screen built: permission help, live accuracy, 5 walks with redo, saved on the phone, drawing, result, Copy result. 42 tests pass in the whole project. Copy result names the location provider. Back during a walk asks first. Clicked through in a browser with demo GPS. Not yet used outside on a phone |
| 5 | Live GPS, steps, compass | 40% | Android plugin builds in GitHub Actions. Asks for high-accuracy GPS on Android 12+. Not yet run on a phone |
| 6 | Record a trail | 55% | Screen built: names with a privacy check, wait for ±12 m, walk, stop photos, arrive, review, save. Tried in a browser with demo GPS and a fake camera. Not yet on a phone |
| 7 | Radar and follow | 55% | Heading-up radar, next turn, distance left, "You have left the path", "Show me a photo", voice in English and Hindi, demo trail. Tried with demo GPS in a browser. Compass and real GPS not tried |
| 8 | Google Maps handoff | 30% | Buttons on the trail page and when far from the gate. Not tried on a phone |
| 9 | Inside the tower: clip and photos | 50% | 5-second clip with no sound, lift photo, sign check. Clip recorded and played in a browser. Not tried on a phone |
| 10 | Second-person check | 55% | confirms() after following; own trail, demo trail and demo GPS never count. Sharing by file with checks joined. A real passing check needs two people and real GPS |
| 11 | Closed paths and reroute | 40% | Fixed-choice reports, a second nearby person confirms, expire after 24 or 72 hours. Reroute only offers another saved trail to the same tower, no new path finding |
| 12 | Sign-in and shared trails | 0% | |
| 13 | Points wallet | 0% | |
| 14 | AI clip check | 0% | |

Website: built separately by Gaurav.

## Next

1. Kunal: walk one route 5 times with the GPS test (main APK) and send the copied result
2. Kunal: try trailmark-next.apk on the phone: record a short trail, follow it, share it with a teammate who follows it
3. Change limits in `src/lib/limits.js` after real walks, and write down why
4. Parts 12, 13 and 14 need the server, which is not started

Prototype round ends 20 December 2026.

## Not tested yet

- Anything on a real phone except opening the app
- The GPS test outside, permission prompts, step counter and Copy result on a phone
- On the next build: camera, clip recording, compass on the radar, Hindi voice on the phone, Google Maps opening, sharing a file between two phones, opening a shared file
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
