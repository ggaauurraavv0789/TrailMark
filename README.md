# TRAILMARK

**Only the first rider should ever get lost.**

Maps bring a delivery rider to a housing society's gate. TRAILMARK is an Android app for the last stretch: from the gate to the right tower, on a path one person has walked and a second person has checked.

Built by Team Cyprus for the iQOO Builders Cup, India Edition 2026 (Productivity track).

## Get the app

**[Download trailmark.apk](https://github.com/ggaauurraavv0789/TrailMark/releases/download/prototype/trailmark.apk)** on an Android phone (Android 8 or newer) and open it. Android asks you to allow installing from your browser.

That file is for 64-bit phones, which is most phones today. If Android says the app is not compatible, use [trailmark-32bit.apk](https://github.com/ggaauurraavv0789/TrailMark/releases/download/prototype/trailmark-32bit.apk). [trailmark-universal.apk](https://github.com/ggaauurraavv0789/TrailMark/releases/download/prototype/trailmark-universal.apk) works on both but is bigger.

**No society nearby?** Open the side menu and tap **Try a sample walk (simulated)**, then **Follow this trail** and **Ride to the gate**. It needs no internet, no sign-in and no permission, and takes about a minute and a half. The route is made up and the GPS is simulated.

## What it does

- **Search:** type a place or a saved trail on the home screen. Saved trails are found without internet. If a trail ends at the place you pick, the app rides you to its gate and then walks you in. If not, it rides you there and you can record the first one.
- **Ride to the gate:** road directions with voice, then it changes to walking by itself at the gate. Google Maps can be used instead.
- **Follow a trail:** a map that turns with you, spoken turns, photos of the places to look for, and a warning if you leave the path, miss a turn or walk the wrong way. Without internet it draws the saved path.
- **Society rules:** photograph the notice board and keep the rules it finds. They are spoken once at the gate. At night a card says where to drop the parcel.
- **Record a trail:** walk it once, add photos, a 5-second clip of the entrance and a lift photo.
- **Second-person check:** a trail counts as checked only after someone else has walked it.
- **Reports:** closed paths and hazards. A second rider nearby must confirm, and reports expire.
- **Impact check-in (prototype):** off by default. After a possible crash it counts down, then opens a help card with the rider's details and buttons to alert family, alert the store, call family and call 112. Someone must tap them; the app never sends or calls by itself. It helps riders and does not replace 112.
- English and Hindi, light and dark.

Trails are shared as a file. With sign-in (optional server) you can upload a trail for a check and earn points; only you and the person picked to check it can read it there.

## How far it is

This is a prototype. The map, voice, arrival and second-person check worked on one real campus walk on 18 December 2026. Much of what was added since then has been tested only with simulated walks and rides in a browser. [PROGRESS.md](PROGRESS.md) lists what is tested and what is not.

## Privacy

- Trails end at the tower. Never put a customer's name, phone number or flat number in one.
- Your walks stay on your phone. A trail leaves it only when you share or upload it.
- When you ride to the gate, or leave the path with internet on, your position is sent to a free route service (FOSSGIS) to find the way. What you type in the search goes to Photon, a free OpenStreetMap search service, and also to Nominatim when you press Enter, with your area rounded to about 1 km. The street map loads from OpenFreeMap, which sees roughly which area you are viewing.
- The app asks for location, step counting and camera only when you first use a feature that needs them.

## Run it

Needs Node 24 or newer.

```
npm install
npm test
npm run dev
```

## Build the APK

Every push to `main` builds the three APKs with GitHub Actions and puts them in the **TRAILMARK prototype** release. The optional server is explained in [docs/server-setup.md](docs/server-setup.md), and how everything fits together in [ARCHITECTURE.md](ARCHITECTURE.md).

To build on your own computer, install Android Studio (with JDK 21), then:

```
npm run android
cd android && ./gradlew assembleDebug
```

## Licence

MIT. Uses React, Vite, Capacitor, MapLibre GL JS, OpenFreeMap tiles (© OpenMapTiles, data from OpenStreetMap), FOSSGIS routes (routing.openstreetmap.de), Google ML Kit, Tesseract.js, Supabase and the Schibsted Grotesk and Montserrat fonts, each under its own licence or terms.
