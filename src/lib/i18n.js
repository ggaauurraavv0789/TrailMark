// App text. t('English text {x}', { x }) gives the text in the chosen language; English is the key, so nothing can go missing.
import { HI } from './hindi.js';

let lang = 'en';
const subs = new Set();
export const getLang = () => lang;
export function setLang(l) { lang = l === 'hi' ? 'hi' : 'en'; if (typeof document !== 'undefined') document.documentElement.lang = lang; subs.forEach((f) => f(lang)); }
export const onLang = (f) => { subs.add(f); return () => subs.delete(f); };

export function t(text, vars) {
  const s = (lang === 'hi' && HI[text]) || text;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : s;
}
