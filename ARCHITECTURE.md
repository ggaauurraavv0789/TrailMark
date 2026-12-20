# Architecture

Update this file whenever a part is added, removed or works differently. "Planned" means no code exists yet.

## The journey

1. **Share the address.** The rider sends a drop location to TRAILMARK.
2. **Ride to the gate.** Road directions inside the app, or Google Maps in two-wheeler mode.
3. **Follow the map.** Inside the society, a live pointer moves along the saved path on a street map, or on a plain drawing of the path when there is no internet.
4. **Reach the tower.** GPS is weak inside, so the map stops and a 5-second clip and photos show the entrance and lift.
5. **Give feedback.** One tap: Easy, Wrong gate or Path closed.

## Parts

| Part | Where | State |
|---|---|---|
| Every distance, speed and time limit | `src/lib/limits.js` | Built |
| Location maths | `src/lib/geo.js` | Built |
| Pretend walks for demo and tests | `src/lib/sim.js` | Built |
| Sign rules (right, wrong, not sure) | `src/lib/signs.js` | Built |
| Sign reading (ML Kit in the app, Tesseract in a browser) | `src/lib/ocr.js`, `SignReaderPlugin.java` | Built |
| Camera, 5-second clip | `src/Camera.jsx`, `src/Clip.jsx` | Built |
| Phone storage (IndexedDB) | `src/lib/db.js` | Built |
| Saved trails, photos, clips, this phone's id | `src/lib/trails.js` | Built |
| Demo trail (labelled DEMO) | `src/lib/demo.js` | Built |
| Direction maths, voice cues (English, Hindi), the instruction card | `src/lib/radar.js`, `src/lib/voice.js`, `src/lib/instruction.js` | Built |
| Walking direction or compass | `src/lib/motion.js` | Built, not yet tried on a phone |
| Walking route back to the path | `src/lib/footroute.js` | Built, not yet tried on a phone |
| Light and dark theme, colours of drawings | `src/lib/theme.js`, top of `src/styles.css` | Built |
| App language | `src/lib/i18n.js`, `src/lib/hindi.js` | Built |
| Side menu | `src/Menu.jsx` | Built |
| Second-person check | `src/lib/checks.js` | Built |
| Walks sent to the server as a check, and waiting offline | `src/lib/verify.js` | Built, not yet tried on a phone |
| Society rules: reading a notice, chips, night rule | `src/lib/rules.js`, `src/Rules.jsx` | Built, not yet tried on a real notice board |
| Impact check-in: crash logic and message text | `src/lib/crashGuard.js` | Built, tried only with pretend rides |
| Pretend rides, bumps and falls for it | `src/lib/crashSim.js` | Built |
| Impact check-in: who is told, history | `src/lib/safety.js`, `SafetyPlugin.java` | Built, not yet tried on a phone |
| Impact check-in: shield, countdown, help card, setup, tests | `src/CrashGuard.jsx`, `src/screens/Safety.jsx`, `src/screens/SafetyTest.jsx` | Built, not yet tried on a phone |
| Sharing a trail as a file | `src/lib/share.js` | Built |
| Closed path and hazard reports | `src/lib/reports.js` | Built |
| Voice, vibration, file sharing | `src/lib/device.js` | Built |
| Live GPS, steps, compass, Google Maps handoff | `WalkPlugin.java`, `src/lib/walk.js` | Built. GPS worked on a real phone on 18 December; steps not checked |
| Road part of the sample walk, offline | `src/lib/sampleRide.js` | Built |
| Pop-up box, asking for the step counter | `src/Sheet.jsx` | Built, not yet tried on a phone |
| GPS test: walk numbers, result, share text | `src/lib/gpstest.js` | Built |
| Drawing of walks on top of each other | `src/WalkMap.jsx` | Built |
| GPS test screen | `src/screens/GpsTest.jsx` | Built, tried in a browser with demo GPS |
| Screens | `src/screens/` | Built |
| Street map on the follow screen | `src/FollowMap.jsx`, `src/lib/mapstyle.js`, `src/lib/mapwatch.js`, `src/lib/maplib.js` | Built, not yet tried on a phone |
| Riding to the gate: road route, turns, new routes | `src/lib/ride.js` | Built, tried with pretend rides, not on a road |
| Search: saved trails, places, recent picks | `src/lib/search.js`, `src/screens/Search.jsx` | Built, tried in a browser |
| A ride to a place without a trail | `src/screens/RideTo.jsx` | Built, tried with pretend rides |
| Map credits, GPS badge | `src/Credits.jsx`, `src/GpsChip.jsx` | Built |
| Quick tour | `src/components/QuickTour.jsx` | Built |
| Offline map, the fallback without internet | `src/Radar.jsx` | Built. The older green version worked on a real phone; this look has not been tried on one |
| Arrival feedback (Easy, Wrong gate, Path closed) | `src/lib/feedback.js`, `src/screens/Inside.jsx` | Built |
| Rerouting over saved paths | `src/lib/route.js` | Built |
| Gate code (changes every 30 seconds) | `src/lib/gatecode.js`, `src/screens/Guard.jsx` | Built |
| Nearby Wi-Fi, scrambled | `src/lib/wifi.js`, `WalkPlugin.java` | Built, scan not yet tried on a phone |
| Tilted 3D view | `src/lib/view3d.js`, `src/screens/View3D.jsx` | Built |
| App side of the server (sign-in, upload, checks) | `src/lib/server.js`, `src/screens/Account.jsx` | Built, off until the server is set up |
| Server: tables, access rules, functions | `supabase/` | Built, running on the real Supabase project, tested there with temporary users |

