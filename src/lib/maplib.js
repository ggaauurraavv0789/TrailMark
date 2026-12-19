// MapLibre, loaded only when a trail is followed. It is part of the app, not a web link, so the app opens offline.
import { Map, Marker, AttributionControl, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
setWorkerUrl(workerUrl);
export { Map, Marker, AttributionControl };
