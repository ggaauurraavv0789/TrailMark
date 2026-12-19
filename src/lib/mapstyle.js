// The light street map behind the route, in our forest and gold theme. Map data: OpenStreetMap through OpenFreeMap (no key).
// The attribution text comes with the tiles and must stay visible: OpenFreeMap © OpenMapTiles Data from OpenStreetMap.
export const TILES = 'https://tiles.openfreemap.org/planet';
export const ATTRIBUTION = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

const src = { source: 'osm' };
const cls = (...names) => ['match', ['get', 'class'], names, true, false];
const grow = (a, b) => ['interpolate', ['exponential', 1.6], ['zoom'], 13, a, 19, b];   // road width in pixels by zoom
const round = { 'line-cap': 'round', 'line-join': 'round' };
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const text = (color) => ({ 'text-color': color, 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6 });
const MINOR = ['minor', 'service', 'track', 'busway'], MAJOR = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], PATH = ['path', 'pedestrian'];

export const mapStyle = {
  version: 8,
  light: { anchor: 'viewport', color: '#FFFFFF', intensity: 0.15 },   // soft, so building sides stay light
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { osm: { type: 'vector', url: TILES, attribution: ATTRIBUTION } },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#F3F6F2' } },
    { id: 'green', type: 'fill', ...src, 'source-layer': 'landcover', filter: cls('wood', 'grass', 'farmland'), paint: { 'fill-color': '#D9EBDD' } },
    { id: 'park', type: 'fill', ...src, 'source-layer': 'park', paint: { 'fill-color': '#CFE6D5' } },
    { id: 'pitch', type: 'fill', ...src, 'source-layer': 'landuse', filter: cls('pitch', 'playground', 'stadium', 'cemetery'), paint: { 'fill-color': '#CFE6D5' } },
    { id: 'campus', type: 'fill', ...src, 'source-layer': 'landuse', filter: cls('school', 'university', 'college', 'hospital'), paint: { 'fill-color': '#EFEEDF' } },
    { id: 'water', type: 'fill', ...src, 'source-layer': 'water', paint: { 'fill-color': '#BCDCE8' } },
    { id: 'stream', type: 'line', ...src, 'source-layer': 'waterway', paint: { 'line-color': '#BCDCE8', 'line-width': grow(1, 6) } },
    { id: 'foot', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...PATH), layout: round, paint: { 'line-color': '#B9C9BE', 'line-width': grow(1, 5), 'line-dasharray': [2, 1.6] } },
    { id: 'minor-edge', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MINOR), layout: round, paint: { 'line-color': '#C9D5CC', 'line-width': grow(3, 30) } },
    { id: 'major-edge', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MAJOR), layout: round, paint: { 'line-color': '#DCC689', 'line-width': grow(5, 44) } },
    { id: 'minor', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MINOR), layout: round, paint: { 'line-color': '#FFFFFF', 'line-width': grow(2, 26) } },
    { id: 'major', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MAJOR), layout: round, paint: { 'line-color': '#FFF4CF', 'line-width': grow(4, 39) } },
    { id: 'rail', type: 'line', ...src, 'source-layer': 'transportation', filter: cls('rail', 'transit'), paint: { 'line-color': '#B7BFB9', 'line-width': grow(1, 4) } },
    { id: 'building', type: 'fill-extrusion', ...src, 'source-layer': 'building', minzoom: 15, paint: { 'fill-extrusion-color': '#DDE6DF', 'fill-extrusion-height': ['min', ['coalesce', ['get', 'render_height'], 5], 12], 'fill-extrusion-opacity': 0.8, 'fill-extrusion-vertical-gradient': false } },
    { id: 'road-name', type: 'symbol', ...src, 'source-layer': 'transportation_name', minzoom: 15, layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 13 }, paint: text('#4F6157') },
    { id: 'place-name', type: 'symbol', ...src, 'source-layer': 'poi', minzoom: 16, filter: ['<=', ['get', 'rank'], 25], layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-max-width': 8 }, paint: text('#14432E') },
  ],
};

const pt = (p) => [p.lng, p.lat];
const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });

/** The route cut where the rider is: the part walked and the part still to walk. `line` is a Line, `at` metres along it. */
export function splitRoute(line, at) {
  const m = Math.max(0, Math.min(line.len, at)), here = pt(line.at(m));
  const before = line.pts.filter((_, i) => line.s[i] < m).map(pt), after = line.pts.filter((_, i) => line.s[i] > m).map(pt);
  return { walked: feature('LineString', before.length ? [...before, here] : [here, here]), left: feature('LineString', after.length ? [here, ...after] : [here, here]) };
}
export const stopPoints = (line, stops = []) => ({ type: 'FeatureCollection', features: stops.map((s) => feature('Point', pt(line.at(s.at)))) });
/** The dashed line back to the path: points from the rider to the rejoin point. */
export const wayBack = (points) => ({ type: 'FeatureCollection', features: points?.length > 1 ? [feature('LineString', points.map(pt))] : [] });

/** Our own layers, drawn over the streets. The route has a darker outline; the part walked is grey. */
export const routeLayers = [
  { id: 'walked', type: 'line', source: 'walked', layout: round, paint: { 'line-color': '#8B9690', 'line-width': 11 } },
  { id: 'left-edge', type: 'line', source: 'left', layout: round, paint: { 'line-color': '#8A6200', 'line-width': 18 } },
  { id: 'left', type: 'line', source: 'left', layout: round, paint: { 'line-color': '#F5B800', 'line-width': 12 } },
  { id: 'back', type: 'line', source: 'back', paint: { 'line-color': '#C2410C', 'line-width': 5, 'line-dasharray': [1.6, 1.2] } },
  { id: 'stops', type: 'circle', source: 'stops', paint: { 'circle-radius': 7, 'circle-color': '#FFFFFF', 'circle-stroke-color': '#14432E', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'viewport' } },
];
