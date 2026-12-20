# Progress

**Overall: about 53%.** Last updated 20 December 2026. These numbers describe the app on `main` (`trailmark.apk`). The GPS test alone is kept at the tag `gps-test`. This is a simple average of the parts below, so update both together.

A part reaches 100% only after it works on a real Android phone. Passing tests on a computer counts for at most 70%.

| # | Part | Done | What is true now |
|---|---|---|---|
| 1 | Location maths | 70% | 8 tests pass with pretend GPS. On the campus walk of 18 Dec, 90% of points were within 11 m of the path |
| 2 | Sign reading | 60% | Used for the tower sign check. Answers "Not sure" honestly on an unclear picture. ML Kit not tried on a phone |
| 3 | APK build | 100% | GitHub Actions builds three APKs on every push: 64-bit, 32-bit and both in one. The first one installs and opens on Kunal's phone (model not recorded yet) |
| 4 | GPS test screen | 60% | Screen built: permission help, live accuracy, 5 walks with redo, saved on the phone, drawing, result, Copy result. 258 tests pass in the whole project. Copy result names the location provider. Back during a walk asks first. Clicked through in a browser with demo GPS. Used on the campus on 18 Dec: 90% of points within 11 m |
| 5 | Live GPS, steps, compass | 40% | Android plugin builds in GitHub Actions. Asks for high-accuracy GPS on Android 12+. GPS and the pointer worked on a real phone on 18 Dec; step counting was not checked separately. The follow screen now uses steps to tell walking from standing, so this needs a real check |
| 6 | Record a trail | 55% | Screen built: names with a privacy check, wait for ±12 m, walk, stop photos, arrive, review, save. An unfinished walk is saved every 10 seconds and offered again if the app closes. Tried in a browser with pretend GPS and a fake camera. Demo GPS is no longer offered here, only in the GPS test. Not yet on a phone |
| 7 | Map and follow | 75% | On a real phone (18 Dec, real GPS): the pointer, voice and arrival worked. It wrongly said "You have left the path" 17 m away on the same road, so the limits are wider now and the pointer snaps to the path. New since that walk and tried only in a browser with pretend walks: full-screen street map that turns with the walking direction, quicker wrong-way warning, a way back that rejoins ahead, stop photos that open by themselves, a new offline map, a missed-turn warning, and no warnings while standing still |
| 8 | Getting to the gate: Ride mode and Google Maps | 50% | More than 150 m from the gate the follow screen offers "Ride to the gate": road route on the same map, turns by voice, a new route after a missed turn, an arrow without internet, and it switches to the trail by itself at the gate. Google Maps stays as a backup. The sample walk now starts with a short ride that is kept in the app, so it can be shown offline. Pretend rides and browser only, with mocked routes and one real answer from the route server. Not tried on a phone or a road |
| 9 | Inside the tower: clip and photos | 50% | 5-second clip with no sound, lift photo, sign check. Clip recorded and played in a browser. Not tried on a phone |
| 10 | Second-person check | 85% | Passed on real phones with real GPS: one person recorded, another followed, and the trail became Checked (18 Dec, one trail). Own trail (by phone or by account), demo trail and demo GPS never count. The path limit is now 20 m instead of 15 m, and the walker must make each turn; both tried only with pretend walks. Any other signed-in rider can now check a New trail through the server; passed on the live server with temporary users and pretend walks, not yet on phones |
| 11 | Closed paths and reroute | 55% | Fixed-choice reports, a second nearby person confirms, expire after 24 or 72 hours. "Find a way around" joins saved trails of the same society where they meet and finds the shortest way avoiding closed parts; says so when there is none. When signed in, reports and answers go through the server, which checks the person's recent GPS is near. Tested with pretend paths, a fake server and in a browser |
| 12 | Sign-in and shared trails | 35% | Supabase tables, access rules and server functions, tested against a local copy of Postgres with fake users. App screens tested with a fake server. A trail and its files are locked once a check starts. Tables and all eight functions are on the real Supabase project since 19 Dec, and they refuse anyone not signed in. Full test on the live server with 5 temporary users (58 of 58 checks passed, then deleted): only the maker and the picked checker can read a trail, its photos and clip. "Ask again" and "My uploaded trails" tried with a fake server. Google sign-in from the app not tried yet |
| 13 | Points wallet | 35% | Server locks 10 points when a trail is uploaded, releases them only after a server-chosen second person passes, and gives the checker 5. No points for a near-copy of a shared path, or for deleting and sharing a checked path again. Tested in the local database and on the live server with temporary users |
| 14 | AI clip check | 25% | Server function asks an AI model yes, no or not sure, as advice only, 20 a day per person. Which model and service is a server setting (`docs/server-setup.md`). The real model answered once on the live server, about a drawn test clip (it said no, not a real entrance). Never tried with a real tower clip |
| 15 | Arrival feedback and clip editing | 55% | Easy, Wrong gate, Path closed after arriving (one per person per day). The maker can add or replace the tower clip later. Browser only |
| 16 | Gate code | 50% | Guard screen with a 6-digit code that changes every 30 seconds; typed when recording starts and checked by the server; does not count from the maker's own gate or outside the recording time. Browser only; no guard has used it |
| 17 | Nearby Wi-Fi | 30% | Router ids scanned at the gate and tower, stored only as scrambled values per trail. Can support a check, never fails one. Android scan builds but was never run on a phone |
| 18 | 3D view | 55% | Tilted view of the society's recorded paths with plain tower blocks, offline, drag to turn. Tower size and height are not measured. Browser only |
| 19 | Society rules: notice scan, Gate Brief, night rule, gate-to-tower time | 45% | A photo of a notice board is read on the phone and its rules are shown as chips to keep or remove. Rules are spoken once at the gate in English or Hindi, after the gate message and never over a turn. From the curfew hour until 5 am an amber card says to drop at the gate. Walking time from gate to tower is shown and kept on the phone. The sample walk has rules and a Day/Night switch. Tested with typed notices, one drawn notice read by the browser's reader, and pretend walks and rides. No real notice board, no phone. Rules travel in a shared file and with an uploaded trail; on the live server this passed 7 checks with 2 temporary users, then deleted |
| 20 | Impact check-in (prototype) | 40% | Helps riders, does not replace 112. Off by default. In Ride mode it notices a hard knock with a tilt, waits 10 seconds to see if the ride goes on, then counts down 20 seconds. Without an answer it opens a help card with the rider's details and four buttons: alert family, alert store, call family, call 112. A person must tap them. Tried with 5,600 pretend rides, a fake phone side and a browser. Not on a bike or a real phone yet |
| 21 | Search, rides to any place, quick tour | 45% | Search on the home screen: saved trails without internet, places from a free OpenStreetMap search (Photon). A picked place offers its saved trail, or a ride there with the same Ride mode. Five-step tour on the first launch. Tested with a pretend search service (slow, failing, empty, offline, Hindi letters), pretend rides and a browser; the real service answered by hand only, and it finds few places from Hindi letters. Not tried on a phone or a road |

