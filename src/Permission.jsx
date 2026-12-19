import { native, openSettings, openLocationSettings } from './lib/walk.js';

/** Asks for location and explains exactly what to do when it is refused or switched off. */
export default function Permission({ perm, source, onAllow, onDemo, why = 'This test needs your precise location while the app is open.' }) {
  const settings = native ? 'Tap Open settings, then Permissions, then Location. Choose "Allow only while using the app" and turn on "Use precise location". Come back and tap Try again.'
    : 'Tap the lock or settings icon next to the web address, allow Location, then tap Try again.';
  const text = {
    checking: 'Checking location permission…',
    starting: 'Starting GPS…',
    ask: `${why} Your walks stay on this phone. Nothing is uploaded.`,
    denied: `Location is not allowed, so GPS cannot start. ${settings}`,
    approximate: `Only approximate location was allowed. That can be off by more than a kilometre, which is useless for finding a tower. ${settings}`,
    off: 'Location is turned off on this phone. Tap Turn on location, switch it on, then come back and tap Try again.',
    unsupported: 'This browser cannot give a location. Use the TRAILMARK app on an Android phone.',
    failed: 'GPS could not start. Tap Try again. If it keeps failing, restart the phone.',
  }[perm] || '';
  const busy = perm === 'checking' || perm === 'starting';
  return (
    <section className={`perm ${['ask', 'checking', 'starting'].includes(perm) ? '' : 'perm-bad'}`}>
      <p>{text}</p>
      {perm === 'ask' && native && <p className="muted small">Android will ask next. Choose "While using the app" and keep "Precise" on. It may also ask about physical activity: that lets us count steps. You can refuse that one.</p>}
      {!busy && <button className="big go" onClick={onAllow}>{perm === 'ask' ? 'Allow location' : 'Try again'}</button>}
      {native && (perm === 'denied' || perm === 'approximate') && <button className="big" onClick={() => openSettings()}>Open settings</button>}
      {native && perm === 'off' && <button className="big" onClick={() => openLocationSettings()}>Turn on location</button>}
      {!busy && perm !== 'ask' && source !== 'demo' && onDemo && <button className="link" onClick={onDemo}>Use demo GPS instead</button>}
    </section>
  );
}
