// Salt & Cinder — game state and rules. No DOM in here: every rule
// returns a list of events ("hit for 5, 3 absorbed") that the renderer
// turns into floating numbers, shakes and log lines. That split is what
// lets the screenshot staging build exact mid-game positions cheaply.
//
// Rules in one breath:
//   * Both duellists start at 30 life with a shuffled 24-card deck and
//     a 5-card hand. The table is open: you can see the foe's hand.
//   * Your energy refills each turn and grows with the round:
//     3, 4, 5, 6, 7, then 8 for the rest of the duel.
//   * Draw 2 cards at the start of your turn. Hand limit 7.
//   * Shield absorbs damage before life does and lasts until spent.
//   * Resonance: the 2nd, 3rd... card of a suit you play in one turn
//     gets +1 damage, +1 shield and +1 healing per earlier card of
//     that suit. Chaining one suit beats splashing all four.
//   * First to bring the other to 0 life wins. From round 11 the
//     rising tide deals escalating fatigue damage, so no stall lasts.
(function () {
  'use strict';
  var SC = window.SC;

  var MAX_LIFE = 30;
  var MAX_SHIELD = 24;
  var HAND_LIMIT = 7;
  var OPENING_HAND = 5;
  var DRAW_PER_TURN = 2;

  // Small deterministic PRNG (mulberry32). Normal games seed it from the
  // clock; screenshot staging seeds it with a fixed number so the same
  // position renders every time.
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rng) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    return list;
  }

  function energyForRound(round) {
    return Math.min(8, 2 + round);
  }

  function makeSide(name, rng) {
    return {
      name: name,
      life: MAX_LIFE,
      shield: 0,
      energy: 0,
      maxEnergy: energyForRound(1),
      deck: shuffle(SC.deckList(), rng),
      hand: [],
      discard: [],
      suitsThisTurn: {},   // suit -> cards of it played this turn
      stats: { played: 0, dealt: 0, taken: 0, healed: 0, bestHit: 0 }
    };
  }

  function createGame(seed) {
    var rng = makeRng(seed);
    var state = {
      seed: seed,
      rng: rng,
      round: 1,
      turn: 'player',          // 'player' | 'foe' | 'over'
      winner: null,            // 'player' | 'foe'
      player: makeSide('You', rng),
      foe: makeSide('The Cartographer', rng),
      log: [],
      lastPlay: null           // { side, cardId, resonance } for the centre stage
    };
    drawCards(state, 'player', OPENING_HAND, []);
    drawCards(state, 'foe', OPENING_HAND, []);
    beginTurn(state, 'player', []);
    say(state, 'The duel begins. Chart the coast before it charts you.');
    return state;
  }

  function other(side) { return side === 'player' ? 'foe' : 'player'; }

  function say(state, text, kind) {
    state.log.push({ text: text, kind: kind || 'info' });
    if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
  }

  // Draw n cards, reshuffling the discard pile when the deck runs dry.
  // Cards drawn past the hand limit are burned (and said out loud).
  function drawCards(state, sideKey, n, events) {
    var side = state[sideKey];
    for (var i = 0; i < n; i++) {
      if (side.deck.length === 0) {
        if (side.discard.length === 0) return;
        side.deck = shuffle(side.discard, state.rng);
        side.discard = [];
        say(state, side.name + ' reshuffles the discard pile.');
        events.push({ type: 'reshuffle', side: sideKey });
      }
      var id = side.deck.pop();
      if (side.hand.length >= HAND_LIMIT) {
        side.discard.push(id);
        say(state, side.name + ' burns ' + SC.cardById(id).name + ' (hand full).', 'warn');
        events.push({ type: 'burn', side: sideKey, cardId: id });
      } else {
        side.hand.push(id);
        events.push({ type: 'draw', side: sideKey, cardId: id });
      }
    }
  }

  function beginTurn(state, sideKey, events) {
    var side = state[sideKey];
    state.turn = sideKey;
    side.maxEnergy = energyForRound(state.round);
    side.energy = side.maxEnergy;
    side.suitsThisTurn = {};
    // The opening turn already holds its 5 cards; later turns draw 2.
    if (!(state.round === 1 && sideKey === 'player')) {
      drawCards(state, sideKey, DRAW_PER_TURN, events);
    }
    // Rising tide: from round 11, starting your turn costs escalating
    // fatigue damage that ignores shield, so turtling cannot stall the
    // duel forever — someone must finish the chart.
    if (state.round > 10 && state.turn !== 'over') {
      var fatigue = state.round - 10;
      side.life = Math.max(0, side.life - fatigue);
      side.stats.taken += fatigue;
      say(state, 'The tide rises: ' + side.name +
        (sideKey === 'player' ? ' take ' : ' takes ') + fatigue + ' fatigue damage.', 'warn');
      events.push({ type: 'hit', side: sideKey, amount: fatigue, absorbed: 0, pierce: true });
      if (side.life <= 0) {
        state.winner = other(sideKey);
        state.turn = 'over';
        events.push({ type: 'end', winner: state.winner });
      }
    }
  }

  function canAfford(state, sideKey, handIndex) {
    var side = state[sideKey];
    var id = side.hand[handIndex];
    return !!id && SC.cardById(id).cost <= side.energy && state.turn === sideKey;
  }

  // Resonance bonus a card would get if played right now.
  function resonanceFor(state, sideKey, card) {
    return state[sideKey].suitsThisTurn[card.suit] || 0;
  }

  function playCard(state, sideKey, handIndex) {
    var events = [];
    if (!canAfford(state, sideKey, handIndex)) return events;
    var me = state[sideKey];
    var foeKey = other(sideKey);
    var foe = state[foeKey];
    var card = SC.cardById(me.hand[handIndex]);

    me.hand.splice(handIndex, 1);
    me.discard.push(card.id);
    me.energy -= card.cost;
    var res = resonanceFor(state, sideKey, card);
    me.suitsThisTurn[card.suit] = res + 1;
    me.stats.played += 1;
    state.lastPlay = { side: sideKey, cardId: card.id, resonance: res };

    var who = sideKey === 'player' ? 'You play' : 'The Cartographer plays';
    say(state, who + ' ' + card.name + (res ? ' (resonance +' + res + ')' : '') + '.',
        sideKey === 'player' ? 'you' : 'foe');
    events.push({ type: 'play', side: sideKey, cardId: card.id, resonance: res });

    if (card.dmg) {
      var raw = card.dmg + res;
      var absorbed = 0;
      if (!card.pierce && foe.shield > 0) {
        absorbed = Math.min(foe.shield, raw);
        foe.shield -= absorbed;
      }
      var through = raw - absorbed;
      foe.life = Math.max(0, foe.life - through);
      me.stats.dealt += through;
      foe.stats.taken += through;
      if (through > me.stats.bestHit) me.stats.bestHit = through;
      events.push({ type: 'hit', side: foeKey, amount: through, absorbed: absorbed,
                    pierce: !!card.pierce });
      if (absorbed) say(state, foe.name + ' shield absorbs ' + absorbed + '.', 'info');
      if (through) say(state, foe.name + (foeKey === 'player' ? ' take ' : ' takes ') +
        through + ' damage.', 'hit');
    }
    if (card.block) {
      var gained = Math.min(MAX_SHIELD - me.shield, card.block + res);
      me.shield += gained;
      events.push({ type: 'block', side: sideKey, amount: gained });
      say(state, me.name + (sideKey === 'player' ? ' gain ' : ' gains ') + gained + ' shield.', 'info');
    }
    if (card.heal) {
      var healed = Math.min(MAX_LIFE - me.life, card.heal + res);
      me.life += healed;
      me.stats.healed += healed;
      events.push({ type: 'heal', side: sideKey, amount: healed });
      if (healed) say(state, me.name + (sideKey === 'player' ? ' heal ' : ' heals ') + healed + ' life.', 'heal');
    }
    if (card.energy) {
      me.energy += card.energy;
      events.push({ type: 'energy', side: sideKey, amount: card.energy });
      say(state, me.name + (sideKey === 'player' ? ' gain ' : ' gains ') + card.energy + ' energy.', 'info');
    }
    if (card.draw) drawCards(state, sideKey, card.draw, events);

    if (foe.life <= 0) {
      state.winner = sideKey;
      state.turn = 'over';
      say(state, sideKey === 'player'
        ? 'The Cartographer folds the chart. You win.'
        : 'Your chart burns at the edges. You lose.', 'end');
      events.push({ type: 'end', winner: sideKey });
    }
    return events;
  }

  // Hand the turn over. Returns events from the incoming side's draw.
  function endTurn(state) {
    var events = [];
    if (state.turn === 'over') return events;
    var next = other(state.turn);
    if (next === 'player') state.round += 1;
    say(state, next === 'player'
      ? '— Round ' + state.round + ': your turn —'
      : '— The Cartographer studies the table —', 'turn');
    beginTurn(state, next, events);
    return events;
  }

  // Score rewards fast, heavy wins: life kept, damage dealt, rounds used.
  function score(state) {
    var p = state.player;
    var base = p.stats.dealt * 6 + p.life * 4 + p.stats.bestHit * 3;
    if (state.winner === 'player') base += 120 + Math.max(0, 12 - state.round) * 10;
    return base;
  }

  SC.MAX_LIFE = MAX_LIFE;
  SC.MAX_SHIELD = MAX_SHIELD;
  SC.HAND_LIMIT = HAND_LIMIT;
  SC.createGame = createGame;
  SC.playCard = playCard;
  SC.endTurn = endTurn;
  SC.canAfford = canAfford;
  SC.resonanceFor = resonanceFor;
  SC.energyForRound = energyForRound;
  SC.score = score;
  SC.say = say;
})();
