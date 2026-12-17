# Architecture

Update this file whenever a part is added, removed or works differently. "Planned" means no code exists yet.

## The journey

1. **Share the address.** The rider sends a drop location to TRAILMARK.
2. **Ride to the gate.** We open Google Maps in two-wheeler mode to the correct gate.
3. **Follow the radar.** Inside the society, a live pointer moves along the saved path.
4. **Reach the tower.** GPS is weak inside, so the radar stops and a 5-second clip and photos show the entrance and lift.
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
| Radar maths, voice cues (English, Hindi) | `src/lib/radar.js`, `src/lib/voice.js` | Built |
| Second-person check | `src/lib/checks.js` | Built |
| Sharing a trail as a file | `src/lib/share.js` | Built |
| Closed path and hazard reports | `src/lib/reports.js` | Built |
| Voice, vibration, file sharing | `src/lib/device.js` | Built |
| Live GPS, steps, compass, Google Maps handoff | `WalkPlugin.java`, `src/lib/walk.js` | Built, not yet tried on a phone |
| GPS test: walk numbers, result, share text | `src/lib/gpstest.js` | Built |
| Drawing of walks on top of each other | `src/WalkMap.jsx` | Built |
| GPS test screen | `src/screens/GpsTest.jsx` | Built, tried in a browser with demo GPS |
| Screens and radar | `src/screens/`, `src/Radar.jsx` | Built, tried in a browser with demo GPS |
| Rerouting on a new path | `src/lib/route.js` | Planned. Today a closed path only offers another saved trail to the same tower |
| Server: sign-in, shared trails, points, AI check | to be decided | Planned |

The interface is React inside Capacitor, so one codebase gives an Android app and a browser preview. Native Java is used only where the browser is not enough.

## Location maths (`geo.js`)

| Name | What it does |
|---|---|
| `Track` | Live cleaning: ignores fixes worse than 30 m and impossible jumps, then smooths |
| `simplify` | Removes points that do not change the path's shape |
| `Line` | Distance along a path, nearest point, real turns |
| `Guide` | Follows a rider: distance left, next turn, off the path, arrived |
| `spread` | GPS test: how far apart several walks of one route are |
| `realWalk` | Checks a recording for fake GPS, gaps, impossible speed and missing steps |
| `confirms` | Checks that a second person walked the trail from gate to tower |

**The limits are starting guesses** tuned on pretend GPS noise (for example 15 m path tolerance, 80% coverage). Change them after real walks, and record why here.

## Main data

```
fix    { lat, lng, acc, t, speed, mock }
trail  { id, place, gate, tower, line: [{lat,lng}], stops: [{id, at, photo, sign, note}],
         inside: [{id, photo|clip, note}], createdBy, makerName, createdAt, proof, checks: [{by, at, ok}] }
walk   { id, trailId, by, at, secs, steps, raw: [fix], result, feedback }
block  { id, place, pos, reason, by, at, confirmedBy: [], clearedAt }
```

`at` in a stop is metres from the gate. A trail is **New** until someone other than its maker passes `confirms`, then it is **Checked**.

## Screens

`App.jsx` holds one screen at a time: Home (trail list, Record, GPS test, Open a shared trail, Try the demo trail), GPS test, Record, Trail details, Follow (radar), At the tower (`Inside.jsx`). Planned: Points. On every screen except Home, the phone's Back button goes back inside the app (`useBack()`), and asks first during a walk or recording.

`useLive(source, onFix)` starts GPS for a screen, handles permission (`Permission.jsx`) and stops when the screen closes.

## Second-person check and sharing

Each phone has a random id (`me()`), stored on the phone. `createdBy` on a trail is the maker's id. After following, `secondPersonCheck()` runs `confirms()` on the walk from the gate onwards. It never counts for the maker's own id, the demo trail, or demo GPS. A trail is Checked when someone other than the maker passed. Without a server this can be fooled by reinstalling the app, so the server must pick checkers later.

A shared file (`trailmark-trail`, version 1) holds the trail, its photos and clip as data URLs, checks and reports. The maker's raw GPS stays on the phone. Opening a file for a trail already on the phone joins checks and reports by person.

## Reports

Fixed choices only (`CHOICES` in `reports.js`). A report stores its place on the path, the reporter's id and time. Another person within 25 m, using real GPS, answers "still there" or "gone". Path-closed reports end 24 hours after the last report or confirmation, hazards after 72 hours. Reports travel in the shared file.

## Live walk (`walk.js` and `WalkPlugin.java`)

`startWalk(source, handlers)` gives `fix`, `steps` and `heading` from one of three sources: `phone` (the plugin), `browser` (`navigator.geolocation`) or `demo` (a pretend walk from `sim.js`, 5 times faster than real). It returns a function that stops everything. Errors carry a code: `denied`, `approximate`, `off`, `unsupported` or `failed`.

The plugin asks for location, then for physical activity (steps, Android 10+; the walk carries on if refused). It uses the fused provider on Android 12+ when present (with a high-accuracy `LocationRequest`, so real GPS stays on), otherwise GPS, once a second, and keeps the screen on while listening. Heading comes from the rotation vector, at most 10 a second, remapped when the phone is held upright. It also opens the app's settings page, the location switch, and Google Maps in two-wheeler mode.

## GPS test

Five walk slots are saved on the phone under `gpstest:<source>`. A walk in progress is saved every 3 seconds under `gpstest:<source>:current`, so a closed app keeps it (marked "app closed during this walk"). A walk is not counted if it is under 20 m, has under 5 good readings or had a fake GPS app on. The result uses `spread()` once 2 walks count. Start is allowed at ±12 m or better, or after 60 seconds with a warning. Each walk saves the provider it used (`fused` or `gps`). The shared text holds numbers, phone model, provider and date only, never coordinates. While the screen is open, the phone's Back button goes through `guardBack()`: during a walk it asks before saving the walk and leaving; it never closes the app from this screen.

## Rules that shape the design

- Photos and clips come only from the live camera, never the gallery.
- A person cannot check their own trail. Once there is a server, the server picks the checker and releases points.
- Trails end at the tower. Never store customer names, phone numbers or flat numbers.
- Riders flag hazards on a path, never a home or a person.
- The radar must work without internet once a trail is on the phone. It draws our own recorded path, not map tiles.
- When the app is not certain, it says "Not sure".
- AI gives advice about a clip. It never decides a location or releases points alone.
- No API key in the app or in this repository. Secret keys stay on the server.

## Look

Charcoal and emerald, defined at the top of `src/styles.css`. Emerald means "go" or "checked" only. Font: Schibsted Grotesk. Large buttons (at least 52 px), readable in sunlight, usable with one hand.
