// The street map behind the route, light or dark, in our forest and gold theme. Map data: OpenStreetMap through OpenFreeMap (no key).
// The attribution text comes with the tiles and must stay visible: OpenFreeMap © OpenMapTiles Data from OpenStreetMap.
export const TILES = 'https://tiles.openfreemap.org/planet';
export const ATTRIBUTION = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';

const src = { source: 'osm' };
const cls = (...names) => ['match', ['get', 'class'], names, true, false];
const grow = (a, b) => ['interpolate', ['exponential', 1.6], ['zoom'], 13, a, 19, b];   // road width in pixels by zoom
const round = { 'line-cap': 'round', 'line-join': 'round' };
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const C = {
  light: { ground: '#F3F6F2', green: '#D9EBDD', park: '#CFE6D5', campus: '#EFEEDF', water: '#BCDCE8', foot: '#B9C9BE', minorEdge: '#C9D5CC', minor: '#FFFFFF', majorEdge: '#DCC689', major: '#FFF4CF', rail: '#B7BFB9', building: '#DDE6DF', road: '#4F6157', place: '#14432E', halo: '#FFFFFF', light: 0.15, walked: '#8B9690', edge: '#8A6200', route: '#F5B800', back: '#C2410C', stop: '#FFFFFF', stopEdge: '#14432E' },
  dark: { ground: '#0B1F17', green: '#10291E', park: '#133024', campus: '#172C20', water: '#12323D', foot: '#3C5A4B', minorEdge: '#0A1A13', minor: '#294438', majorEdge: '#0A1A13', major: '#3D5A4B', rail: '#33473D', building: '#1C3A2C', road: '#B4C9BD', place: '#EAF2EC', halo: '#0B1F17', light: 0.2, walked: '#6C8177', edge: '#5C4300', route: '#F5B800', back: '#FF8A65', stop: '#EAF2EC', stopEdge: '#14432E' },
};
const MINOR = ['minor', 'service', 'track', 'busway'], MAJOR = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], PATH = ['path', 'pedestrian'];

/** The whole street map in 'light' or 'dark'. */
export function mapStyle(theme = 'light') {
  const K = C[theme], text = (color) => ({ 'text-color': color, 'text-halo-color': K.halo, 'text-halo-width': 1.6 });
  return {
  version: 8,
  light: { anchor: 'viewport', color: '#FFFFFF', intensity: K.light },   // soft, so building sides stay light
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: { osm: { type: 'vector', url: TILES, attribution: ATTRIBUTION } },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': K.ground } },
    { id: 'green', type: 'fill', ...src, 'source-layer': 'landcover', filter: cls('wood', 'grass', 'farmland'), paint: { 'fill-color': K.green } },
    { id: 'park', type: 'fill', ...src, 'source-layer': 'park', paint: { 'fill-color': K.park } },
    { id: 'pitch', type: 'fill', ...src, 'source-layer': 'landuse', filter: cls('pitch', 'playground', 'stadium', 'cemetery'), paint: { 'fill-color': K.park } },
    { id: 'campus', type: 'fill', ...src, 'source-layer': 'landuse', filter: cls('school', 'university', 'college', 'hospital'), paint: { 'fill-color': K.campus } },
    { id: 'water', type: 'fill', ...src, 'source-layer': 'water', paint: { 'fill-color': K.water } },
    { id: 'stream', type: 'line', ...src, 'source-layer': 'waterway', paint: { 'line-color': K.water, 'line-width': grow(1, 6) } },
    { id: 'foot', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...PATH), layout: round, paint: { 'line-color': K.foot, 'line-width': grow(1, 5), 'line-dasharray': [2, 1.6] } },
    { id: 'minor-edge', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MINOR), layout: round, paint: { 'line-color': K.minorEdge, 'line-width': grow(3, 30) } },
    { id: 'major-edge', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MAJOR), layout: round, paint: { 'line-color': K.majorEdge, 'line-width': grow(5, 44) } },
    { id: 'minor', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MINOR), layout: round, paint: { 'line-color': K.minor, 'line-width': grow(2, 26) } },
    { id: 'major', type: 'line', ...src, 'source-layer': 'transportation', filter: cls(...MAJOR), layout: round, paint: { 'line-color': K.major, 'line-width': grow(4, 39) } },
    { id: 'rail', type: 'line', ...src, 'source-layer': 'transportation', filter: cls('rail', 'transit'), paint: { 'line-color': K.rail, 'line-width': grow(1, 4) } },
    { id: 'building', type: 'fill-extrusion', ...src, 'source-layer': 'building', minzoom: 15, paint: { 'fill-extrusion-color': K.building, 'fill-extrusion-height': ['min', ['coalesce', ['get', 'render_height'], 5], 12], 'fill-extrusion-opacity': 0.8, 'fill-extrusion-vertical-gradient': false } },
    { id: 'road-name', type: 'symbol', ...src, 'source-layer': 'transportation_name', minzoom: 15, layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 13 }, paint: text(K.road) },
    { id: 'place-name', type: 'symbol', ...src, 'source-layer': 'poi', minzoom: 16, filter: ['<=', ['get', 'rank'], 25], layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-max-width': 8 }, paint: text(K.place) },
  ],
};
}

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
export function routeLayers(theme = 'light') {
  const K = C[theme];
  return [
  { id: 'walked', type: 'line', source: 'walked', layout: round, paint: { 'line-color': K.walked, 'line-width': 11 } },
  { id: 'left-edge', type: 'line', source: 'left', layout: round, paint: { 'line-color': K.edge, 'line-width': 18 } },
  { id: 'left', type: 'line', source: 'left', layout: round, paint: { 'line-color': K.route, 'line-width': 12 } },
  { id: 'back', type: 'line', source: 'back', paint: { 'line-color': K.back, 'line-width': 5, 'line-dasharray': [1.6, 1.2] } },
  { id: 'stops', type: 'circle', source: 'stops', paint: { 'circle-radius': 7, 'circle-color': K.stop, 'circle-stroke-color': K.stopEdge, 'circle-stroke-width': 3, 'circle-pitch-alignment': 'viewport' } },
];
}
