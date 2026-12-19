// What to say while following, in English or Hindi, and when. Each cue is spoken once.
const SIDE = { en: { left: 'left', right: 'right', back: 'back' }, hi: { left: 'बाएँ', right: 'दाएँ', back: 'पीछे' } };
const round = (m) => (m < 20 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10);

export const PHRASES = {
  en: {
    soon: (side, m) => (side === 'back' ? `In ${round(m)} metres, turn back` : `In ${round(m)} metres, turn ${SIDE.en[side]}`),
    now: (side) => (side === 'back' ? 'Turn back now' : `Turn ${SIDE.en[side]} now`),
    lost: (way) => `You have left the path. ${{ around: 'Turn around', ahead: 'The path is straight ahead', left: 'The path is on your left', right: 'The path is on your right' }[way]}.`,
    missed: () => 'You missed the turn. Turn back.',
    wrong: () => "You're going the wrong way. Turn around.",
    arrived: (tower) => `You have arrived at ${tower}.`,
    gate: () => 'Go to the gate first.',
    start: (tower) => `Follow the yellow path to ${tower}.`,
  },
  hi: {
    soon: (side, m) => (side === 'back' ? `${round(m)} मीटर बाद पीछे मुड़ें` : `${round(m)} मीटर बाद ${SIDE.hi[side]} मुड़ें`),
    now: (side) => (side === 'back' ? 'अब पीछे मुड़ें' : `अब ${SIDE.hi[side]} मुड़ें`),
    lost: (way) => `आप रास्ते से हट गए हैं। ${{ around: 'वापस मुड़ें', ahead: 'रास्ता सामने है', left: 'रास्ता आपके बाएँ है', right: 'रास्ता आपके दाएँ है' }[way]}।`,
    missed: () => 'आप मोड़ से आगे निकल गए हैं। वापस मुड़ें।',
    wrong: () => 'आप गलत दिशा में जा रहे हैं। वापस मुड़ें।',
    arrived: (tower) => `आप ${tower} पहुँच गए हैं।`,
    gate: () => 'पहले गेट पर जाएँ।',
    start: (tower) => `पीले रास्ते पर ${tower} तक चलें।`,
  },
};

/**
 * The cue for this moment, or null if there is nothing new to say.
 * g: Guide result. ctx: { tower, way (wayWord to the path), gateFirst, now }. said: Map of cue key -> time spoken (kept by the caller).
 */
export function cue(g, ctx, said, lang = 'en') {
  if (!g || lang === 'off') return null;
  const P = PHRASES[lang] || PHRASES.en, now = ctx.now ?? Date.now();
  const once = (key, text) => (said.has(key) ? null : { key, text });
  if (g.arrived) return once('arrived', P.arrived(ctx.tower));
  if (ctx.gateFirst) return once('gate', P.gate());   // not on the path yet, so they have not left it
  if (g.lost) {
    // Again every 20 s, or after 8 s when the advice changes to or from "turn around".
    const way = ctx.way || 'ahead', key = way === 'around' ? 'lost:around' : 'lost:side', other = key === 'lost:side' ? 'lost:around' : 'lost:side';
    if (now - (said.get(key) ?? -Infinity) < 20000 || now - (said.get(other) ?? -Infinity) < 8000) return null;
    return { key, text: P.lost(way), repeat: true };
  }
  if (g.missed) return once(`missed:${g.missed}`, P.missed());
  if (g.wrong) return once(`wrong:${g.wrong}`, P.wrong());   // once for each time they walk back
  if (g.turn) {
    const id = `${g.turn.side}@${Math.round(g.at + g.turn.in)}`;   // one turn = one place on the path
    if (g.turn.in <= 8) return once('now:' + id, P.now(g.turn.side));
    if (g.turn.in <= 35) return once('soon:' + id, P.soon(g.turn.side, g.turn.in));
  }
  return once('start', P.start(ctx.tower));
}
