// App text. T('English text {x}', { x }) gives the text in the chosen language. The English text is the key.
import { HI } from './hindi.js';

let lang = 'en';
try { lang = localStorage.getItem('lang') === 'hi' ? 'hi' : 'en'; } catch { /* no storage */ }
const subs = new Set();
const tell = () => { if (typeof document !== 'undefined') document.documentElement.lang = lang; };
tell();
export const getLang = () => lang;
export function setLang(l) { lang = l === 'hi' ? 'hi' : 'en'; try { localStorage.setItem('lang', lang); } catch { /* not saved */ } tell(); subs.forEach((f) => f(lang)); }
export const onLang = (f) => { subs.add(f); return () => subs.delete(f); };
const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m) : s);

export const T = (text, vars) => fill((lang === 'hi' && HI[text]) || text, vars);
/** For one or many: Tn(2, '{n} photo', '{n} photos'). */
export const Tn = (n, one, many, vars) => T(n === 1 ? one : many, { n, ...vars });

// Text that arrives already filled in, such as "Stayed on 92% of the path" from shared code or a message from the server.
let patterns = null;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function Tmade(text) {
  if (lang !== 'hi' || !text) return text;
  if (HI[text]) return HI[text];
  patterns ||= Object.keys(HI).filter((k) => /\{\w+\}/.test(k)).map((k) => ({ k, names: [...k.matchAll(/\{(\w+)\}/g)].map((m) => m[1]), re: new RegExp(`^${k.split(/\{\w+\}/).map(esc).join('(.+?)')}$`) }));
  for (const p of patterns) { const m = text.match(p.re); if (m) return fill(HI[p.k], Object.fromEntries(p.names.map((n, i) => [n, m[i + 1]]))); }
  return text;
}
