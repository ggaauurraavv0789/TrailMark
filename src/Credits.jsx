import { T } from './lib/i18n.js';

const A = ({ to, children }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;

/** Who made the map, the place search and the routes. The licences ask for this, so it must always stay in the app. */
export function MapCredits() {
  return <>
    {T('Street map')}: <A to="https://openfreemap.org">OpenFreeMap</A>, <A to="https://www.openmaptiles.org/">© OpenMapTiles</A>, <A to="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</A>.{' '}
    {T('Place search')}: <A to="https://photon.komoot.io">Photon</A>, <A to="https://nominatim.org">Nominatim</A>. {T('Walking and road routes')}: <A to="https://routing.openstreetmap.de/about.html">FOSSGIS</A>.{' '}
    <A to="https://www.openstreetmap.org/fixthemap">{T('Fix the map')}</A>
  </>;
}

/** The small ⓘ in the corner of a map. Closed until tapped. */
export default function CreditButton() {
  return (
    <details className="map-credit">
      <summary aria-label={T('Map data credits')}><i aria-hidden="true">i</i></summary>
      <p><MapCredits /></p>
    </details>
  );
}
