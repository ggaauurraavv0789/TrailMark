import { useEffect, useState } from 'react';
import { listTrails, getDraft, clearDraft } from '../lib/trails.js';
import { ensureDemoTrail } from '../lib/demo.js';
import { importTrail } from '../lib/share.js';
import { draftLength } from '../lib/draft.js';
import { Sheet } from '../Sheet.jsx';
import { trailLength, metresText, isChecked, sourceText } from '../lib/format.js';
import { T, Tn, Tmade } from '../lib/i18n.js';
import Menu from '../Menu.jsx';
import { HouseMark, Wordmark } from '../brand/Logo.jsx';
import { IconRecord, IconSignal, IconFile, IconMenu, IconSearch, IconUser, IconShield, IconChevron, IconPin } from '../brand/Icons.jsx';

let offered = false;   // the unfinished walk is offered once by itself each time the app opens

/** quiet: the quick tour is open, so nothing else pops up. */
export default function Home({ go, quiet, onTour }) {
  const [trails, setTrails] = useState(null);
  const [msg, setMsg] = useState('');
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState(null), [ask, setAsk] = useState(false);
  useEffect(() => { getDraft().then((d) => { if (!d) return; setDraft(d); if (!offered) setAsk(true); offered = true; }).catch(() => {}); }, []);
  const resume = (step) => go('record', null, { draft: { ...draft, step } });
  async function dropDraft() { if (!window.confirm(T('Throw away this unfinished walk?'))) return; await clearDraft(); setDraft(null); setAsk(false); }
  async function openFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try { const t = await importTrail(JSON.parse(await f.text())); go('trail', t.id); }
    catch (err) { setMsg(err instanceof SyntaxError ? T('This file could not be read. Is it a TRAILMARK trail?') : Tmade(err.message)); }
  }
  useEffect(() => { listTrails().then(setTrails).catch(() => setTrails([])); }, []);
  const demo = async () => go('trail', await ensureDemoTrail());
  return (
    <main className="screen home">
      <header className="home-head">
        <button className="icon-btn" onClick={() => setMenu(true)} aria-label={T('Open the menu')}><IconMenu /></button>
        <HouseMark className="home-mark" />
        <Wordmark />
        <button className="icon-btn" onClick={() => go('account')} aria-label={T('Account, points and checks')}><IconUser /></button>
      </header>

      <button className="search-pill" onClick={() => go('search')}><IconSearch /><span>{T('Search a place or trail')}</span></button>

      <section className="hero-card">
        <p className="eyebrow">{T('Maps stop at the gate')}</p>
        <h1>{T('Find the right tower, first time.')}</h1>
        <p className="hero-sub">{T('Follow a path someone has walked, and a second person has checked.')}</p>
        <button className="big gold" onClick={() => (draft ? setAsk(true) : go('record'))}><IconRecord />{T('Record a trail')}</button>
      </section>

      {draft && <button className="trail-card" onClick={() => setAsk(true)}>
        <span className="tc-top"><b>{T('Unfinished walk')}</b><span className="tag">{T('Not saved yet')}</span></span>
        <span className="tc-route"><span>{draft.names.gate}</span><i aria-hidden="true" /><span>{draft.names.tower}</span></span>
      </button>}
      {draft && ask && !quiet && <Sheet title={T('Continue or save your unfinished walk?')} onClose={() => setAsk(false)}>
        <p>{draft.names.gate} → {draft.names.tower}, {metresText(draftLength(draft))}. {T('The app closed before this recording was saved.')}</p>
        <button className="big go" onClick={() => resume('walk')}>{T('Continue the walk')}</button>
        <button className="big" onClick={() => resume('review')}>{T('Look at it and save')}</button>
        <button className="link danger" onClick={dropDraft}>{T('Throw it away')}</button>
      </Sheet>}

      <section className="trails" aria-label={T('Trails on this phone')}>
        <div className="sec-head"><h2>{T('Your trails')}</h2>{trails?.length > 0 && <span className="count">{trails.length}</span>}</div>
        {trails == null && <p className="muted">{T('Loading…')}</p>}
        {trails?.length === 0 && <div className="empty"><IconPin /><p>{T('No trails yet. Record one from a society gate to a tower.')}</p></div>}
        {trails?.map((t) => (
          <button key={t.id} className="trail-card" onClick={() => go('trail', t.id)}>
            <span className="tc-top"><b>{t.demo ? Tmade(t.place) : t.place}</b>{t.demo ? <span className="badge">{T('DEMO')}</span> : <span className={`tag ${isChecked(t) ? 'tag-ok' : ''}`}>{isChecked(t) ? T('Checked') : T('New')}</span>}</span>
            <span className="tc-route"><span>{t.gate}</span><i aria-hidden="true" /><span>{t.tower}</span></span>
            <span className="muted small">{metresText(trailLength(t))} · {Tn((t.stops || []).length, '{n} photo', '{n} photos')}{sourceText(t) && ` · ${sourceText(t)}`}</span>
          </button>
        ))}
      </section>

      <section className="tools" aria-label={T('More')}>
        <h2>{T('Tools')}</h2>
        <button className="tool" onClick={() => go('gps')}><IconSignal /><span><b>{T('GPS test')}</b><small>{T('Walk a route 5 times to see how well GPS works there')}</small></span><IconChevron /></button>
        <button className="tool" onClick={() => go('guard')}><IconShield /><span><b>{T('Guard screen')}</b><small>{T("For the gate guard's phone")}</small></span><IconChevron /></button>
        <label className="tool file-btn"><IconFile /><span><b>{T('Open a shared trail')}</b><small>{T('A trail file sent by another rider')}</small></span><IconChevron /><input type="file" accept=".json,application/json" onChange={openFile} hidden /></label>
        {msg && <p className="err" role="alert">{msg}</p>}
        <button className="tool" onClick={() => go('account')}><IconUser /><span><b>{T('Account, points and checks')}</b><small>{T('Sign in to ask for checks and earn points')}</small></span><IconChevron /></button>
      </section>
      <p className="foot">Team Cyprus · iQOO Builders Cup 2026</p>
      {menu && <Menu onClose={() => setMenu(false)} onSample={demo} onTour={onTour} go={go} />}
    </main>
  );
}
