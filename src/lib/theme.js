// Light or dark. Follows the phone until someone chooses in the side menu; the choice is remembered.
import { useEffect, useState } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { nightMode } from './walk.js';

const phone = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const subs = new Set();
let choice = null;                                           // 'light', 'dark', or null to follow the phone
try { const s = localStorage.getItem('theme'); if (s === 'light' || s === 'dark') choice = s; } catch { /* no storage */ }

export const getTheme = () => choice ?? (phone?.matches ? 'dark' : 'light');
function apply() {
  const t = getTheme();
  if (typeof document !== 'undefined') { document.documentElement.dataset.theme = t; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0B1F17' : '#F3F6F2'); }
  // The clock and icons at the top of the phone must stay readable.
  if (Capacitor.isNativePlatform()) SystemBars.setStyle({ style: t === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  if (choice) nightMode(t === 'dark');
  subs.forEach((f) => f(t));
}
export function setTheme(t) { choice = t; try { localStorage.setItem('theme', t); } catch { /* not saved */ } apply(); }
phone?.addEventListener?.('change', () => { if (!choice) apply(); });
apply();

export function useTheme() { const [t, set] = useState(getTheme); useEffect(() => { subs.add(set); set(getTheme()); return () => subs.delete(set); }, []); return t; }

/** Colours for the drawings made on a canvas: the offline map, recorded walks and the 3D view. */
export const DRAW = {
  light: { ground: '#F3F6F2', grid: '#DCE5DE', text: '#4F6157', route: '#F5B800', edge: '#8A6200', walked: '#8B9690', back: '#C2410C', stop: '#FFFFFF', stopEdge: '#14432E', halo: '#FFFFFF', other: '#2F6DB5', live: '#13703F', walls: ['#DDE6DF', '#C9D6CD', '#EEF3EF'], wallEdge: '#8FA398', walks: ['#14432E', '#2F6DB5', '#B77900', '#8A4FB8', '#C23B3B'] },
  dark: { ground: '#0B1F17', grid: '#1B382B', text: '#A9C0B2', route: '#F5B800', edge: '#6B4E00', walked: '#5E7469', back: '#FF8A65', stop: '#EAF2EC', stopEdge: '#0B1F17', halo: '#0B1F17', other: '#8CC8F0', live: '#6EE7B7', walls: ['#2F5A47', '#24493A', '#3A6B55'], wallEdge: '#7FA392', walks: ['#FFFFFF', '#8CC8F0', '#F5B800', '#C9A3E8', '#FF9B9B'] },
};
