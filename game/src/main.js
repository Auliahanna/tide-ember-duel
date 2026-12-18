// Tide & Ember — game flow: deal, read Vex's intent, counter or chain, clash.
// The table itself is a weapon: winning tricks tilts the tide gauge, and a
// full tilt surges +3 damage into the next win. First lantern-keeper to 0 loses.
const { ELEMENTS, buildDeck, counters, effectivePower, makeCard, seededRng, shuffle } = window.TECards;
const { chooseVexCard, intentText, vexLine } = window.TEAi;
const { ELEMENT_COLORS, $, burst, cardBack, cardElement, floater, renderFighter, renderGauge, showBanner, showSpeech, startSparkLoop } = window.TERender;
const { sfx, toggleMute } = window.TEAudio;

const HAND_SIZE = 5;
const MAX_LIFE = 30;
const params = new URLSearchParams(location.search);
const rng = params.has('seed') ? seededRng(Number(params.get('seed'))) : Math.random;

const state = {
  screen: 'title',
  round: 1,
  momentum: 0,
  busy: false,
  focusIndex: 0,
  vexCard: null,
  stats: { damageDealt: 0, bestChain: 1, tricksWon: 0 },
  you: freshFighter(),
  foe: freshFighter(),
};

function freshFighter() {
  return { life: MAX_LIFE, shield: 0, lanterns: 3, hand: [], deck: [], discard: [], lastElement: null, chain: 0 };
}

function draw(fighter, count) {
  for (let i = 0; i < count; i++) {
    if (!fighter.deck.length) {
      fighter.deck = shuffle(fighter.discard, rng);
      fighter.discard = [];
    }
    if (fighter.deck.length) fighter.hand.push(fighter.deck.pop());
  }
}

function showScreen(name) {
  state.screen = name;
  for (const id of ['title', 'battle', 'end']) {
    $(`#${id}-screen`).classList.toggle('hidden', id !== name);
  }
}

// ---------- title & end fans (the cover art is the game's own cards) ----------
function fanInto(selector, cards, spread) {
  const fan = $(selector);
  fan.innerHTML = '';
  cards.forEach((card, i) => {
    const el = cardElement(card);
    const t = cards.length === 1 ? 0 : i / (cards.length - 1) - 0.5;
    el.style.transform = `translateX(${t * spread}px) rotate(${t * 30}deg) translateY(${Math.abs(t) * 44}px)`;
    el.style.zIndex = String(10 - Math.abs(Math.round(t * 10)));
    fan.appendChild(el);
  });
}

function titleFan() {
  fanInto('#title-fan', [
    makeCard('bloom', 8, 'Worldroot Titan'),
    makeCard('tide', 9, 'Heart of the Deep'),
    makeCard('ember', 9, 'Heart of the Kiln', { special: 'shatter', text: 'Ignores shield. +3 damage.' }),
    makeCard('stone', 7, 'Crystal Colossus'),
    makeCard('tide', 5, 'Tempest', { special: 'steal', cost: 3, text: 'Steal 3 life when played.' }),
  ], 470);
}

// ---------- duel flow ----------
function startDuel() {
  state.you = freshFighter();
  state.foe = freshFighter();
  state.you.deck = buildDeck(rng);
  state.foe.deck = buildDeck(rng);
  state.round = 1;
  state.momentum = 0;
  state.stats = { damageDealt: 0, bestChain: 1, tricksWon: 0 };
  draw(state.you, HAND_SIZE);
  draw(state.foe, HAND_SIZE);
  showScreen('battle');
  showSpeech(vexLine(state, rng));
  beginRound();
}

function ensureAffordable(fighter) {
  if (!fighter.hand.length) return;
  const cheapest = Math.min(...fighter.hand.map((c) => c.cost));
  if (fighter.lanterns < cheapest) fighter.lanterns = cheapest; // the table lends light
}