Website: built separately by Gaurav.

## Next

1. Kunal: install the final trailmark.apk and go through the sample walk with mobile data and Wi-Fi off
2. Kunal: walk one route 5 times with the GPS test and send the copied result
3. Kunal: follow the campus trail again with the new trailmark.apk: street map, walking at the road edge, turning back for 15 m, and once with mobile data off
4. Kunal: try Google sign-in and a server check on two phones. The two GitHub variables are set, so the app now has the server switched on
5. Change limits in `src/lib/limits.js` after real walks, and write down why

Prototype round ends 20 December 2026.

## Not tested yet

- Impact check-in on a real phone: the SMS app and the dialer opening with the right numbers, the loud voice and the vibration
- Impact check-in on a real bike. The sizes of bumps and falls in the pretend rides are guesses, not measurements, and some phones cannot measure a knock above 2 to 4 g
- Known limit: the impact check-in works only while TRAILMARK is on the screen in Ride mode, not while Google Maps is open
- Known limit: it misses soft falls (about 6 of 100 pretend falls), and a phone that falls off its holder starts the countdown in about half of the pretend rides
- Known limit: the impact check-in cannot send or call by itself, so a rider who is alone and cannot move gets no help from it. The app also cannot tell whether the SMS was sent
- The street map on a real phone: speed, battery, data use, and switching to the offline map when the signal drops
- The new off-path limits and the wrong-way warning on a real walk
- The walking direction from a real phone's GPS, and the route back to the path
- Dark theme in sunlight and at night, and the status bar icons on a phone. The Android start screen is now light on every phone, also when the phone or the app is dark; nobody has seen it on a phone yet
- The Hindi text: it still needs to be read through by a Hindi speaker
- Ride mode on a real road: GPS at road speed, whether voice is early enough and loud enough, whether the free route server knows the roads near Indian societies and answers when many ask, and the street nearest the gate
- The time left in Ride mode comes from the route server and knows nothing about traffic
- Reading a real notice board with the phone's own reader: small print, glass, shade, Hindi letters (the reader knows English letters only)
- The Gate Brief out loud on a phone: whether it is heard in traffic, and whether the phone reports the end of speech
- The night card always says "gate security desk", also when the notice names another place
- The moving person on the map on a real phone: smoothness, battery, and whether running shows at the right time
- The reasons shown before each permission, and Android's own questions after them. Tried in a browser with a fake phone side, with every permission refused
- The camera on a phone: permission, photo, 5-second clip and the sign reader
- The 64-bit and 32-bit APKs on real phones
- Continuing an unfinished walk after a real phone closes the app
- The step counter while following: how fast steps arrive on a real phone, and with the phone in a pocket or a holder
- The missed-turn warning on a real walk
- Known problem: in weak GPS, walking 15 m to the side gives a false "left the path" in about 1 of 20 pretend walks on the hostel trail, but still about 1 of 5 on a made-up trail with six turns
- Known problem: a phone with no step counter that also reports no speed still gave a false wrong-way warning in up to 4 of 300 pretend 5-minute stands in weak GPS
- Known problem: a phone that gives no walking direction notices a missed turn after about 23 m in weak GPS, not 20 m
- On a scooter slower than 2.2 m/s (8 km/h) there are no steps, so no warnings are given until it goes faster
- Google sign-in from the app, and uploads, checks and reports sent from a phone (the live server itself passed with temporary users and pretend walks)
- AI clip check with a real tower clip
- Google sign-in coming back to the app, the Wi-Fi scan, the guard screen staying awake
- On a phone: camera, clip recording, Hindi voice on the phone, Google Maps opening, sharing a file between two phones, opening a shared file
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
| 18 Dec | Limits file, saved trails, home, record, radar and follow, voice, tower clip and sign check, file sharing and second-person check, path reports. Browser and demo GPS only |
| 18 Dec | Arrival feedback, clip editing, rerouting over saved paths, gate code, Supabase server with tests, AI clip check, Wi-Fi as a soft signal, 3D view. Browser, demo GPS and fake server only |
| 18 Dec | Fixes: trails and files locked once a check starts, stricter gate code, no points for copied paths or re-uploads, reports through the server with a nearby check, settable address for the AI model. Tested with a local database and fake keys only |
| 18 Dec | Light redesign (theme, logo, splash animation, home screen, app icon). Browser only |
| 19 Dec | After the campus walk: wider off-path and arrival limits, pointer snaps to the path, wrong-way warning, street map (MapLibre, OpenFreeMap) with the radar as offline fallback. Second-person path limit 15 to 20 m, and each turn must be made. Clip check goes through a model service, with a 20 second limit. Tables and functions loaded into the real Supabase project and tested there with temporary users |
| 19 Dec | Arrow follows the walking direction, quicker wrong-way warning, rejoin ahead with a walking route, full-screen follow map with automatic stop photos. Then dark theme, dark street map, new offline map, side menu (theme, language, sample walk, About) and Hindi for the whole app. Pretend walks and browser only |
| 19 Dec | Steps tell walking from standing, missed-turn warning, fewer false off-path warnings in weak GPS, start screen in the theme's colour, demo GPS removed from Record, About says when the position is sent out. Pretend walks and browser only |
| 20 Dec | Ride mode to the gate with turn-by-turn road directions, switching to the trail at the gate. Step counting is asked for, with a reason, when walking starts. Pretend rides and browser only |
| 20 Dec | The map shows a scooter rider, or a person who stands, walks or runs, in a round marker with a direction beam. Pretend walks and browser only |
| 20 Dec | Rules from a notice board as chips, Gate Brief by voice at the gate, night rule card, gate-to-tower timer, rules and a Day/Night switch on the sample walk. Drawn notice, pretend walks and browser only |
| 20 Dec | Impact check-in (prototype) for Ride mode: crash logic, 20 second countdown, SMS and call to family and store, help card, setup and two tests in the menu. Pretend rides, a fake phone side and browser only |
| 20 Dec | Polish: the sample walk shows ride, gate, rules, night card, trail, photo and arrival offline. Every permission has a reason first and can be refused. Hindi made consistent. Buttons no longer cover the night card on small phones. The Account screen made two sign-in clients at once, now one. APK without emulator processors. Browser only |
| 20 Dec | Final release: the whole app moved to `main` as trailmark.apk. The opening animation plays in full on the first launch and for 1.5 seconds after that. Browser only |
| 20 Dec | Uploaded trails are private to the maker and the checker, a maker can never check their own trail from another phone with the same account, unfinished walks are kept, Ask again and My uploaded trails. Three APKs. Live server test passed; app side in a browser only |
| 20 Dec | Search for places and trails, rides to any place, map credits behind a small i button, quick tour, press feedback and short transitions, saves written to the disk at once (a sudden power cut lost later saves on an emulator; the fix itself was not tested with a power cut). Browser only |
| 20 Dec | The phone's Back button had done nothing in the app since 18 Dec: the plugin used for sign-in took every press. Fixed, and Back now also closes an open camera first. Tried on an Android 14 emulator, not on a phone |
| 20 Dec | Play Protect blocked the install on real phones, so the SMS and call permissions are gone. After a possible crash the app now prepares the SMS and the call, and a person presses send and call. Not tried on a phone yet |
| 20 Dec | Help card first after a possible crash, with one button for each number. Nothing opens by itself |
| 20 Dec | Any other signed-in rider can check a New trail, with limits against farming points. Live server test with 6 temporary users: 19 of 19. Walks without internet wait on the phone. Not tried on phones |
| 20 Dec | A label for who recorded a trail (rider, store, gate guard), and "Guard-verified gate" when the server confirmed the guard's code. Browser only |
| 20 Dec | Full splash on every start, light by default on every phone, search only in India with nearby places first, saved places and picking a place on the map. Browser only |
