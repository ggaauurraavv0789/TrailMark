# Progress

**Overall: about 21%.** Last updated 17 December 2026. This is a simple average of the parts below, so update both together.

A part reaches 100% only after it works on a real Android phone. Passing tests on a computer counts for at most 70%.

| # | Part | Done | What is true now |
|---|---|---|---|
| 1 | Location maths | 70% | 8 tests pass with pretend GPS. Never tried with real GPS |
| 2 | Sign reading | 60% | Worked in a browser earlier. ML Kit not tried on a phone |
| 3 | APK build | 100% | GitHub Actions builds trailmark.apk on every push. It installs and opens on Kunal's phone (model not recorded yet) |
| 4 | GPS test screen | 10% | Comparison maths ready, no screen |
| 5 | Live GPS, steps, compass | 0% | |
| 6 | Record a trail | 10% | Cleaning and checks ready, no screen |
| 7 | Radar and follow | 15% | Guide maths ready, no screen |
| 8 | Google Maps handoff | 0% | |
| 9 | Inside the tower: clip and photos | 5% | Camera component exists |
| 10 | Second-person check | 25% | Maths ready, no screen |
| 11 | Closed paths and reroute | 0% | An older photo-based version exists outside this repository |
| 12 | Sign-in and shared trails | 0% | |
| 13 | Points wallet | 0% | |
| 14 | AI clip check | 0% | |

Website: built separately by Gaurav.

## Next

1. Parts 5 and 4, then walk one route 5 times
2. Parts 6, 7 and 8
3. Parts 9 and 10
4. Parts 12, 11, 13 and 14, as time allows

Prototype round ends 20 December 2026.

## Not tested yet

- Anything on a real phone except opening the app
- GPS beside tall towers
- Hindi voice
- Signs in poor light
- A real rider using the app

## Log

| Date | Change |
|---|---|
| 17 Dec | New start: location maths with tests, emerald icon, build moved to Node 24, Android project regenerated to match Capacitor 9 (Android 8 and newer) |
| 17 Dec | First APK built by GitHub Actions and opened on Kunal's phone |