function beginRound() {
  state.busy = false;
  if (state.round > 1) {
    state.you.lanterns = Math.min(7, state.you.lanterns + 2);
    state.foe.lanterns = Math.min(7, state.foe.lanterns + 2);
  }
  ensureAffordable(state.you);
  ensureAffordable(state.foe);
  state.vexCard = chooseVexCard(state, rng);
  $('#foe-slot').innerHTML = '<span class="slot-label">VEX PLAYS</span>';
  $('#you-slot').innerHTML = '<span class="slot-label">YOU PLAY</span>';
  $('#intent-text').textContent = intentText(state.vexCard);
  $('#intent-text').style.color = ELEMENT_COLORS[state.vexCard.element];
  renderTable();
  sfx.deal();
}

function renderTable() {
  $('#round-label').textContent = `ROUND ${state.round}`;
  const badge = $('#chain-badge');
  const nextChain = Math.min(3, state.you.chain + 1);
  badge.classList.toggle('hidden', !(state.you.chain >= 1 && state.you.lastElement));
  if (state.you.lastElement) {
    badge.textContent = `CHAIN ×${nextChain} READY — PLAY ${ELEMENTS[state.you.lastElement].label} AGAIN`;
  }
  renderFighter('you', state.you);
  renderFighter('foe', state.foe);
  renderGauge(state.momentum);

  const foeHand = $('#foe-hand');
  foeHand.innerHTML = '';
  state.foe.hand.forEach((_, i) => {
    const t = i - (state.foe.hand.length - 1) / 2;
    foeHand.appendChild(cardBack(t * 4, Math.abs(t) * 5));
  });

  const hand = $('#your-hand');
  hand.innerHTML = '';
  const counterElement = counters(state.vexCard?.element);
  state.you.hand.forEach((card, i) => {
    let tag = null;
    let tagKind = null;
    if (card.element === state.you.lastElement && state.you.chain >= 1) {
      tag = `CHAIN ×${Math.min(3, state.you.chain + 1)}`;
      tagKind = 'chain';
    } else if (card.element === counterElement) {
      tag = 'COUNTER +4';
    }
    const el = cardElement(card, { tag, tagKind, keyHint: i + 1, forecast: forecastFor(card) });
    if (card.cost > state.you.lanterns) el.classList.add('unaffordable');
    if (tagKind === 'chain') el.classList.add('chain-pick');
    else if (tag) el.classList.add('counter-pick');
    if (i === state.focusIndex) el.classList.add('focused');
    el.addEventListener('click', () => playCard(card));
    el.addEventListener('mouseenter', () => { state.focusIndex = i; markFocus(); });
    hand.appendChild(el);
  });
}

// Trick damage: a modest base from the power gap, then the chain truly
// multiplies it — second same element in a row doubles, third triples.
function trickDamage(winnerPower, loserPower, chain, card) {
  const base = 2 + Math.floor(Math.max(0, winnerPower - loserPower) / 2);
  let damage = base * chain;
  if (card.special === 'shatter') damage += 3;
  return damage;
}

// What a hand card would bring right now: its effective power against the
// element Vex has shown, and the chain multiplier it would strike with.
function forecastFor(card) {
  if (!state.vexCard) return null;
  let power = effectivePower(card, state.vexCard);
  if (card.element === 'stone') power = Math.ceil(power / 2);
  const chain = card.element === state.you.lastElement
    ? Math.min(3, state.you.chain + 1) : 1;
  return chain > 1 ? `⚔ ${power} · ×${chain} DAMAGE` : `⚔ ${power} vs ${ELEMENTS[state.vexCard.element].label}`;
}

function markFocus() {
  [...$('#your-hand').children].forEach((el, i) => el.classList.toggle('focused', i === state.focusIndex));
}

