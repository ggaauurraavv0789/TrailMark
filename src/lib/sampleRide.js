// The road part of the sample walk, kept in the app so the sample needs no internet and asks no route server.
// Roads: FOSSGIS route, © OpenStreetMap contributors. The last 50 m, from the road to the made-up gate, are drawn by us.
import { demoLine } from './sim.js';
import { readRide } from './ride.js';

const ROAD = [[23.029142, 72.516694], [23.029102, 72.51668], [23.028683, 72.516555], [23.028085, 72.516373], [23.027832, 72.516295], [23.027826, 72.516352], [23.027741, 72.516864], [23.027719, 72.517013], [23.027716, 72.517144], [23.027759, 72.517407], [23.027949, 72.518322], [23.028002, 72.518705], [23.027992, 72.518829], [23.02794, 72.51904], [23.02792, 72.519124], [23.027868, 72.519336], [23.02784, 72.519692], [23.028014, 72.519718], [23.028486, 72.519941], [23.02896, 72.520085], [23.029063, 72.520127], [23.029167, 72.520169], [23.029419, 72.52027], [23.029857, 72.520439]];
export const ridePoints = [...ROAD.map(([lat, lng]) => ({ lat, lng })), demoLine[0]];
const step = (distance, duration, type, modifier, location) => ({ distance, duration, name: '', maneuver: { type, modifier, location } });

/** The sample route, read the same way as an answer from the route server. */
export const sampleRide = () => readRide({ code: 'Ok', routes: [{ duration: 88, geometry: { coordinates: ridePoints.map((p) => [p.lng, p.lat]) }, legs: [{ steps: [
  step(151, 20, 'depart', undefined, [72.516694, 23.029142]), step(354, 28, 'turn', 'left', [72.516295, 23.027832]), step(285, 40, 'turn', 'left', [72.519692, 23.02784]), step(0, 0, 'arrive', undefined, [demoLine[0].lng, demoLine[0].lat]),
] }] }] });
