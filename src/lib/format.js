import { Line } from './geo.js';
import { getLang } from './i18n.js';
export const trailLength = (t) => (t?.line?.length > 1 ? new Line(t.line).len : 0);
export const metresText = (m) => (m == null ? '?' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
export const dateText = (t) => new Date(t).toLocaleDateString(getLang() === 'hi' ? 'hi-IN' : 'en-GB', { day: 'numeric', month: 'short' });
/** New until someone other than the maker has passed confirms(). */
export const isChecked = (t) => !!t?.checks?.some((c) => c.ok && c.by && c.by !== t.createdBy);
/** Seconds as 2:05. */
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