function applyDamage(target, amount, ignoreShield = false) {
  let remaining = amount;
  if (!ignoreShield && target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  target.life -= remaining;
  return remaining;
}

function playCard(card) {
  if (state.screen !== 'battle' || state.busy) return;
  if (card.cost > state.you.lanterns) {
    showBanner('NOT ENOUGH LANTERNS 🏮', 900);
    return;
  }
  state.busy = true;
  const foeCard = state.vexCard;
  state.you.hand = state.you.hand.filter((c) => c !== card);
  state.foe.hand = state.foe.hand.filter((c) => c !== foeCard);
  state.you.lanterns -= card.cost;
  state.foe.lanterns -= foeCard.cost;

  const youSlot = $('#you-slot');
  const foeSlot = $('#foe-slot');
  const youEl = cardElement(card);
  const foeEl = cardElement(foeCard);
  youEl.classList.add('slam-right');
  foeEl.classList.add('slam-left');
  youSlot.replaceChildren(youEl);
  foeSlot.replaceChildren(foeEl);
  $('#intent-text').textContent = `${card.name} vs ${foeCard.name}!`;
  renderTableHandsOnly();
  sfx.play(card.element);
  setTimeout(() => resolveTrick(card, foeCard, youEl, foeEl), 680);
}

// Re-render bars/hands without wiping the cards that just slammed down.
function renderTableHandsOnly() {
  renderFighter('you', state.you);
  renderFighter('foe', state.foe);
  const hand = $('#your-hand');
  hand.innerHTML = '';
  state.you.hand.forEach((card, i) => hand.appendChild(cardElement(card, { keyHint: i + 1 })));
  const foeHand = $('#foe-hand');
  foeHand.innerHTML = '';
  state.foe.hand.forEach((_, i) => foeHand.appendChild(cardBack((i - 1.5) * 4, Math.abs(i - 1.5) * 5)));
}

function updateChain(fighter, card) {
  fighter.chain = card.element === fighter.lastElement ? Math.min(3, fighter.chain + 1) : 1;
  fighter.lastElement = card.element;
  return fighter.chain;
}

function resolveTrick(card, foeCard, youEl, foeEl) {
  const youChain = updateChain(state.you, card);
  const foeChain = updateChain(state.foe, foeCard);
  state.stats.bestChain = Math.max(state.stats.bestChain, youChain);

  // On-play specials and stone shielding happen before the clash lands.
  for (const [fighter, foe, played] of [[state.you, state.foe, card], [state.foe, state.you, foeCard]]) {
    if (played.element === 'stone') { fighter.shield += played.power; sfx.shield(); }
    if (played.special === 'heal') fighter.life = Math.min(MAX_LIFE, fighter.life + 5);
    if (played.special === 'steal') { foe.life -= 3; fighter.life = Math.min(MAX_LIFE, fighter.life + 3); }
  }

  let youPower = effectivePower(card, foeCard);
  let foePower = effectivePower(foeCard, card);
  if (card.element === 'stone') youPower = Math.ceil(youPower / 2);
  if (foeCard.element === 'stone') foePower = Math.ceil(foePower / 2);

  const stage = $('#stage');
  stage.classList.remove('shake');
  void stage.offsetWidth;
  stage.classList.add('shake');
  burst(640, 400, ELEMENT_COLORS[card.element], 30);
  burst(640, 400, ELEMENT_COLORS[foeCard.element], 30);
  sfx.clash(Math.max(youChain, foeChain));

  if (youPower === foePower) {
    applyDamage(state.you, 2);
    applyDamage(state.foe, 2);
    showBanner('CLASH! BOTH TAKE 2');
    floater('-2', 330, 300); floater('-2', 880, 300);
  } else if (youPower > foePower) {
    let damage = trickDamage(youPower, foePower, youChain, card);
    if (state.momentum >= 8) { damage += 3; showBanner('🌊 FLOOD SURGE!'); }
    else if (youChain >= 3) showBanner(`CHAIN ×3 — ${damage} DAMAGE!`);
    else if (youChain === 2) showBanner(`CHAIN ×2 — ${damage} DAMAGE!`);
    else showBanner(`${ELEMENTS[card.element].label} ${ELEMENTS[card.element].verb.toUpperCase()} ${ELEMENTS[foeCard.element].label}!`);
    const dealt = applyDamage(state.foe, damage, card.special === 'shatter');
    state.stats.damageDealt += dealt;
    state.stats.tricksWon += 1;
    state.momentum = Math.min(10, state.momentum + 3);
    youEl.classList.add('winner-glow');
    foeEl.classList.add('loser-dim');
    floater(`-${dealt}`, 300, 250, 'hurt');
    burst(430, 400, '#ffd75e', 46, 6.4);
  } else {
    let damage = trickDamage(foePower, youPower, foeChain, foeCard);
    if (state.momentum <= -8) { damage += 3; showBanner('🔥 BURN SURGE!'); }
    else if (foeChain >= 2) showBanner(`VEX CHAINS ×${foeChain} — ${damage} DAMAGE!`);
    else showBanner(`${ELEMENTS[foeCard.element].label} ${ELEMENTS[foeCard.element].verb.toUpperCase()} ${ELEMENTS[card.element].label}!`);
    const dealt = applyDamage(state.you, damage, foeCard.special === 'shatter');
    state.momentum = Math.max(-10, state.momentum - 3);
    foeEl.classList.add('winner-glow');
    youEl.classList.add('loser-dim');
    floater(`-${dealt}`, 900, 250, 'hurt');
    sfx.hurt();
  }

  state.you.discard.push(card);
  state.foe.discard.push(foeCard);
  draw(state.you, HAND_SIZE - state.you.hand.length);
  draw(state.foe, HAND_SIZE - state.foe.hand.length);
  renderFighter('you', state.you);
  renderFighter('foe', state.foe);
  renderGauge(state.momentum);
  if (state.round % 3 === 0) showSpeech(vexLine(state, rng));

  setTimeout(() => {
    if (state.foe.life <= 0 || state.you.life <= 0) endDuel(state.foe.life <= 0 && state.you.life > 0);
    else { state.round += 1; beginRound(); }
  }, 1500);
}

function endDuel(won) {
  showScreen('end');
  const end = $('#end-screen');
  end.classList.toggle('defeat', !won);
  $('#end-kicker').textContent = won ? 'THE LAST LANTERN FALLS — HERS' : 'THE LAST LANTERN FALLS — YOURS';
  $('#end-title').textContent = won ? 'VICTORY' : 'DEFEAT';
  $('#end-line').textContent = won
    ? `Captain Vex's lanterns gutter out. “Keeper… the table is yours. This time.” You stand at ${Math.max(0, state.you.life)} life.`
    : `The table floods, then burns, then goes dark. Vex bows over your last lantern: “Same time tomorrow, keeper?”`;
  fanInto('#end-fan', won
    ? [makeCard('tide', 9, 'Heart of the Deep'), makeCard('ember', 9, 'Heart of the Kiln'), makeCard('bloom', 8, 'Worldroot Titan')]
    : [makeCard('stone', 7, 'Crystal Colossus'), makeCard('ember', 8, 'Solar Wyrm'), makeCard('tide', 8, 'Abyssal Kraken')], 300);
  $('#end-stats').innerHTML = `
    <div class="stat-box"><div class="stat-num">${state.round}</div><div class="stat-label">ROUNDS</div></div>
    <div class="stat-box"><div class="stat-num">×${state.stats.bestChain}</div><div class="stat-label">BEST CHAIN</div></div>
    <div class="stat-box"><div class="stat-num">${state.stats.damageDealt}</div><div class="stat-label">DAMAGE DEALT</div></div>
    <div class="stat-box"><div class="stat-num">${state.stats.tricksWon}</div><div class="stat-label">TRICKS WON</div></div>`;
  if (won) { sfx.win(); burst(640, 300, '#ffd75e', 90, 7); burst(400, 380, '#57c8ff', 50, 6); burst(880, 380, '#ff8a3d', 50, 6); }
  else sfx.lose();
}

// ---------- screenshot states: real renders of the same table ----------
function shotBattle() {
  state.you = freshFighter();
  state.foe = freshFighter();
  state.round = 7;
  state.momentum = 7;
  state.you.life = 22; state.you.lanterns = 4; state.you.chain = 2; state.you.lastElement = 'ember';
  state.foe.life = 14; state.foe.lanterns = 2; state.foe.shield = 3;
  state.you.hand = [
    makeCard('tide', 7, 'Tidal Leviathan'),
    makeCard('ember', 6, 'Ash Phoenix'),
    makeCard('bloom', 4, 'Second Dawn', { special: 'heal', cost: 2, text: 'Heal 5 when played.' }),
    makeCard('stone', 7, 'Crystal Colossus'),
    makeCard('ember', 9, 'Heart of the Kiln'),
  ];
  state.foe.hand = [makeCard('bloom', 5, 'Vine Hydra'), makeCard('tide', 6, 'Moon Jelly'),
    makeCard('ember', 5, 'Ember Witch'), makeCard('stone', 6, 'Obsidian Knight')];
  state.vexCard = makeCard('bloom', 6, 'Elder Treant');
  showScreen('battle');
  renderTable();
  const youCard = makeCard('ember', 8, 'Solar Wyrm');
  const youEl = cardElement(youCard);
  youEl.classList.add('winner-glow');
  const foeEl = cardElement(state.vexCard);
  foeEl.classList.add('loser-dim');
  $('#you-slot').replaceChildren(youEl);
  $('#foe-slot').replaceChildren(foeEl);
  $('#intent-text').textContent = 'Solar Wyrm vs Elder Treant!';
  $('#intent-text').style.color = '#ffd75e';
  showBanner('CHAIN ×3 — 15 DAMAGE!', 60000);
  const hit = document.createElement('div');
  hit.className = 'floater hurt';
  hit.textContent = '-12'; // 15 damage tripled by the chain, her shield of 3 absorbed the rest
  hit.style.left = '452px'; hit.style.top = '252px';
  hit.style.animation = 'none';
  $('#floaters').appendChild(hit);
  showSpeech('Three in a row? Someone taught you that.', 60000);
  document.querySelectorAll('#your-hand .focused').forEach((el) => el.classList.remove('focused'));
  burst(640, 400, '#ff8a3d', 46, 6.2);
  burst(640, 400, '#ffd75e', 34, 5);
}

function shotEnd(won) {
  state.round = won ? 11 : 12;
  state.you.life = won ? 13 : 0;
  state.foe.life = won ? 0 : 9;
  state.stats = { damageDealt: won ? 41 : 27, bestChain: 3, tricksWon: won ? 8 : 5 };
  endDuel(won);
}

// ---------- input & boot ----------
function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  $('#stage').style.transform = `scale(${scale})`;
}
addEventListener('resize', fitStage);

$('#start-btn').addEventListener('click', startDuel);
$('#again-btn').addEventListener('click', startDuel);
addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'm') { showBanner(toggleMute() ? 'SOUND OFF' : 'SOUND ON', 800); return; }
  if (state.screen === 'title' && (key === 'enter' || key === ' ')) { event.preventDefault(); startDuel(); return; }
  if (state.screen === 'end' && (key === 'r' || key === 'enter')) { startDuel(); return; }
  if (state.screen !== 'battle' || state.busy) return;
  if (/^[1-5]$/.test(key)) {
    const card = state.you.hand[Number(key) - 1];
    if (card) playCard(card);
  } else if (key === 'arrowleft' || key === 'arrowright') {
    const delta = key === 'arrowleft' ? -1 : 1;
    state.focusIndex = (state.focusIndex + delta + state.you.hand.length) % state.you.hand.length;
    markFocus();
  } else if (key === 'enter') {
    const card = state.you.hand[state.focusIndex];
    if (card) playCard(card);
  }
});

fitStage();
startSparkLoop();
titleFan();
const shot = params.get('shot');
if (shot === 'battle') shotBattle();
else if (shot === 'win') shotEnd(true);
else if (shot === 'loss') shotEnd(false);
else showScreen('title');
