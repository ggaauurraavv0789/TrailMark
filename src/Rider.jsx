import { memo, useEffect, useRef } from 'react';
import { ManRide, ManRun, ManStand, ManWalk } from './brand/Icons.jsx';

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The round marker for the person on the map. pose: 'ride', 'walk', 'run' or 'stand'. lost: off the path, so amber.
 * All four drawings are always there and cross-fade; the movement is CSS only. It draws again only when the pose or lost changes.
 */
export default memo(function Rider({ pose, lost }) {
  const box = useRef(null), before = useRef(pose);
  useEffect(() => {
    // Getting off the bike: a short pop.
    if (before.current === 'ride' && pose !== 'ride' && !calm()) box.current.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.35)', offset: 0.4 }, { transform: 'scale(.94)', offset: 0.75 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' });
    before.current = pose;
  }, [pose]);
  return <div ref={box} className={`rider ${lost ? 'rider-lost' : ''}`} data-pose={pose} aria-hidden="true"><ManRide /><ManWalk /><ManRun /><ManStand /></div>;
});

/** The direction: a beam with a tip, on the ground around the marker, pointing up. Whoever shows it turns it. */
export const BEAM = '<svg viewBox="-70 -70 140 140" width="140" height="140" aria-hidden="true"><defs><radialGradient id="beam" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="66"><stop offset=".35" stop-color="currentColor" stop-opacity=".6"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs><path d="M0 0L-34 -56A66 66 0 0 1 34 -56Z" fill="url(#beam)"/><path class="tip" d="M0 -63L14 -42Q0 -48 -14 -42Z" fill="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>';
