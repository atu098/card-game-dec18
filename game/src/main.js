// Salt & Cinder — entry point: turn flow, input, overlays, and the
// deterministic ?shot= staging used for the entry screenshots.
//
//   ?shot=table  a seeded mid-game position, your turn, both hands open
//   ?shot=title  the title screen over a fresh duel
//   ?shot=win    the victory screen with final statistics
//   ?shot=loss   the defeat screen with final statistics
// Without ?shot the seed comes from the clock and the duel is live.
(function () {
  'use strict';
  var SC = window.SC;

  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  var state = null;
  var busy = false;        // true while the Cartographer is playing
  var overlayOpen = false;

  var overlay = document.getElementById('overlay');
  var overlayCard = document.getElementById('overlay-card');

  function render() {
    SC.render(state, { busy: busy || overlayOpen, onPlay: humanPlay });
  }

  // ---------------------------------------------------------------- flow
  function humanPlay(index) {
    if (busy || overlayOpen || state.turn !== 'player') return;
    var events = SC.playCard(state, 'player', index);
    render();
    SC.playEvents(events);
    if (state.winner) setTimeout(showEnd, 950);
  }

  function humanEndTurn() {
    if (busy || overlayOpen || state.turn !== 'player') return;
    busy = true;
    var events = SC.endTurn(state);
    render();
    SC.playEvents(events);
    SC.sound('turn');
    setTimeout(aiStep, 800);
  }

  function aiStep() {
    if (state.winner) { busy = false; render(); showEnd(); return; }
    var index = SC.aiChooseCard(state);
    if (index < 0) {
      var events = SC.endTurn(state); // back to the player, new round
      busy = false;
      render();
      SC.playEvents(events);
      SC.sound('turn');
      return;
    }
    var played = SC.playCard(state, 'foe', index);
    render();
    SC.playEvents(played);
    if (state.winner) {
      busy = false;
      setTimeout(showEnd, 950);
      return;
    }
    setTimeout(aiStep, 780);
  }

  function newDuel(seed) {
    state = SC.createGame(seed);
    busy = false;
    hideOverlay();
    render();
  }

  // ------------------------------------------------------------ overlays
  function showOverlay(html) {
    overlayCard.innerHTML = html;
    overlay.classList.add('open');
    overlayOpen = true;
    render();
  }
  function hideOverlay() {
    overlay.classList.remove('open');
    overlayOpen = false;
  }

  function suitLegend() {
    return ['tide', 'ember', 'salt', 'gale'].map(function (suit) {
      var s = SC.SUITS[suit];
      var job = { tide: 'damage + draw', ember: 'raw damage',
                  salt: 'shield + heal', gale: 'tempo tricks' }[suit];
      return '<div class="legend-suit" style="--suit:' + s.colour + '">' +
        '<span style="color:' + s.colour + '">' + SC.suitIcon(suit, 26) + '</span>' +
        '<b>' + s.name + '</b><small>' + job + '</small></div>';
    }).join('');
  }

  function showTitle(resume) {
    showOverlay(
      '<div class="kicker">A DUEL OF CHARTS AND COASTLINES</div>' +
      '<h1 class="game-title">Salt <span class="amp">&amp;</span> Cinder</h1>' +
      '<p class="subtitle">The Cartographer’s Duel — an open-table card duel. ' +
      'You can see every card in the foe’s hand; they can see yours.</p>' +
      '<div class="legend">' + suitLegend() + '</div>' +
      '<ul class="rules">' +
      '<li><b>30 life each.</b> Shield absorbs damage first. First to 0 loses.</li>' +
      '<li><b>Energy grows</b> each round: 3, 4, 5, 6, 7, then 8. Draw 2 a turn, hand limit 7.</li>' +
      '<li><b>Resonance:</b> chain one suit in a turn — each later card of that suit ' +
      'deals, shields and heals <b>+1</b> more per card before it.</li>' +
      '<li>From <b>round 11</b> the tide rises: escalating fatigue damage each turn. ' +
      'Play with <b>mouse</b> or keys <b>1–7</b>, <b>Enter</b> ends the turn, ' +
      '<b>M</b> mutes, <b>R</b> restarts.</li>' +
      '</ul>' +
      '<button id="start-btn" class="big-btn">' +
      (resume ? 'Back to the duel' : 'Begin the duel') + '</button>' +
      '<div class="overlay-foot">Same 24-card deck on both sides. No luck but the draw.</div>'
    );
    document.getElementById('start-btn').addEventListener('click', function () {
      SC.sound('turn');
      hideOverlay();
      render();
    });
  }

  function statGrid() {
    var p = state.player;
    var cells = [
      ['Rounds', state.round],
      ['Damage dealt', p.stats.dealt],
      ['Damage taken', p.stats.taken],
      ['Cards played', p.stats.played],
      ['Best single hit', p.stats.bestHit],
      ['Life healed', p.stats.healed]
    ];
    return '<div class="stat-grid">' + cells.map(function (c) {
      return '<div class="stat-cell"><b>' + c[1] + '</b><small>' + c[0] + '</small></div>';
    }).join('') + '</div>';
  }

  function showEnd() {
    var won = state.winner === 'player';
    SC.sound(won ? 'win' : 'lose');
    showOverlay(
      '<div class="kicker">' + (won ? 'THE COAST IS YOURS' : 'THE TIDE TAKES THE CHART') + '</div>' +
      '<h1 class="game-title ' + (won ? 'won' : 'lost') + '">' +
      (won ? 'Victory' : 'Defeat') + '</h1>' +
      '<p class="subtitle">' + (won
        ? 'The Cartographer folds the chart, bows, and sails into the mist.'
        : 'Your chart burns at the edges. The Cartographer inks your name in the margin.') + '</p>' +
      statGrid() +
      '<div class="final-score">SCORE <b>' + SC.score(state) + '</b></div>' +
      '<button id="again-btn" class="big-btn">Duel again (R)</button>'
    );
    document.getElementById('again-btn').addEventListener('click', function () {
      newDuel(Date.now() % 2147483647);
    });
  }

  // ------------------------------------------------------- shot staging
  // Exact positions for screenshots: hands, life, log and statistics are
  // set by hand so every render of a ?shot= page is identical.
  function setSide(key, cfg) {
    var side = state[key];
    side.life = cfg.life;
    side.shield = cfg.shield;
    side.energy = cfg.energy;
    side.maxEnergy = cfg.maxEnergy;
    side.hand = cfg.hand.slice();
    side.deck = [];
    side.discard = [];
    var filler = ['cinder', 'mist', 'zephyr', 'aegis', 'ward'];
    for (var i = 0; i < cfg.deck; i++) side.deck.push(filler[i % filler.length]);
    for (var j = 0; j < cfg.discard; j++) side.discard.push(filler[j % filler.length]);
    side.suitsThisTurn = cfg.suits || {};
    if (cfg.stats) side.stats = cfg.stats;
  }

  function stageTable() {
    state = SC.createGame(20261218);
    state.round = 4;
    state.turn = 'player';
    state.winner = null;
    setSide('player', {
      life: 23, shield: 6, energy: 4, maxEnergy: 6,
      hand: ['cinder', 'aegis', 'mend', 'current', 'surge'],
      deck: 11, discard: 8, suits: { tide: 1 },
      stats: { played: 9, dealt: 17, taken: 7, healed: 4, bestHit: 8 }
    });
    setSide('foe', {
      life: 19, shield: 7, energy: 2, maxEnergy: 6,
      hand: ['pyre', 'mist', 'zephyr', 'spear', 'tailwind'],
      deck: 10, discard: 9, suits: {},
      stats: { played: 10, dealt: 11, taken: 11, healed: 0, bestHit: 6 }
    });
    state.lastPlay = { side: 'player', cardId: 'riptide', resonance: 0 };
    state.log = [
      { text: '— The Cartographer studies the table —', kind: 'turn' },
      { text: 'The Cartographer plays Ember Ward.', kind: 'foe' },
      { text: 'You take 2 damage.', kind: 'hit' },
      { text: 'The Cartographer gains 4 shield.', kind: 'info' },
      { text: 'The Cartographer plays Mist Veil.', kind: 'foe' },
      { text: 'The Cartographer gains 5 shield.', kind: 'info' },
      { text: '— Round 4: your turn —', kind: 'turn' },
      { text: 'You play Riptide Lash.', kind: 'you' },
      { text: 'The Cartographer shield absorbs 2.', kind: 'info' },
      { text: 'The Cartographer takes 3 damage.', kind: 'hit' },
      { text: 'Tide resonance is live: your next Tide card gets +1.', kind: 'info' },
      { text: 'Deep Current would hit for 5 and draw 2. Tidal Surge needs 5 energy.', kind: 'warn' }
    ];
    render();
  }

  function stageEnd(won) {
    stageTable();
    state.round = won ? 7 : 6;
    state.turn = 'over';
    state.winner = won ? 'player' : 'foe';
    if (won) {
      setSide('player', {
        life: 14, shield: 3, energy: 1, maxEnergy: 8,
        hand: ['mend', 'zephyr'], deck: 6, discard: 16, suits: { ember: 2 },
        stats: { played: 18, dealt: 34, taken: 16, healed: 9, bestHit: 11 }
      });
      setSide('foe', {
        life: 0, shield: 0, energy: 0, maxEnergy: 8,
        hand: ['mist', 'tailwind'], deck: 5, discard: 17, suits: {},
        stats: { played: 17, dealt: 16, taken: 34, healed: 4, bestHit: 8 }
      });
      state.lastPlay = { side: 'player', cardId: 'pyre', resonance: 2 };
      state.log.push({ text: 'You play Pyrebrand (resonance +2).', kind: 'you' });
      state.log.push({ text: 'The Cartographer takes 10 damage.', kind: 'hit' });
      state.log.push({ text: 'The Cartographer folds the chart. You win.', kind: 'end' });
    } else {
      setSide('player', {
        life: 0, shield: 0, energy: 0, maxEnergy: 7,
        hand: ['aegis'], deck: 7, discard: 16, suits: {},
        stats: { played: 15, dealt: 21, taken: 30, healed: 7, bestHit: 8 }
      });
      setSide('foe', {
        life: 9, shield: 5, energy: 1, maxEnergy: 7,
        hand: ['cinder', 'screen'], deck: 6, discard: 16, suits: { gale: 1 },
        stats: { played: 16, dealt: 30, taken: 21, healed: 4, bestHit: 11 }
      });
      state.lastPlay = { side: 'foe', cardId: 'storm', resonance: 1 };
      state.log.push({ text: 'The Cartographer plays Storm Herald (resonance +1).', kind: 'foe' });
      state.log.push({ text: 'You take 12 damage.', kind: 'hit' });
      state.log.push({ text: 'Your chart burns at the edges. You lose.', kind: 'end' });
    }
    render();
    showEnd();
  }

  // -------------------------------------------------------------- input
  document.getElementById('end-turn').addEventListener('click', humanEndTurn);
  document.getElementById('mute-btn').addEventListener('click', function () {
    this.textContent = SC.toggleMute() ? 'Sound: off' : 'Sound: on';
  });
  document.getElementById('restart-btn').addEventListener('click', function () {
    newDuel(Date.now() % 2147483647);
  });
  document.getElementById('help-btn').addEventListener('click', function () {
    if (!overlayOpen) showTitle(true);
  });

  document.addEventListener('keydown', function (ev) {
    var key = ev.key.toLowerCase();
    if (key === 'm') {
      document.getElementById('mute-btn').textContent =
        SC.toggleMute() ? 'Sound: off' : 'Sound: on';
      return;
    }
    if (overlayOpen) {
      if (key === 'enter' || key === ' ') {
        ev.preventDefault();
        var btn = document.getElementById('start-btn') ||
                  document.getElementById('again-btn');
        if (btn) btn.click();
      } else if (key === 'r' && state.winner) {
        newDuel(Date.now() % 2147483647);
      }
      return;
    }
    if (key >= '1' && key <= '7') {
      humanPlay(Number(key) - 1);
    } else if (key === 'enter' || key === ' ') {
      ev.preventDefault();
      humanEndTurn();
    } else if (key === 'r') {
      newDuel(Date.now() % 2147483647);
    } else if (key === 'h') {
      showTitle(true);
    }
  });

  // --------------------------------------------------------------- boot
  if (shot === 'table') {
    stageTable();
  } else if (shot === 'win') {
    stageEnd(true);
  } else if (shot === 'loss') {
    stageEnd(false);
  } else if (shot === 'title') {
    state = SC.createGame(20261218);
    render();
    showTitle(false);
  } else {
    state = SC.createGame(Date.now() % 2147483647);
    render();
    showTitle(false);
  }
})();
