# Progress

**Overall: about 29%.** Last updated 17 December 2026. This is a simple average of the parts below, so update both together.

A part reaches 100% only after it works on a real Android phone. Passing tests on a computer counts for at most 70%.

| # | Part | Done | What is true now |
|---|---|---|---|
| 1 | Location maths | 70% | 8 tests pass with pretend GPS. Never tried with real GPS |
| 2 | Sign reading | 60% | Worked in a browser earlier. ML Kit not tried on a phone |
| 3 | APK build | 100% | GitHub Actions builds trailmark.apk on every push. It installs and opens on Kunal's phone (model not recorded yet) |
| 4 | GPS test screen | 60% | Screen built: permission help, live accuracy, 5 walks with redo, saved on the phone, drawing, result, Copy result. 14 tests pass. Copy result names the location provider. Back during a walk asks first. Clicked through in a browser with demo GPS. Not yet used outside on a phone |
| 5 | Live GPS, steps, compass | 40% | Android plugin builds in GitHub Actions. Asks for high-accuracy GPS on Android 12+. Not yet run on a phone |
| 6 | Record a trail | 10% | Cleaning and checks ready, no screen |
| 7 | Radar and follow | 15% | Guide maths ready, no screen |
| 8 | Google Maps handoff | 15% | Plugin can open Google Maps in two-wheeler mode. No screen uses it yet |
| 9 | Inside the tower: clip and photos | 5% | Camera component exists |
| 10 | Second-person check | 25% | Maths ready, no screen |
| 11 | Closed paths and reroute | 0% | An older photo-based version exists outside this repository |
| 12 | Sign-in and shared trails | 0% | |
| 13 | Points wallet | 0% | |
| 14 | AI clip check | 0% | |

Website: built separately by Gaurav.

## Next

1. Walk one route 5 times on Kunal's phone with the GPS test and record the result here
2. Parts 6, 7 and 8
3. Parts 9 and 10
4. Parts 12, 11, 13 and 14, as time allows

Prototype round ends 20 December 2026.

## Not tested yet

- Anything on a real phone except opening the app
- The GPS test outside, permission prompts, step counter and Copy result on a phone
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
