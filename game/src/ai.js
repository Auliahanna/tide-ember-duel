(() => {
// Captain Vex's brain. She commits to a card first and her element intent is
// shown to the player, so every trick is a readable counter-or-chain decision.
const { ELEMENTS } = window.TECards;

const LINES = {
  open: [
    'Another keeper? The table eats keepers.',
    'Mind the lanterns, dear. They burn both ways.',
  ],
  ahead: [
    'The tide is mine. Can you swim, keeper?',
    'Your chain is a rope, and I hold the end.',
  ],
  behind: [
    'Hmph. A lucky spark. It will not light twice.',
    'You flood my deck and call it skill?',
  ],
  chain: [
    'Three in a row? Someone taught you that.',
    'That chain of yours is getting expensive.',
  ],
  low: [
    'My lanterns… guttering. Not yet, keeper!',
    'Sink me and the whole harbour sinks with me.',
  ],
};

function vexLine(state, rng) {
  let pool = LINES.open;
  if (state.foe.life <= 9) pool = LINES.low;
  else if (state.you.chain >= 3) pool = LINES.chain;
  else if (state.foe.life > state.you.life + 6) pool = LINES.ahead;
  else if (state.you.life > state.foe.life + 6) pool = LINES.behind;
  return pool[Math.floor(rng() * pool.length)];
}

// Score a candidate card for Vex: raw strength, her own chain, breaking the
// player's chain element, and saving gold specials until they matter.
function scoreCard(card, state) {
  let score = card.power * 2 - card.cost;
  if (card.element === state.foe.lastElement) score += 3 + state.foe.chain; // keep her chain
  if (state.you.chain >= 2 && ELEMENTS[card.element].beats === state.you.lastElement) score += 6;
  if (card.special === 'heal' && state.foe.life < 16) score += 7;
  if (card.special === 'steal') score += 4;
  if (card.special === 'mirror') score += 2;
  if (card.element === 'stone' && state.foe.life < 14) score += 4;
  if (state.round <= 2 && card.cost >= 3) score -= 5; // bank lanterns early
  return score;
}

function chooseVexCard(state, rng) {
  const affordable = state.foe.hand.filter((c) => c.cost <= state.foe.lanterns);
  const pool = affordable.length ? affordable : state.foe.hand;
  const ranked = [...pool].sort((a, b) => scoreCard(b, state) - scoreCard(a, state));
  // Mostly her best card, sometimes the runner-up, so intent is not a script.
  const pick = ranked.length > 1 && rng() < 0.22 ? ranked[1] : ranked[0];
  return pick;
}

// What the intent bar tells the player about the card Vex has committed to.
function intentText(card) {
  const def = ELEMENTS[card.element];
  const pips = '🏮'.repeat(card.cost) || 'free';
  return `Vex is gathering ${def.sigil} ${def.label} (${pips}) —`;
}


window.TEAi = { chooseVexCard, intentText, vexLine };

})();
