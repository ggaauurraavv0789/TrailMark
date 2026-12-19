import { useEffect, useRef } from 'react';
import { guardBack } from './walk.js';

/** The phone's Back button calls `fn` while this screen is open, instead of closing the app. */
export function useBack(fn) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => guardBack(() => ref.current?.()), []);
}
