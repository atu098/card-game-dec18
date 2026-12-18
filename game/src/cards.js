// Salt & Cinder — card catalogue.
// Four suits, each with its own colour, shape and job on the table:
//   Tide  (blue wave)     — damage plus card draw
//   Ember (orange flame)  — raw, cheap damage
//   Salt  (gold crystal)  — shield, healing, one piercing spear
//   Gale  (green swirl)   — tempo: energy and cheap tricks
// A card definition is plain data. `copies` is how many of it each
// duellist shuffles into their 24-card deck, so both decks are identical
// and the duel is decided by play, not by the shuffle alone.
(function () {
  'use strict';

  var SUITS = {
    tide:  { name: 'Tide',  colour: '#2e7fc2', deep: '#174a75', soft: '#dceefb', pitch: 392 },
    ember: { name: 'Ember', colour: '#d95f26', deep: '#8a3510', soft: '#fbe3d3', pitch: 523 },
    salt:  { name: 'Salt',  colour: '#b98a1d', deep: '#75560c', soft: '#f7ecd2', pitch: 330 },
    gale:  { name: 'Gale',  colour: '#2e9e6b', deep: '#17603f', soft: '#dcf3e7', pitch: 659 }
  };

  // dmg: damage to the foe (shield absorbs it first unless pierce)
  // block: shield gained      heal: life restored (cap 30)
  // draw: cards drawn         energy: energy gained this turn
  var CARDS = [
    // ---- Tide -------------------------------------------------------
    { id: 'riptide',  suit: 'tide',  name: 'Riptide Lash',  cost: 2, dmg: 5, copies: 2,
      text: 'Deal 5 damage.' },
    { id: 'current',  suit: 'tide',  name: 'Deep Current',  cost: 3, dmg: 4, draw: 2, copies: 2,
      text: 'Deal 4 damage. Draw 2 cards.' },
    { id: 'mist',     suit: 'tide',  name: 'Mist Veil',     cost: 1, block: 5, copies: 2,
      text: 'Gain 5 shield.' },
    { id: 'surge',    suit: 'tide',  name: 'Tidal Surge',   cost: 5, dmg: 9, draw: 1, copies: 1,
      text: 'Deal 9 damage. Draw 1 card.' },

    // ---- Ember ------------------------------------------------------
    { id: 'cinder',   suit: 'ember', name: 'Cinder Bolt',   cost: 1, dmg: 3, copies: 2,
      text: 'Deal 3 damage.' },
    { id: 'ward',     suit: 'ember', name: 'Ember Ward',    cost: 2, dmg: 2, block: 4, copies: 2,
      text: 'Deal 2 damage. Gain 4 shield.' },
    { id: 'siphon',   suit: 'ember', name: 'Siphon Flame',  cost: 4, dmg: 4, heal: 4, copies: 1,
      text: 'Deal 4 damage. Heal 4 life.' },
    { id: 'pyre',     suit: 'ember', name: 'Pyrebrand',     cost: 4, dmg: 8, copies: 1,
      text: 'Deal 8 damage.' },

    // ---- Salt -------------------------------------------------------
    { id: 'aegis',    suit: 'salt',  name: 'Salt Aegis',    cost: 2, block: 8, copies: 2,
      text: 'Gain 8 shield.' },
    { id: 'mend',     suit: 'salt',  name: 'Brine Mend',    cost: 2, heal: 6, copies: 2,
      text: 'Heal 6 life.' },
    { id: 'spear',    suit: 'salt',  name: 'Crystal Spear', cost: 3, dmg: 6, pierce: true, copies: 1,
      text: 'Deal 6 damage. Pierces shield.' },
    { id: 'citadel',  suit: 'salt',  name: 'White Citadel', cost: 5, block: 10, heal: 3, copies: 1,
      text: 'Gain 10 shield. Heal 3 life.' },

    // ---- Gale -------------------------------------------------------
    { id: 'zephyr',   suit: 'gale',  name: 'Zephyr Cut',    cost: 1, dmg: 2, draw: 1, copies: 2,
      text: 'Deal 2 damage. Draw 1 card.' },
    { id: 'tailwind', suit: 'gale',  name: 'Tailwind',      cost: 0, energy: 1, draw: 1, copies: 1,
      text: 'Gain 1 energy. Draw 1 card.' },
    { id: 'screen',   suit: 'gale',  name: 'Gale Screen',   cost: 2, block: 5, draw: 1, copies: 1,
      text: 'Gain 5 shield. Draw 1 card.' },
    { id: 'storm',    suit: 'gale',  name: 'Storm Herald',  cost: 6, dmg: 11, copies: 1,
      text: 'Deal 11 damage.' }
  ];

  var BY_ID = {};
  CARDS.forEach(function (c) { BY_ID[c.id] = c; });

  // A fresh, unshuffled 24-card deck as a list of card ids.
  function deckList() {
    var out = [];
    CARDS.forEach(function (c) {
      for (var i = 0; i < c.copies; i++) out.push(c.id);
    });
    return out;
  }

  // Inline SVG suit marks. Shape as well as colour tells the suits apart,
  // so the table stays readable for colour-blind players and thumbnails.
  function suitIcon(suit, size) {
    var s = size || 18;
    var paths = {
      tide:  '<path d="M2 13c3-4 6-4 9 0s6 4 9 0" fill="none" stroke-width="2.6" stroke-linecap="round"/>' +
             '<path d="M2 7c3-4 6-4 9 0s6 4 9 0" fill="none" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>',
      ember: '<path d="M11 2c1 4 5 6 5 10a5.5 5.5 0 1 1-11 0c0-2 1-3.6 2.2-5.2C8 8.4 9 9.6 9.8 10 9.4 7 9.8 4.2 11 2z"/>',
      salt:  '<path d="M11 2l5 7-5 11L6 9z"/><path d="M6 9h10M11 2L8.6 9 11 20l2.4-11z" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="1.1"/>',
      gale:  '<path d="M3 8h9a3.2 3.2 0 1 0-3.2-3.2" fill="none" stroke-width="2.6" stroke-linecap="round"/>' +
             '<path d="M2 13h13a3.2 3.2 0 1 1-3.2 3.2" fill="none" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>'
    };
    return '<svg class="suit-icon" width="' + s + '" height="' + s + '" viewBox="0 0 22 22" ' +
      'stroke="currentColor" fill="currentColor" aria-hidden="true">' + paths[suit] + '</svg>';
  }

  window.SC = window.SC || {};
  window.SC.SUITS = SUITS;
  window.SC.CARDS = CARDS;
  window.SC.cardById = function (id) { return BY_ID[id]; };
  window.SC.deckList = deckList;
  window.SC.suitIcon = suitIcon;
})();
