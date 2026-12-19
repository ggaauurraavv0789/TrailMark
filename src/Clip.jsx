import { useEffect, useRef, useState } from 'react';
import { T } from './lib/i18n.js';
import { useCamera, CameraReason, CameraError } from './Camera.jsx';

export const CLIP_SECONDS = 5;
const TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

/** Records a 5-second clip from the live back camera, with no sound. */
export const ClipRecorder = (p) => <CameraReason title={p.title} onCancel={p.onCancel}><ClipView {...p} /></CameraReason>;
function ClipView({ title, onClip, onCancel }) {
  const { ref, err, refused, ready } = useCamera();
  const [left, setLeft] = useState(null), rec = useRef(null);
  const supported = typeof MediaRecorder !== 'undefined';
  useEffect(() => () => { try { rec.current?.stop(); } catch { /* already stopped */ } }, []);
  function start() {
    const stream = ref.current?.srcObject; if (!stream) return;
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
    const r = new MediaRecorder(new MediaStream(stream.getVideoTracks()), mimeType ? { mimeType, videoBitsPerSecond: 1_200_000 } : undefined);
    const parts = []; rec.current = r;
    r.ondataavailable = (e) => e.data.size && parts.push(e.data);
    r.onstop = () => { if (parts.length) onClip(new Blob(parts, { type: r.mimeType || 'video/webm' })); };
    r.start(); setLeft(CLIP_SECONDS);
    let n = CLIP_SECONDS; const t = setInterval(() => { n--; setLeft(n); if (n <= 0) { clearInterval(t); r.stop(); } }, 1000);
  }
  return (
    <div className="cam"><video ref={ref} playsInline muted />
      {(err || !supported) && <CameraError err={err || T('This phone cannot record clips here. Take a photo instead.')} refused={refused} />}
      <div className="camtop"><button className="ghost" onClick={onCancel}>{T('Close')}</button><b>{title}</b></div>
      <div className="cambot">{left == null
        ? <button className="shutter rec-dot" aria-label={T('Record a 5-second clip')} disabled={!ready || !supported} onClick={start} />
        : <p className="clip-left">{T('Recording…')} {left}</p>}</div>
    </div>
  );
}

/** Plays a saved clip on a loop, muted. */
export function ClipPlayer({ blob, label }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { if (!blob) return undefined; const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url ? <video className="clip" src={url} autoPlay loop muted playsInline controls aria-label={label} /> : null;
}
