import { T } from './lib/i18n.js';

/** GPS accuracy in a few characters. */
export function GpsChip({ live }) {
  const { fix, fresh, state, age } = live;
  return <span className={`gps-chip gps-${state}`} role="status"><i aria-hidden="true" />{fix?.mock ? T('Fake GPS is on') : fresh ? `GPS ±${Math.round(fix.acc)} m` : fix ? T('No GPS for {s} s', { s: age }) : T('Waiting for GPS…')}</span>;
}
