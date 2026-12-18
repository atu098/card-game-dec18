// Salt & Cinder — the Cartographer's brain.
//
// Greedy, but not naive. Every affordable card is priced in "life points
// of value" against the current table: damage is worth more when it
// pierces a shield or ends the duel, healing is worth nothing at full
// life and a fortune at 4, shield is worth more when the player's hand
// is visibly loaded (the table is open, so the AI may look — and so may
// you). Resonance is priced in, which makes the AI chain one suit when
// it can. It then plays the best value-per-energy card, re-prices the
// table, and repeats until nothing is worth playing.
(function () {
  'use strict';
  var SC = window.SC;

  function priceCard(state, card) {
    var me = state.foe;
    var foe = state.player;
    var res = SC.resonanceFor(state, 'foe', card);
    var value = 0;

    if (card.dmg) {
      var raw = card.dmg + res;
      var through = card.pierce ? raw : Math.max(0, raw - foe.shield);
      var chipped = raw - through;           // damage soaked by shield
      value += through * 1.15 + chipped * 0.45;
      if (through >= foe.life) value += 100; // lethal: always take it
      if (card.pierce && foe.shield >= 4) value += 1.5;
    }
    if (card.block) {
      // Shield matters most when hurt or when your hand threatens burst.
      var threat = 0;
      foe.hand.forEach(function (id) {
        var c = SC.cardById(id);
        if (c.dmg) threat = Math.max(threat, c.dmg);
      });
      var urgency = me.life <= 12 ? 1.05 : (threat >= 8 ? 0.95 : 0.7);
      value += Math.min(card.block + res, SC.MAX_SHIELD - me.shield) * urgency;
    }
    if (card.heal) {
      var missing = SC.MAX_LIFE - me.life;
      var healed = Math.min(missing, card.heal + res);
      value += healed * (me.life <= 10 ? 1.5 : 1.05);
    }
    if (card.draw) value += card.draw * (me.hand.length <= 3 ? 2.2 : 1.5);
    if (card.energy) value += card.energy * 1.6;
    // A small nudge to start a suit chain early in the turn.
    if (res === 0 && me.energy >= card.cost + 2) value += 0.4;
    return value;
  }

  // Index of the next card the Cartographer wants to play, or -1 to pass.
  function chooseCard(state) {
    var me = state.foe;
    var best = -1;
    var bestDensity = 0.55; // below this, saving the card is better
    me.hand.forEach(function (id, i) {
      var card = SC.cardById(id);
      if (card.cost > me.energy) return;
      var value = priceCard(state, card);
      // Free cards are pure tempo; price them against 0.6 energy so a
      // Tailwind is played early but never blocks a lethal line.
      var density = value / Math.max(0.6, card.cost);
      if (value >= 100) density = 1000; // lethal overrides everything
      if (density > bestDensity) {
        bestDensity = density;
        best = i;
      }
    });
    return best;
  }

  SC.aiChooseCard = chooseCard;
})();
