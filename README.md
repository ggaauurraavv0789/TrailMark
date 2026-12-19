# TRAILMARK

**Only the first rider should ever get lost.**

Maps bring a delivery rider to a housing society's gate. TRAILMARK is an Android app for the last stretch, from the gate to the right tower, on a path one person has walked and a second person has checked.

Built by Team Cyprus for the iQOO Builders Cup, India Edition 2026 (Productivity track).

**Status:** prototype in development. See [PROGRESS.md](PROGRESS.md) for what works and [ARCHITECTURE.md](ARCHITECTURE.md) for how it is built.

## Run it

Needs Node 24 or newer.

```
npm install
npm test
npm run dev
```

## Build the APK

Every push to `main` builds `trailmark.apk` with GitHub Actions and puts it under **Releases**. The `next` branch builds `trailmark-next.apk` and the `full` branch builds `trailmark-full.apk` (with the optional server, see [docs/server-setup.md](docs/server-setup.md)), each as a separate app. To build on your own computer, install Android Studio (with JDK 21), then:

```
npm run android
cd android && ./gradlew assembleDebug
```

## Licence

MIT. Uses React, Vite, Capacitor, MapLibre GL JS, OpenFreeMap tiles (© OpenMapTiles, data from OpenStreetMap), FOSSGIS walking routes (routing.openstreetmap.de), Google ML Kit, Tesseract.js and the Schibsted Grotesk font, each under its own licence or terms.
