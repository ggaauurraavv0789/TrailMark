import { Line } from './geo.js';
import { getLang } from './i18n.js';
import { counts } from './checks.js';
export const trailLength = (t) => (t?.line?.length > 1 ? new Line(t.line).len : 0);
export const metresText = (m) => (m == null ? '?' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
export const dateText = (t) => new Date(t).toLocaleDateString(getLang() === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'short' });
/** New until someone other than the maker has passed confirms(), on a phone or on the server. */
export const isChecked = (t) => t?.serverStatus === 'checked' || !!t?.checks?.some((c) => c.ok && counts(t, c));
/** Seconds as 2:05. */
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