The interface is React inside Capacitor, so one codebase gives an Android app and a browser preview. Native Java is used only where the browser is not enough.

## Location maths (`geo.js`)

| Name | What it does |
|---|---|
| `Track` | Live cleaning: ignores fixes worse than 30 m and impossible jumps, then smooths |
| `simplify` | Removes points that do not change the path's shape |
| `Line` | Distance along a path, nearest point, real turns |
| `Guide` | Follows a rider: distance left, next turn, missed turn, wrong way, off the path, arrived |
| `spread` | GPS test: how far apart several walks of one route are |
| `realWalk` | Checks a recording for fake GPS, gaps, impossible speed and missing steps |
| `confirms` | Checks that a second person walked the trail from gate to tower and made each turn, in order |

**The limits are starting guesses** tuned on pretend GPS noise (for example 80% coverage). Change them after real walks, and record why here.

| Date | Change | Why |
|---|---|---|
| 19 Dec | `offPathMin` 14 to 22 m, `offPathMax` 25 to 30 m, `arriveMin` 12 to 22 m, `arriveMax` 20 to 30 m, `lostCount` 3 to 5 readings | On the campus walk of 18 Dec 90% of GPS points were within 11 m of the path, and the road has its own width. The app said "You have left the path" 17 m away, on the same road |
| 19 Dec | `confirmTol` 15 to 20 m | Someone walking 15 m to the side arrived but failed the second-person check. In pretend walks on a made-up trail they now pass 78 of 80 (3 of 80 before). Skipping a 60 m deep loop still fails 40 of 40. The cost: cutting diagonally across two 60 m corners now passes 40 of 40 (1 of 40 before), because it stays within about 24 m of the path. The turn rule below deals with this |
| 19 Dec | New turn rule: `turnStretch` 15 m, `turnWithin` 30 degrees, `turnNear` 40 m, `turnLeg` 20 m | Near each turn the second person must walk 15 m in the path's direction before it, then 15 m in its direction after it. Passing within 20 m of the turn was tried first and dropped: a fair walk 15 m to the side passes 21 m from an inside corner and the short cut 24 m, too close for GPS to tell apart. Parts shorter than 20 m are skipped, and a trail with no turns is not affected |
| 19 Dec | Wrong way: `wrongWay` 15 m, or `wrongMin` 5 m with `wrongCount` 3 readings against the path (`wrongAngle` 120 degrees), ends after `wrongWayClear` 5 m. `awayCount` 3 | Warnings came too late. Hostel trail, 100 pretend walks each, GPS noise 3 m and 6 m: turning back is now noticed after typically 14 and 16 m (19 and 23 before), at worst 18 and 24 m. Standing still for 5 minutes gives 0 false warnings (6 and 80 before) |
| 19 Dec | `moveSpeed` 0.8 m/s, `stillSpeed` 0.5 m/s, `courseStep` 5 m, `courseMix` 0.5 | Above 0.8 m/s the arrow uses the walking direction, below 0.5 m/s the compass. In pretend walks the arrow is typically 6 to 7 degrees off |
| 19 Dec | `routeEvery` 20 s, `routeWait` 6 s, `stopPopup` 20 m, `stopGone` 40 m | One route request in 20 seconds at most. A stop photo opens within 20 m and closes by itself after 40 m |
| 19 Dec | Steps: `stepSecs` 8 s, `stepsWalking` 4, `rideSpeed` 2.2 m/s. Without a step counter: `realMove` 10 m in `realSecs` 12 s, `stopSecs` 6 s | GPS wanders while you stand. Fewer than 4 steps in 8 seconds is standing still and no warning starts, unless faster than 2.2 m/s (a scooter). 300 pretend 5-minute stands in weak GPS: 0 false wrong-way warnings, also when the phone reports a made-up speed (282 before) |
| 19 Dec | Missed turn: `missedPast` 8 m (`missedRough` 12 m when the phone gives no direction), `missedCount` 2, `missedWithin` 35 degrees, `missedOff` 8 m | Walking straight on past a turn is now noticed after 17 m on average, 20 m in weak GPS (33 and 36 before), 300 pretend walks each. The 8 m is about 12 m really walked, because the smoothed position trails behind. No false alarms on walks along the path |
| 19 Dec | `sideRoom` 12 m, `sideAcc` 8 m, `sideAngle` 25 degrees, `sideGrow` 6 m in `sideSecs` 8 s, `cornerRoom` 8 m, `cornerGrow` 3 m | In weak GPS someone walking along the path and not getting further away gets more room. Hostel trail, 15 m to the side: false "left the path" 14 and 15 of 300 (95 and 106 before). Really leaving is noticed as before: 33 m at 90 degrees, 43 m at 45, 53 m at 30 (52 before) |
| 20 Dec | Ride mode: `rideOffer` 150 m, `rideOff` 40 m with `rideOffCount` 3, `rideSoon` 200 m, `rideNow` 40 m, `rideArrive` 30 m with `rideArriveCount` 2, `rideBack` 60 m, `rideAhead` 200 m | Starting guesses. Turns are spoken earlier than on the trail because a rider covers 40 m in about 5 seconds. In 100 pretend rides for each case (4, 8 and 14 m/s, GPS noise 3 and 6 m) every one reached the gate and switched 10 to 20 m before it |
| 20 Dec | `gateAway` 8 m | After a ride the walk starts up to 30 m before the gate, and rolling in could look like walking the wrong way (87 of 100 slow pretend rides). Now no direction warning comes until they walk on from the gate: 0 of 100 |
| 20 Dec | `runSpeed` 2.5 m/s, `walkAgain` 2 m/s, `gaitSecs` 6 s, `gaitHold` 3 s, `gaitStep` 1 s | The person on the map. Two limits, the middle speed of 6 seconds and a short wait keep it from flickering. The waits are starting guesses |

