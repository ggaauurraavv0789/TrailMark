import { useEffect, useRef, useState } from 'react';
import { T } from './lib/i18n.js';
import { readText, toCanvas, toPhoto, warmUp } from './lib/ocr.js';
import { checkSign, vote } from './lib/signs.js';
import { get, set } from './lib/db.js';
import { native, openSettings } from './lib/walk.js';
import { useBack } from './lib/useBack.js';

/** Says why the camera is needed before the phone asks for it, the first time only. */
export function CameraReason({ title, onCancel, children }) {
  useBack(onCancel);                         // Back closes the camera, not the screen behind it
  const [ok, setOk] = useState(null);       // null: looking, false: explain first
  useEffect(() => { get('cameraAsked', false).then(setOk).catch(() => setOk(true)); }, []);
  if (ok) return children;
  if (ok == null) return <div className="cam" />;
  return (
    <main className="screen">
      <header className="bar"><button className="link" onClick={onCancel}>← {T('Back')}</button><h1>{title || T('Camera')}</h1></header>
      <section className="perm"><p>{T('The camera is for photos of the path, short clips without sound and reading signs. Pictures stay on this phone until you share the trail.')}</p>
        <button className="big go" onClick={() => { set('cameraAsked', true).catch(() => {}); setOk(true); }}>{T('Open the camera')}</button><button className="big" onClick={onCancel}>{T('Not now')}</button></section>
    </main>
  );
}
/** Why the camera is not showing, with a way to the settings when it was refused. */
export const CameraError = ({ err, refused }) => <div className="camerr"><p>{err}</p>{refused && native && <button className="big" onClick={() => openSettings()}>{T('Open settings')}</button>}</div>;
export function useCamera() {
  const ref = useRef(null), [err, setErr] = useState(''), [refused, setRefused] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => {
    let s, gone = false;
    (async () => {
      try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false }); if (gone) return s.getTracks().forEach((t) => t.stop()); ref.current.srcObject = s; await ref.current.play(); setReady(true); }
      catch (e) { if (!gone) setRefused(e.name === 'NotAllowedError'); if (!gone) setErr(e.name === 'NotAllowedError' ? T('Allow camera access in your phone settings, then try again.') : T('The camera did not open. Close other camera apps and try again.')); }
    })();
    return () => { gone = true; s?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return { ref, err, refused, ready };
}
/** One photo and the text in it. sharp: reads a bigger picture, for small print. */
export const Snap = (p) => <CameraReason title={p.title} onCancel={p.onCancel}><SnapView {...p} /></CameraReason>;
function SnapView({ onPhoto, onCancel, title, wait, sharp }) {
  const { ref, err, refused, ready } = useCamera(), [busy, setBusy] = useState(false);
  useEffect(() => { warmUp().catch(() => {}); }, []);
  const take = async () => { setBusy(true); const c = toCanvas(ref.current, sharp ? 1600 : undefined); const photo = toPhoto(c); let text = ''; try { text = (await readText(c)).text; } catch (e) { console.warn(e); } onPhoto({ photo, text }); };
  return <div className="cam"><video ref={ref} playsInline muted />{err && <CameraError err={err} refused={refused} />}<div className="camtop"><button className="ghost" onClick={onCancel}>{T('Close')}</button><b>{title}</b></div><div className="cambot">{busy ? <p>{wait || T('Reading the sign…')}</p> : <button className="shutter" aria-label={T('Take photo')} disabled={!ready} onClick={take} />}</div></div>;
}
/** Keeps reading until two readings agree, or gives up honestly. */
export const Check = (p) => <CameraReason title={T('Check the tower sign')} onCancel={p.onCancel}><CheckView {...p} /></CameraReason>;
function CheckView({ expected, routeSigns, onResult, onCancel }) {
  const { ref, err, refused, ready } = useCamera(), [last, setLast] = useState('');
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
  return <div className="cam"><video ref={ref} playsInline muted />{err && <CameraError err={err} refused={refused} />}<div className="reticle" /><div className="camtop"><button className="ghost" onClick={onCancel}>{T('Close')}</button><b>{T('Point at {tower}', { tower: expected })}</b></div><div className="cambot"><p aria-live="polite">{err ? '' : last || T('Starting…')}</p></div></div>;
}
