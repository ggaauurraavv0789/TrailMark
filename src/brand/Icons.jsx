// Simple line icons, 24px grid, drawn in the current text colour.
const I = ({ d, children }) => <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d ? <path d={d} /> : children}</svg>;
export const IconRecord = () => <I><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" fill="currentColor" /></I>;
export const IconSignal = () => <I><path d="M5 18v-3M10 18v-6M15 18v-9M20 18V6" /></I>;
export const IconFile = () => <I><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 18v-6M9 15l3 3 3-3" /></I>;
export const IconPlay = () => <I><circle cx="12" cy="12" r="9" /><path d="M10 8.5v7l6-3.5z" fill="currentColor" /></I>;
export const IconUser = () => <I><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></I>;
export const IconShield = () => <I><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></I>;
export const IconChevron = () => <I d="M9 6l6 6-6 6" />;
export const IconPin = () => <I><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" /></I>;
export const IconClose = () => <I d="M6 6l12 12M18 6L6 18" />;
export const IconTarget = () => <I><circle cx="12" cy="12" r="6.5" /><circle cx="12" cy="12" r="1.8" fill="currentColor" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" /></I>;
export const IconWarn = () => <I><path d="M12 4L2.8 19.5h18.4z" /><path d="M12 10v4.2M12 17h.01" /></I>;
export const IconVoice = () => <I><path d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /></I>;
export const IconMute = () => <I><path d="M4 9.5v5h3.5L12 18.5V5.5L7.5 9.5z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></I>;
export const IconMenu = () => <I d="M4 7h16M4 12h16M4 17h16" />;
export const IconMoon = () => <I d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />;
export const IconLanguage = () => <I><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 2.6 3 15.4 0 18M12 3c-3 2.6-3 15.4 0 18" /></I>;
export const IconInfo = () => <I><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></I>;