Still weak: on a made-up trail with six turns, a walk 15 m to the side in weak GPS still gets a false "left the path" in about 1 of 5 walks. Phones that give no walking direction notice a missed turn after about 23 m in weak GPS. A phone with neither speed nor steps still gave a false wrong-way warning in up to 4 of 300 stands.

Turn rule results, out of 100 pretend walks each: on the path 100, 15 m to the left 97 and right 99, demo trail 100, no turns 100 (all the same as before the rule). Short cuts across two 60 m corners: cutting 40 m off each passes 0, 30 m passes 3, 20 m passes 73. When the trail itself is recorded with GPS noise, 7 and 26 of the two larger cuts still pass, so the rule stops most big short cuts, not all.

Kunal's test behind the off-path and arrival limits used the real 298 m campus trail with pretend walks shifted sideways, 20 for each distance. Old limits: a walk 12 m to the side was "lost" every time and arrived 8 of 20. New limits: 12 m arrives 20 of 20 with no false alarms, 15 m arrives 19 of 20, 17 m arrives 18 of 20. The campus trail is not in this repository, so the tests here use a made-up trail with 60 m legs.

## Main data

```
fix    { lat, lng, acc, t, speed, mock }
trail  { id, place, gate, tower, line: [{lat,lng}], stops: [{id, at, photo, sign, note}],
         inside: [{id, photo|clip, note}], createdBy, makerName, createdAt, proof: {gate, steps, secs, checks, raw},
         checks: [{by, at, ok}], feedback: [{by, value, at}], reports: [...], wifi: {gate: [hash], tower: [hash]},
         onServer, fromServer, checkAssignment, serverCheck }
gate   { id, place, gate, secret, onServer }
walk   { id, trailId, by, at, secs, steps, raw: [fix], result, feedback }
block  { id, place, pos, reason, by, at, confirmedBy: [], clearedAt }
```

