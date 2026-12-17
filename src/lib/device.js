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
export async function speak(text, lang) {
  const l = lang === 'hi' ? 'hi-IN' : 'en-IN';
  try {
    if (native) { await TextToSpeech.stop().catch(() => {}); await TextToSpeech.speak({ text, lang: l, rate: 0.95 }); }
    else if (window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = l; speechSynthesis.speak(u); }
  } catch (e) { console.warn('voice', e); }
}
export const buzz = (kind) => (kind === 'wrong' ? Haptics.notification({ type: NotificationType.Error }) : kind === 'right' ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light })).catch(() => {});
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
