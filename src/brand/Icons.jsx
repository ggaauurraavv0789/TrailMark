// Simple line icons, 24px grid, drawn in the current text colour.
const I = ({ d, children }) => <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d ? <path d={d} /> : children}</svg>;
export const IconRecord = () => <I><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" fill="currentColor" /></I>;
export const IconSignal = () => <I><path d="M5 18v-3M10 18v-6M15 18v-9M20 18V6" /></I>;
export const IconFile = () => <I><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 18v-6M9 15l3 3 3-3" /></I>;
export const IconPlay = () => <I><circle cx="12" cy="12" r="9" /><path d="M10 8.5v7l6-3.5z" fill="currentColor" /></I>;
export const IconUser = () => <I><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></I>;
export const IconShield = () => <I><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></I>;
export const IconChevron = () => <I d="M9 6l6 6-6 6" />;
export const IconStar = () => <I d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />;
export const IconPin = () => <I><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" /></I>;
export const IconUp = () => <I><path d="M12 3l7 17-7-4-7 4z" fill="currentColor" /></I>;
export const IconTick = () => <I d="M5 12.5l4.5 4.5L19 7.5" />;
export const IconClock = () => <I><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></I>;
export const IconPhone = () => <I d="M6.5 3.5h3l1.6 4.4-2.1 1.6a12 12 0 0 0 5.5 5.5l1.6-2.1 4.4 1.6v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z" />;
export const IconClose = () => <I d="M6 6l12 12M18 6L6 18" />;
export const IconTarget = () => <I><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /></I>;
export const IconWarn = () => <I><path d="M12 4L2.8 19.5h18.4z" /><path d="M12 10v4.2M12 17h.01" /></I>;
export const IconVoice = () => <I><path d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /></I>;
export const IconMute = () => <I><path d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></I>;
export const IconMenu = () => <I d="M4 7h16M4 12h16M4 17h16" />;
export const IconMoon = () => <I d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />;
export const IconLanguage = () => <I><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 2.6 3 15.4 0 18M12 3c-3 2.6-3 15.4 0 18" /></I>;
export const IconInfo = () => <I><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></I>;

// The person on the map: riding, walking, running or standing. Drawn from the side on a 40px grid. Joints are groups, so CSS can swing them.
const Man = ({ className, children }) => <svg className={`man ${className}`} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
const Leg = ({ side }) => <g className={`leg leg-${side}`}><path d="M20 22v7" /><g className="shin"><path d="M20 29v6.5h2.2" /></g></g>;
const Arm = ({ side }) => <g className={`arm arm-${side}`}><path d="M20 13.6v5" /><g className="hand"><path d="M20 18.6v4.6" /></g></g>;
/** One body for standing, walking and running: styles.css sets the pose and the movement. */
const Body = ({ className }) => <Man className={className}><g className="bob"><Arm side="b" /><Leg side="b" /><circle cx="20" cy="6.4" r="3.4" fill="currentColor" stroke="none" /><path d="M20 12.6V22" strokeWidth="4" /><Leg side="a" /><Arm side="a" /></g></Man>;
export const ManStand = () => <Body className="man-stand" />;
export const ManWalk = () => <Body className="man-walk" />;
export const ManRun = () => <Body className="man-run" />;
export const ManRide = () => <Man className="man-ride">
  <circle cx="9.5" cy="31" r="3.9" strokeWidth="2.4" /><circle cx="31" cy="31" r="3.9" strokeWidth="2.4" />
  <path d="M9.5 26.4c-2.6 0-3.8-1.4-3.6-4h10.4l2.4 6.2h6.6L28.4 18M31 30.6L27 15.4h3.6" strokeWidth="2.6" />
  <path d="M13.6 20.4L15.8 12M14 20.2l7.2.6.8 6.4M16.2 13.4l4.4 4 6.2-1" />
  <path d="M13.4 7.4a4 4 0 0 1 8 0v1h-8z" fill="currentColor" stroke="none" /><path d="M14.6 9.4h5.4" strokeWidth="2.4" />
</Man>;
export const IconSearch = () => <I><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" /></I>;
export const IconBack = () => <I d="M15 5l-7 7 7 7" />;
export const IconRoute = () => <I><circle cx="6" cy="18.5" r="2.5" /><circle cx="18" cy="5.5" r="2.5" /><path d="M8.5 18.5H15a3.5 3.5 0 0 0 0-7H9a3 3 0 0 1 0-6h6.5" /></I>;
