import { useEffect, useRef, useState } from 'react';
import { HouseMark, Wordmark } from './brand/Logo.jsx';
import { IconClose, IconMoon, IconLanguage, IconPlay, IconInfo, IconChevron, IconRoute, IconShield } from './brand/Icons.jsx';
import { MapCredits } from './Credits.jsx';
import { T, getLang, setLang } from './lib/i18n.js';
import { useTheme, setTheme } from './lib/theme.js';
import { get, set } from './lib/db.js';
import { useBack } from './lib/useBack.js';

/** Side menu on Home: theme, language, a sample walk and About. Choices are remembered. */
export default function Menu({ onClose, onSample, onTour, go }) {
  const theme = useTheme(), box = useRef(null), [about, setAbout] = useState(false), hi = getLang() === 'hi';
  useBack(onClose);
  useEffect(() => {
    const was = document.activeElement; box.current?.querySelector('button')?.focus();
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const all = [...box.current.querySelectorAll('button, a')], first = all[0], last = all.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key); return () => { document.removeEventListener('keydown', key); was?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Changes the app text, and the voice too unless the voice is off. */
  async function language() { const next = hi ? 'en' : 'hi'; setLang(next); if ((await get('voice', next)) !== 'off') await set('voice', next); }
  return (
    <div className="menu-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <nav ref={box} className="menu" role="dialog" aria-modal="true" aria-label={T('Menu')}>
        <div className="menu-head"><HouseMark className="home-mark" /><Wordmark /><button className="icon-btn" onClick={onClose} aria-label={T('Close menu')}><IconClose /></button></div>
        <button className="menu-row" role="switch" aria-checked={theme === 'dark'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><IconMoon /><span><b>{T('Dark theme')}</b><small>{theme === 'dark' ? T('On') : T('Off')}</small></span><i className="switch" aria-hidden="true" /></button>
        <button className="menu-row" role="switch" aria-checked={hi} aria-label="English / हिंदी" onClick={language}><IconLanguage /><span><b>{T('Language')}</b><small><span className={hi ? '' : 'on'}>English</span> / <span className={hi ? 'on' : ''}>हिंदी</span></small></span><i className="switch" aria-hidden="true" /></button>
        <button className="menu-row" onClick={onSample}><IconPlay /><span><b>{T('Try a sample walk (simulated)')}</b><small>{T('Works indoors. This is not real GPS.')}</small></span><IconChevron /></button>
        <button className="menu-row" onClick={() => { onClose(); onTour(); }}><IconRoute /><span><b>{T('Replay quick tour')}</b></span><IconChevron /></button>
        <button className="menu-row" onClick={() => go('safety')}><IconShield /><span><b>{T('Impact check-in (prototype)')}</b><small>{T('Helps riders, does not replace 112.')}</small></span><IconChevron /></button>
        <button className="menu-row" onClick={() => go('safetytest', 'pothole')}><IconPlay /><span><b>{T('Test: pothole (ignored)')}</b></span><IconChevron /></button>
        <button className="menu-row" onClick={() => go('safetytest', 'crash')}><IconPlay /><span><b>{T('Test: crash check-in')}</b></span><IconChevron /></button>
        <button className="menu-row" aria-expanded={about} onClick={() => setAbout(!about)}><IconInfo /><span><b>{T('About')}</b></span><IconChevron /></button>
        {about && <div className="menu-about">
          <p>{T('TRAILMARK guides riders from the society gate to the right tower, along a path someone has walked.')}</p>
          <p>{T('This is a student prototype. Follow signs and the guard over the app.')}</p>
          <p>{T('When you ride to the gate, or leave the path with internet on, your position is sent to a free route service (FOSSGIS) to find the way.')}</p>
          <p>{T('After a possible crash, Impact check-in opens a help card with buttons to alert or call people. It never sends or calls by itself. It does not replace 112.')}</p>
          <p>{T('What you type in the search goes to a free OpenStreetMap search service (Photon, and Nominatim when you press Enter), with your rough area so near places come first. Your trail names are only searched on this phone.')}</p>
          <p className="muted small"><b>{T('Map data credits')}.</b> <MapCredits /></p>
          <p className="muted small">Team Cyprus · iQOO Builders Cup 2026</p>
        </div>}
      </nav>
    </div>
  );
}