`at` in a stop is metres from the gate. A trail is **New** until someone other than its maker passes `confirms`, then it is **Checked**.

## Screens

On every start `Splash.jsx` plays the logo animation (4.3 seconds, 0.9 seconds with reduced motion, tap to skip) over the app. `App.jsx` holds one screen at a time: Home (a card with Record, the trail list, then tools: GPS test, Open a shared trail, Guard screen, Account; the side menu holds theme, language, a sample walk and About), GPS test, Record, Trail details, Follow (map), At the tower (`Inside.jsx`), 3D view, Guard (gate code) and Account (sign-in, points, checks for you). On every screen except Home, the phone's Back button goes back inside the app (`useBack()`), and asks first during a walk or recording.

`useLive(source, onFix)` starts GPS for a screen, handles permission (`Permission.jsx`) and stops when the screen closes.

## Follow screen (`Follow.jsx`)

One full-screen map, no scrolling. The instruction card sits at the top, below the phone's status bar, and turns amber for warnings. Over the map: Exit trail (asks first), a GPS accuracy chip, Recentre, Report a problem and Voice (English, Hindi, off). Within 20 m of a stop its photo opens once by itself; closed, it stays closed.

**Direction.** While walking, the arrow and the map follow the GPS course. If the phone gives no course it is worked out from the last positions. Standing still, they follow the compass.

**Off the path.** The way back goes to the nearest point ahead, never to a part already walked and never to the start. With internet, `footroute.js` asks the FOSSGIS walking router (`routing.openstreetmap.de`) for the way there: at most one request every 20 seconds, only while off the path, never for a simulated walk. The request holds the rider's position and the point to reach, so that server sees both; nothing else is sent. A route that is far too long is ignored. Offline or on failure the dashed line is straight. Its credit and "Fix the map" link are required and shown with the route.

After arriving, the app stays arrived until the rider is back at the gate.

## Society rules (`rules.js`, `Rules.jsx`)

`parseNoticeText(text)` turns the camera's text into `{ bikeGate, liftRule, curfewHour, entryCheck, rawNote }`, with null for anything the notice does not say. It is plain rules for English and Hinglish, with the usual camera mistakes put right first (0 and O, 1 and l, broken lines). `rawNote` keeps only the lines a rule came from, without names or phone numbers. The photo is not kept. The rider confirms the rules before they are saved as `trail.rules`, and `cleanRules()` drops unknown values from files and the server.

**Gate Brief.** It is due when walking starts: at the switch from Ride to Trail, or when following starts within 150 m of the gate. `briefFits()` waits for a quiet moment: nothing being said, no warning, and no turn due before the brief would end. A turn that comes up anyway cuts it short. The sample walker stands at the gate until the brief is over.

**Night rule.** On from `curfewHour` until 5 am, by the phone's clock. The sample walk uses its Day/Night switch instead, and shows the night card from the gate on.

**Timer.** Starts with the Gate Brief, stops on arrival or Exit. `lastDurationSec` and `lastDurationDone` (false after Exit) stay on this phone and are left out of shared files.

Rules travel in a shared file, and to the server in the `rules` column of `trails`. If the server does not have that column, the trail is uploaded without them and the app says so.

## Follow map (`FollowMap.jsx`)

MapLibre GL JS, bundled in the app and loaded only when a trail is followed. The map is centred on the rider, turned so they walk up, tilted 50 degrees at zoom 18. Moving the map by hand frees it until Recentre. The route is gold with a darker outline, grey where already walked.

