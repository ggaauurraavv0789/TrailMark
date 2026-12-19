import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
const native = Capacitor.isNativePlatform();
export async function deviceInfo() {
  try { const i = await Device.getInfo(); const s = `${i.manufacturer || ''} ${i.name || ''} ${i.model || ''}`; const os = i.osVersion ? `${i.operatingSystem === 'android' ? 'Android' : i.operatingSystem} ${i.osVersion}` : ''; return { label: s.trim(), brand: /iqoo/i.test(s) ? 'iQOO' : i.manufacturer || '', os }; } catch { return { label: '', brand: '', os: '' }; }
}
/** About how long a text takes to say. */
export const speechMs = (text) => 1000 + text.length * 80;
/** Stops what is being said and says this. Ends when the speech ends. Some phones and browsers never report the end, so it never waits much longer than the text needs. */
export async function speak(text, lang) {
  const l = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const limit = new Promise((ok) => { setTimeout(ok, speechMs(text) * 1.5); });
  try {
    if (native) { await TextToSpeech.stop().catch(() => {}); await Promise.race([TextToSpeech.speak({ text, lang: l, rate: 0.95 }), limit]); }
    else if (window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = l; const end = new Promise((ok) => { u.onend = u.onerror = ok; }); speechSynthesis.speak(u); await Promise.race([end, limit]); }
  } catch (e) { console.warn('voice', e); }
}
/** A long shake, for the Impact check-in countdown. */
export const shake = () => (mayBuzz() ? Haptics.vibrate({ duration: 600 }).catch(() => {}) : Promise.resolve());
/** A very short tick under the finger, for Save, Scan and Skip. */
export const tap = () => (mayBuzz() ? Haptics.vibrate({ duration: 15 }).catch(() => {}) : Promise.resolve());
// A browser refuses to vibrate before the first tap, and logs a warning.
const mayBuzz = () => native || navigator.userActivation?.hasBeenActive !== false;
export const buzz = (kind) => (!mayBuzz() ? Promise.resolve() : kind === 'wrong' ? Haptics.notification({ type: NotificationType.Error }) : kind === 'right' ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light })).catch(() => {});
export async function shareBundle(bundle, fileName) {
  const json = JSON.stringify(bundle);
  if (native) {
    const { uri } = await Filesystem.writeFile({ path: fileName, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: 'TRAILMARK trails', files: [uri] }); return;
  }
  const file = new File([json], fileName, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'TRAILMARK trails' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }   // refused (for example, no recent tap): download instead
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = fileName; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
