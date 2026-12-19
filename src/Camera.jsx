import { useEffect, useRef, useState } from 'react';
import { T } from './lib/i18n.js';
import { readText, toCanvas, toPhoto, warmUp } from './lib/ocr.js';
import { checkSign, vote } from './lib/signs.js';
export function useCamera() {
  const ref = useRef(null), [err, setErr] = useState(''), [ready, setReady] = useState(false);
  useEffect(() => {
    let s, gone = false;
    (async () => {
      try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); if (gone) return s.getTracks().forEach((t) => t.stop()); ref.current.srcObject = s; await ref.current.play(); setReady(true); }
      catch (e) { if (!gone) setErr(e.name === 'NotAllowedError' ? T('Allow camera access in your phone settings, then try again.') : T('The camera did not open. Close other camera apps and try again.')); }
    })();
    return () => { gone = true; s?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return { ref, err, ready };
}
/** One photo and the text in it. sharp: reads a bigger picture, for small print. */
export function Snap({ onPhoto, onCancel, title, wait, sharp }) {
  const { ref, err, ready } = useCamera(), [busy, setBusy] = useState(false);
  useEffect(() => { warmUp().catch(() => {}); }, []);
  const take = async () => { setBusy(true); const c = toCanvas(ref.current, sharp ? 1600 : undefined); const photo = toPhoto(c); let text = ''; try { text = (await readText(c)).text; } catch (e) { console.warn(e); } onPhoto({ photo, text }); };
  return <div className="cam"><video ref={ref} playsInline muted />{err && <p className="camerr">{err}</p>}<div className="camtop"><button className="ghost" onClick={onCancel}>{T('Close')}</button><b>{title}</b></div><div className="cambot">{busy ? <p>{wait || T('Reading the sign…')}</p> : <button className="shutter" aria-label={T('Take photo')} disabled={!ready} onClick={take} />}</div></div>;
}
/** Keeps reading until two readings agree, or gives up honestly. */
export function Check({ expected, routeSigns, onResult, onCancel }) {
  const { ref, err, ready } = useCamera(), [last, setLast] = useState('');
  useEffect(() => {
    if (!ready) return; let stop = false;
    (async () => {
      const got = [], ms = []; let broken = false; const t0 = Date.now();
      while (!stop && got.length < 8 && Date.now() - t0 < 12000) {
        let r; try { r = await readText(toCanvas(ref.current)); } catch (e) { console.warn(e); broken = true; break; }
        if (stop) return; ms.push(r.ms); const c = checkSign(expected, r.text, routeSigns); got.push(c); setLast(c.seen ? T('I can read: {seen}', { seen: c.seen }) : T('Looking for a sign…'));
        const v = vote(got); if (v) return onResult({ ...v, ms: Math.round(ms.reduce((a, b) => a + b) / ms.length) });
        await new Promise((f) => setTimeout(f, 60));
      }
      if (!stop) { const best = [...got].reverse().find((g) => g.reason !== 'notext' && g.verdict === 'unsure') || { reason: broken ? 'engine' : 'notext' }; onResult({ ...best, verdict: 'unsure', ms: ms.length ? Math.round(ms.reduce((a, b) => a + b) / ms.length) : 0 }); }
    })();
    return () => { stop = true; };
  }, [ready]);
  return <div className="cam"><video ref={ref} playsInline muted />{err && <p className="camerr">{err}</p>}<div className="reticle" /><div className="camtop"><button className="ghost" onClick={onCancel}>{T('Close')}</button><b>{T('Point at {tower}', { tower: expected })}</b></div><div className="cambot"><p aria-live="polite">{last || T('Starting…')}</p></div></div>;
}
