// TRAILMARK brand, drawn as SVG so the splash can animate each part. Colours: forest green and road gold.
// On the dark theme the green parts turn pale, so they stay visible. --logo and --logo-in are set in styles.css.
import { T } from '../lib/i18n.js';
const FOREST = 'var(--logo)', INNER = 'var(--logo-in)', GOLD = '#F5B800';

/** The house, road and rider. Parts have class names so the splash can move them. */
export function HouseMark({ className = '', title }) {
  return (
    <svg className={`mark ${className}`} viewBox="0 0 240 200" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id="tm-door" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFE680" /><stop offset="1" stopColor={GOLD} /></linearGradient>
      </defs>
      <g className="m-house">
        <rect x="170" y="26" width="15" height="30" rx="2" fill={FOREST} />
        <path d="M58 88 L140 24 L222 88" fill="none" stroke={FOREST} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M84 92 L140 48 L196 92 V152 H84 Z" fill={FOREST} />
        <g className="m-window"><rect x="96" y="98" width="28" height="26" rx="2" fill={GOLD} /><path d="M110 98 V124 M96 111 H124" stroke={INNER} strokeWidth="3.5" /></g>
        <rect className="m-door" x="138" y="82" width="50" height="70" rx="3" fill="url(#tm-door)" />
        <rect x="132" y="150" width="62" height="7" rx="2" fill={FOREST} />
        <circle cx="72" cy="140" r="11" fill={FOREST} /><circle cx="62" cy="146" r="8" fill={FOREST} /><circle cx="207" cy="146" r="8" fill={FOREST} />
      </g>
      <g className="m-road">
        <path d="M2 198 C 52 198, 40 168, 92 166 S 138 160, 150 156" fill="none" stroke={FOREST} strokeWidth="20" strokeLinecap="round" />
        <path className="m-stripe" pathLength="1" d="M2 198 C 52 198, 40 168, 92 166 S 138 160, 150 156" fill="none" stroke={GOLD} strokeWidth="4.5" strokeLinecap="round" />
      </g>
      <g className="m-rider"><g transform="translate(158 151)">
        <g className="m-leg-a"><path d="M-3 -24 L-6 0" stroke={FOREST} strokeWidth="5.5" strokeLinecap="round" /></g>
        <g className="m-leg-b"><path d="M3 -24 L6 0" stroke={FOREST} strokeWidth="5.5" strokeLinecap="round" /></g>
        <rect x="-17" y="-50" width="11" height="19" rx="3" fill={FOREST} stroke={GOLD} strokeWidth="1.2" />
        <rect x="-7" y="-50" width="14" height="28" rx="5" fill={FOREST} />
        <circle cx="1" cy="-58" r="6.5" fill={FOREST} />
        <path d="M-5 -62 Q1 -70 8 -62 L12 -61" fill={FOREST} stroke={FOREST} strokeWidth="3" strokeLinecap="round" />
        <rect x="-1" y="-39" width="12" height="10" rx="1.5" fill="#C98F00" stroke={INNER} strokeWidth="1.5" />
        <g className="m-arm"><path d="M4 -46 L13 -55 L17 -66" fill="none" stroke={FOREST} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></g>
      </g></g>
      <g className="m-knock" stroke={INNER} strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M178 78 l5 -4" /><path d="M180 86 l6 0" /><path d="M178 94 l5 4" />
      </g>
    </svg>
  );
}

/** The A of TRAILMARK: no crossbar, with a gold arrow inside that can slide up into place. */
function LetterA() {
  return (
    <svg className="wm-a" viewBox="0 0 82 80" aria-hidden="true">
      <path d="M0 80 L29 0 H53 L82 80 H61 L41 22 L21 80 Z" fill="currentColor" />
      <path className="wm-arrow" d="M41 40 L55 78 L41 69 L27 78 Z" fill={GOLD} />
    </svg>
  );
}

/** TRAILMARK in the logo style. `tagline` adds the line under it. */
export function Wordmark({ tagline = false, className = '' }) {
  return (
    <div className={`wordmark ${className}`} role="img" aria-label={tagline ? `TRAILMARK. ${T('GPS finds the building. TRAILMARK remembers the way in.')}` : 'TRAILMARK'}>
      <div className="wm-word" aria-hidden="true"><span>TR</span><LetterA /><span>ILMARK</span></div>
      {tagline && <p className="wm-tag" aria-hidden="true">{T('GPS finds the building. TRAILMARK remembers the way in.')}</p>}
    </div>
  );
}