Streets come from OpenFreeMap (OpenStreetMap data): no key, no cost, commercial use allowed, no uptime promise ([terms](https://openfreemap.org/tos/), read 19 December 2026). The credit line on the map is required and must stay visible. The terms ask that whoever adds the service to an app is at least 18. Loading tiles tells OpenFreeMap roughly which area is being viewed; the trail itself is never sent. Tiles are not downloaded in bulk.

`startMap()` shows the map only after streets have loaded. The offline map is shown before that, and again when the phone goes offline, the tile list or 3 tiles in a row fail, loading takes over 12 seconds, or the phone cannot draw the map. It tries the map again after 30 seconds or when the internet returns.

`Guide` snaps the pointer to the path while the rider is within the off-path limit. "You have left the path" needs 5 readings in a row away from every part of it. Someone who has not reached the path yet is sent to the gate instead. Walking back 15 m, or 3 readings in a row against the path's direction, gives one wrong-way warning, which ends after 5 m in the right direction.

## Unfinished recordings

While recording, `Record.jsx` saves a draft every 10 seconds, at every stop photo or change, and when the app goes to the back. `draft` holds the raw readings, `draft:media` the photos and clip. A draft is not in the trail list, so it cannot be followed, shared, uploaded or checked. On the next start Home asks to continue or save it. After "Continue" nothing is recorded until the rider is within 20 m of where it stopped (`goesOn()` in `src/lib/draft.js`), so the path never gets a straight line nobody walked. After "I've arrived" the path no longer grows.

## Second-person check and sharing

Each phone has a random id (`me()`), stored on the phone. `createdBy` on a trail is the maker's id. After following, `secondPersonCheck()` runs `confirms()` on the walk from the gate onwards. It never counts for the maker, the demo trail, or demo GPS. `isOwn()` finds the maker by phone id or by signed-in account (`makerAccount` on the trail, a random server id that also travels in a shared file), so a second phone does not help. A trail is Checked when someone other than the maker passed. Without sign-in a local check can still be fooled with a second phone or by reinstalling the app. Checks by the server go by account.

`sourceTag` (rider, store-seeded, guard-pinned) is chosen by the person recording and is only a label; checks and points never read it. "Guard-verified gate" comes only from the server, when the code from a gate someone else registered was right, and is never taken from a shared file.

A shared file (`trailmark-trail`, version 1) holds the trail, its photos and clip as data URLs, checks and reports. The maker's raw GPS stays on the phone. Opening a file for a trail already on the phone joins checks and reports by person.

## Reports

Fixed choices only (`CHOICES` in `reportrules.js`). When signed in and the trail is on the server, reports and answers go through the `report-add` and `report-answer` functions and other riders' reports are joined into the trail on the phone; otherwise they stay on the phone. A report stores its place on the path, the reporter's id and time. Another person within 25 m, using real GPS, answers "still there" or "gone". Path-closed reports end 24 hours after the last report or confirmation, hazards after 72 hours. Reports travel in the shared file.

## Live walk (`walk.js` and `WalkPlugin.java`)

`startWalk(source, handlers)` gives `fix`, `steps` (total so far), `step` (each single step, sooner than the total) and `heading` from one of three sources: `phone` (the plugin), `browser` (`navigator.geolocation`) or `demo` (a pretend walk from `sim.js`, 5 times faster than real; with `ride` it starts on the road, see below). It returns a function that stops everything. Errors carry a code: `denied`, `approximate`, `off`, `unsupported` or `failed`.

The plugin asks for location when a screen that needs it is opened and the reason has been shown (`Permission.jsx`). It uses the fused provider on Android 12+ when present (with a high-accuracy `LocationRequest`, so real GPS stays on), otherwise GPS, once a second, and keeps the screen on while listening. Heading comes from the rotation vector, at most 10 a second, remapped when the phone is held upright. It also opens the app's settings page, the location switch, and Google Maps in two-wheeler mode.

`Motion` (`motion.js`) decides whether the person is walking, from steps when the phone counts them (`StepLog`) and otherwise from a real move of 10 m. `Guide` starts no warning while they stand.

Before the page loads, Android shows a plain light screen (`res/values/colors.xml`, the light `--splash` in `styles.css`). There is no dark version on purpose. `nightMode` in the plugin tells Android 12 and newer which theme was chosen in the menu.

**You on the map.** `Rider.jsx` is a round marker that stays upright: a scooter in Ride mode, otherwise a person who stands, walks or runs (`Gait` in `motion.js`, from the same rule that decides standing still). The drawings are in `src/brand/Icons.jsx`, the movement is CSS only (`styles.css`), and React draws it again only when the state changes. A separate beam on the ground shows the direction. Off the path both turn amber. The offline map shows the same marker. With reduced motion the drawings stay still.

## Permissions

Nothing is asked at first launch. Each one is asked when its feature is first used, after a short reason, and the app goes on if it is refused.

| Permission | Asked when | If refused |
|---|---|---|
| Location | Opening GPS in Follow, Record or the GPS test (`Permission.jsx`) | Those three need it and explain how to allow it. The sample walk, details, 3D view, sharing and the guard screen work |
| Physical activity | Once, when steps first help (`useStepsAsk` in `Sheet.jsx`) | Walking is worked out from real movement of 10 m |
| Camera | The first photo, clip or sign check (`CameraReason` in `Camera.jsx`) | Trails can be recorded and followed without photos |
| SMS and calls | Never. The app has no SMS or call permission, because Play Protect blocks apps from outside the Play Store that ask for them | The SMS app and the dialer open filled in |

## Back button (`useBack.js`)

`useBack(fn)` puts a screen or box on a list and only the newest one hears the phone's Back button. With nothing on the list, Back closes the app. `disableBackButtonHandler` in `capacitor.config.json` must stay `true`: without it the sign-in plugin (`@capacitor/app`) takes every press and nothing happens.

## Search (`search.js`)

Saved trails are matched on the phone by society, gate, tower and stop notes. Only places in India are asked for and shown, best name match first and then the nearest. Enter also asks Nominatim, at most once a second and once for the same words. Places saved under a name (`savedPlaces`) stay on the phone and are found without internet; `PickMap.jsx` picks one by hand. Places come from `photon.komoot.io`: 300 ms after the last letter, from 3 letters, the older request is stopped, answers are kept while the page is open, and it gives up after 6 seconds. Only the typed words and a position rounded to 2 decimals (about 1 km) are sent. A saved trail is offered for a place when it ends within 150 m of it, checked trails first. These numbers are starting guesses and live in `SEARCH`. GPS runs only until the first position. The last 8 picks stay on the phone.

## Ride mode (`ride.js`)

`Follow.jsx` offers "Ride to the gate" when the rider is more than 150 m from the trail's start. `Ride` asks `routing.openstreetmap.de` (FOSSGIS, car profile) for a route with steps, follows it, and asks again when the rider is more than 40 m off it for 3 readings while moving. One request in 20 seconds at most, counted together with the walking route (`slot` in `footroute.js`), given up after 6 seconds. Without a route there is an arrow to the gate, the distance and a hint about Google Maps. Where the road ends before the gate, the arrow shows the rest.

Steps are not used while riding: `Motion` gets no step count, so GPS speed and movement decide. `Speed` works out a speed for phones that give none. Within 30 m of the gate `walkNow()` throws away everything from the ride and starts the trail from zero (GPS readings, steps, Wi-Fi), so only the walked trail can count for a check or points.

**Any place.** `RideTo.jsx` uses the same `Ride` for a place from the search. Only the words differ (`place: true` in `rideInstruction` and `rideCue`). From the search, Follow can open with the ride already started (`rideFirst`).

**Sample walk.** The demo trail uses the same screen. Its ride (`sampleRide.js`) is a real road route kept in the app, plus a made-up last 50 m, so no server is asked and it works offline. It starts at night so that the night rule is seen; a switch changes it to day. The impact check-in never runs in the sample.

## Impact check-in (`crashGuard.js`, prototype)

Helps riders, does not replace 112. Off by default. When it is off, no sensor is read and nothing is sent.

Steps: idle, armed, verifying, countdown, escalated.

1. **Armed** only in Ride mode with the shield on. It reads the phone's motion sensor, joined into 20 readings a second that keep the hardest knock.
2. **Verifying** starts when the speed was 3.3 m/s or more in the last 5 seconds, there was a knock of 3.2 g or more, and the phone turned 60 degrees or more within 3 seconds. It lasts 10 seconds. Riding on, walking or picking the phone up cancels it.
3. **Countdown** of 20 seconds, full screen, with voice and vibration. "I'm safe" goes back to armed, with 2 minutes of rest. "Need help now" skips the wait.
4. **Escalated** once per incident: the help card opens with the name, blood group, numbers, place and four buttons: alert family, alert store, call family, call 112. Each alert opens the SMS app for one number, so it stays a normal SMS.

Two checks were added after the pretend rides. A knock does not count if GPS already showed the bike stopped for two readings before it (a phone tossed on a seat). A spin of 120 degrees or more also counts as the turn (a phone thrown away). Its limits are in `crashGuard.js`, not in `limits.js`.

`SafetyPlugin.java` only opens the SMS app and the dialer, and turns up the volume for the countdown. The app never switches to another app by itself. A person must tap, send and call, so this does not help a rider who is alone and cannot move. The card cannot know if an SMS was sent.

Names, numbers and the history stay on this phone and nothing goes to the server. Tests in the menu open nothing unless "Live test" is switched on.

## GPS test

Five walk slots are saved on the phone under `gpstest:<source>`. A walk in progress is saved every 3 seconds under `gpstest:<source>:current`, so a closed app keeps it (marked "app closed during this walk"). A walk is not counted if it is under 20 m, has under 5 good readings or had a fake GPS app on. The result uses `spread()` once 2 walks count. Start is allowed at ±12 m or better, or after 60 seconds with a warning. Each walk saves the provider it used (`fused` or `gps`). The shared text holds numbers, phone model, provider and date only, never coordinates. While the screen is open, the phone's Back button goes through `guardBack()`: during a walk it asks before saving the walk and leaving; it never closes the app from this screen.

## Rerouting (`route.js`)

"Find a way around" builds a graph from every saved trail of the same society: a point every 5 m along each path, joined where two paths come within 8 m. Points within 12 m of an active Path closed report are removed. The shortest way (Dijkstra) from the rider to the end of any trail to the same tower becomes the new path. If none exists, the app says so and suggests asking the guard or calling the customer. It never draws a path nobody walked. A walk on a detour never counts as a second-person check.

## Gate code (`gatecode.js`)

The guard's phone shows a 6-digit code (the standard TOTP method: HMAC-SHA1, 30-second steps). The maker types it when recording starts and the server (`gate-verify`) checks it after upload. It counts only if someone other than the maker owns the gate, and the code's time falls within the recording (up to 60 seconds before it starts) and is not later than the upload. If this phone holds the gate's secret, the code is noted but does not count. One step either side is accepted, for clock drift. With a server, the secret is made on the server and the guard's phone keeps a copy for showing codes.

## Nearby Wi-Fi (`wifi.js`)

At the gate and at the tower the app reads the phone's latest Wi-Fi scan: router hardware ids and signal only, never network names. Only the 15 strongest are kept, each hashed (SHA-256) with the trail's id and cut to 12 characters, so the same router looks different in every trail. Raw ids are never saved. When a second person follows, their scan is scrambled the same way and compared. A match adds a "pass" line; a difference adds an "info" line that says it does not count against them. Wi-Fi never changes whether a check passes.

## 3D view (`view3d.js`)

A canvas picture of the society's recorded paths, the gates and one plain block per tower (where paths end). The projection is plain maths: turn about the centre, tilt, gentle perspective. No map tiles, so it works offline. Block size and height are a fixed guess and the screen says so.

## Server (`supabase/`)

Supabase: Postgres with row-level security, Google sign-in, file storage and edge functions. The app works fully without it; `serverReady` is false when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are empty at build time (they come from GitHub repository variables). Setup steps: `docs/server-setup.md`.

| Table | Who can do what |
|---|---|
| `profiles` | Each person reads and edits their own: can check, usual society |
| `trails` | Read only by the maker and the people the server picked to check it (`is_checker_of()`; not after their time ran out). The owner inserts and may change only names, stops and inside media, and only while the trail is new (not being checked or checked). Path, proof, status and gate result are server-only |
| `checked_paths` | Server only. Every path that passed a check, kept even after its trail is deleted |
| storage `trail-media` | Read by whoever can read the trail. The owner adds, replaces or removes files only while the trail is new |
| `check_assignments` | The chosen checker sees their own. Only server functions create or close them |
| `verifications` | Nobody reads it. Who checked whose trail and when, for the weekly and daily limits |
| `points_ledger`, view `my_points` | Each person reads their own. Only server functions write |
| `reports`, `report_answers` | Riders read. Only server functions write them, after checking the person's GPS |
| `gates` | The owner sees place and gate, never the secret |
| `clip_checks` | Each person reads their own AI answers |

SQL functions only the server may run: `pick_checker` (never the owner, prefers people whose usual society matches, locks 10 points for the owner unless told the path is a copy), `record_check` (a pass releases the owner's 10; the checker gets 5), `expire_checks`, `set_gate_result`. Deleting a trail cancels points still locked on it.

| Function | What it does |
|---|---|
| `assign-checker` | Owner asks for a check; the server picks someone and never says who. A path that nearly matches one shared earlier, or one that ever passed a check (`samePath` in `geo.js`), is checked without points |
| `submit-check` | Only the chosen checker; reruns the same second-person check on the server, then `record_check` |
| `verify-walk` | Any signed-in rider who is not the maker sends a walk of a New trail. The server reruns the same check, and fake GPS, signal, speed, steps, cover and ends must all pass (`provesWalk` in `checks.js`), so a phone without a step counter cannot do it. Then `record_verification` marks the trail Checked and releases the points |
| `gate-register`, `gate-verify` | Make a gate secret; check the code typed when recording started (not from the maker's own gate, only within the recording) |
| `report-add` | A report with the rider's last GPS readings, which must be recent, accurate, not from a fake GPS app and within 40 m of the path. The server works out the place from the distance along the path. 20 a day |
| `report-answer` | Someone else says still there or gone. Their last readings must be within 25 m of the place in the last 2 minutes (`nearby.js`) |
| `clip-check` | Only for the maker and the picked checkers. Sends the tower clip to an AI model through an outside service. Which model and service, and what they may keep, is in `docs/server-setup.md`. Waits at most 20 seconds; a failed call is "not sure" and is not saved. Answers yes, no or not sure. Advice only, saved for the owner, 20 a day per person. The key is a server secret. |

Shared code (`geo.js`, `limits.js`, `gatecode.js`, `privacy.js`, `checks.js`, `wifi.js`, `reportrules.js`, `nearby.js`) is copied into `supabase/functions/_shared/` by `npm run sync:server`; a test fails if the copies differ. Tests run every migration in order in PGlite (Postgres in memory) with fake users, and the functions with fake keys.

**Limits on checks by any rider** (`verify_state` in the database): not the maker's account, not the phone the trail was made on (`maker_phone`, a scrambled mark that differs for every trail), the same two people once in 7 days in either direction, 3 a day for one person, and not while the server has picked a checker. Following a trail shows "This walk counts as a check" only when `can_verify` said yes and nothing in the walk so far rules it out. Without internet the walk waits on the phone (`src/lib/verify.js`) for up to 7 days. Two people with two accounts and two phones can still help each other once a week.

Known limits: the server trusts the phone's raw GPS, so a determined cheat with a fake GPS app that hides itself is not stopped. The anon key is public by design; the access rules are what protect the data.

## Rules that shape the design

- Photos and clips come only from the live camera, never the gallery.
- A person cannot check their own trail. With the server on, only server functions pick checkers and release points.
- Trails end at the tower. Never store customer names, phone numbers or flat numbers.
- Riders flag hazards on a path, never a home or a person.
- Following must work without internet once a trail is on the phone. The street map is an extra; the offline map draws our own recorded path and needs no map tiles.
- When the app is not certain, it says "Not sure".
- AI gives advice about a clip. It never decides a location or releases points alone.
- No API key in the app or in this repository. Secret keys stay on the server.

## Look

Two themes in forest green and road gold, defined at the top of `src/styles.css`. The app is light until someone turns on Dark in the side menu; the choice is kept on the phone. The phone's own dark mode is not used. `mapStyle('light' | 'dark')` colours the street map and `DRAW` in `theme.js` our own drawings (offline map, walks, 3D view). The path still to walk is gold in both. Text has a contrast of at least 4.5 to 1, large text and icons 3 to 1, measured on every screen in both themes. Logo (house, road and rider) and wordmark in `src/brand/Logo.jsx`, line icons in `src/brand/Icons.jsx`; the same logo is the app icon. Fonts: Montserrat for headings, Schibsted Grotesk for text. Large buttons (at least 52 px), readable in sunlight, usable with one hand.

## Language

Screens use `T('English text {x}', { x })`. The English text is the key and `hindi.js` holds the Hindi. `Tn` picks one or many. `Tmade` translates messages that arrive already filled in, from shared code or the server. A test fails when a screen text has no Hindi. Changing the language in the side menu also changes the voice, unless the voice is off; the Voice button on the follow screen changes only the voice. Names typed by people, the shared GPS test text and the map's own labels are not translated.
