// Reads signs on the phone. The APK uses Google ML Kit; a browser uses Tesseract. Neither needs internet.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { places } from './signs.js';
const SignReader = registerPlugin('SignReader');
let worker, native = Capacitor.isNativePlatform();
export let engine = native ? 'ML Kit' : 'Tesseract';
async function web() {
  if (!worker) worker = (async () => {
    const { createWorker, PSM } = await import('tesseract.js');
    const base = new URL('ocr/', document.baseURI).href;
    const w = await createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: false, workerBlobURL: false });
    await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, user_defined_dpi: '300' });
    return w;
  })().catch((e) => { worker = null; throw e; });
  return worker;
}
export const warmUp = () => (native ? Promise.resolve() : web());
export async function readText(canvas) {
  const t0 = performance.now();
  if (native) {
    try { const { text } = await SignReader.read({ image: canvas.toDataURL('image/jpeg', 0.85).split(',')[1] }); return { text, ms: Math.round(performance.now() - t0) }; }
    catch (e) { console.warn('ML Kit failed, using Tesseract', e); native = false; engine = 'Tesseract'; }
  }
  // Tesseract misses light text on dark boards, so read the picture both ways.
  const w = await web(); let text = '';
  for (const flip of [false, true]) { text += (await w.recognize(prepare(canvas, flip))).data.text + '\n'; if (places(text).length) break; }
  return { text, ms: Math.round(performance.now() - t0) };
}
function prepare(src, flip) {
  const c = toCanvas(src, 720), g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256), n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) hist[(d[i] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8)]++;
  let lo = 0, hi = 255, a = 0; while ((a += hist[lo]) < n * 0.02) lo++; a = 0; while ((a += hist[hi]) < n * 0.02) hi--;
  const k = 255 / Math.max(40, hi - lo);
  for (let i = 0; i < d.length; i += 4) { let v = Math.max(0, Math.min(255, (d[i] - lo) * k)); d[i] = d[i + 1] = d[i + 2] = flip ? 255 - v : v; }
  g.putImageData(im, 0, 0); return c;
}
/** Draws a video frame or image onto a canvas, no side longer than max. */
export function toCanvas(src, max = 960) {
  const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height, k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
}
export const toPhoto = (src) => toCanvas(src, 900).toDataURL('image/jpeg', 0.72);
