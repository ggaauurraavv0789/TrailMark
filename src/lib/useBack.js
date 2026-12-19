import { useEffect, useRef } from 'react';
import { guardBack } from './walk.js';

const open = []; let off = null;
/** Adds a handler on top of the others. Only the newest one hears the Back button. Returns a function that takes it away. */
export function onBack(fn) {
  open.push(fn); off ||= guardBack(() => open.at(-1)?.());
  return () => { open.splice(open.lastIndexOf(fn), 1); if (!open.length) { off?.(); off = null; } };
}

/** The phone's Back button calls `fn` while this screen is open, instead of closing the app. */
export function useBack(fn) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => onBack(() => ref.current?.()), []);
}
