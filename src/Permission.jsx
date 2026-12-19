import { T } from './lib/i18n.js';
import { native, openSettings, openLocationSettings } from './lib/walk.js';

/**
 * Asks for location and explains exactly what to do when it is refused or switched off.
 * follow: for the follow screen, which asks about steps later and may ask a route server for the way.
 */
export default function Permission({ perm, source, onAllow, onDemo, follow, why = T('This test needs your precise location while the app is open.') }) {
  const settings = native ? T('Tap Open settings, then Permissions, then Location. Choose "Allow only while using the app" and turn on "Use precise location". Come back and tap Try again.')
    : T('Tap the lock or settings icon next to the web address, allow Location, then tap Try again.');
  const text = {
    checking: T('Checking location permission…'),
    starting: T('Starting GPS…'),
    ask: `${why} ${follow ? T('Your walks stay on this phone. Only when the app needs a street route is your position sent to a free route service.') : T('Your walks stay on this phone. Nothing is uploaded.')}`,
    denied: `${T('Location is not allowed, so GPS cannot start.')} ${settings}`,
    approximate: `${T('Only approximate location was allowed. That can be off by more than a kilometre, which is useless for finding a tower.')} ${settings}`,
    off: T('Location is turned off on this phone. Tap Turn on location, switch it on, then come back and tap Try again.'),
    unsupported: T('This browser cannot give a location. Use the TRAILMARK app on an Android phone.'),
    failed: T('GPS could not start. Tap Try again. If it keeps failing, restart the phone.'),
  }[perm] || '';
  const busy = perm === 'checking' || perm === 'starting';
  return (
    <section className={`perm ${['ask', 'checking', 'starting'].includes(perm) ? '' : 'perm-bad'}`}>
      <p>{text}</p>
      {perm === 'ask' && native && <p className="muted small">{follow ? T('Android will ask next. Choose "While using the app" and keep "Precise" on.') : T('Android will ask next. Choose "While using the app" and keep "Precise" on. It may also ask about physical activity: that lets us count steps. You can refuse that one.')}</p>}
      {!busy && <button className="big go" onClick={onAllow}>{perm === 'ask' ? T('Allow location') : T('Try again')}</button>}
      {native && (perm === 'denied' || perm === 'approximate') && <button className="big" onClick={() => openSettings()}>{T('Open settings')}</button>}
      {native && perm === 'off' && <button className="big" onClick={() => openLocationSettings()}>{T('Turn on location')}</button>}
      {!busy && perm !== 'ask' && source !== 'demo' && onDemo && <button className="link" onClick={onDemo}>{T('Use demo GPS instead')}</button>}
    </section>
  );
}
