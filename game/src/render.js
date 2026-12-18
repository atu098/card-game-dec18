// Salt & Cinder — rendering. The whole table is rebuilt from state on
// every change (a few dozen nodes; simplicity beats diffing here), then
// the events from the last rule call are played back as floating numbers
// and panel shakes on top of the fresh DOM.
(function () {
  'use strict';
  var SC = window.SC;

  function el(tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  }

  function esc(text) {
    return String(text).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }

  // The readable stat chips on a card face: label + big number.
  function statChips(card, resonance) {
    var chips = [];
    var bonus = resonance || 0;
    function chip(label, value, cls) {
      chips.push('<span class="chip ' + cls + '">' + label +
        ' <b>' + value + '</b>' +
        (bonus && cls !== 'draw' && cls !== 'energy'
          ? '<i class="res-bonus">+' + bonus + '</i>' : '') + '</span>');
    }
    if (card.dmg) chip(card.pierce ? 'PIERCE' : 'DMG', card.dmg, 'dmg');
    if (card.block) chip('SHIELD', card.block, 'block');
    if (card.heal) chip('HEAL', card.heal, 'heal');
    if (card.draw) chip('DRAW', card.draw, 'draw');
    if (card.energy) chip('ENERGY', '+' + card.energy, 'energy');
    return chips.join('');
  }

  // One card face. size: 'big' (your hand), 'mini' (the open foe hand
  // and the centre stage). opts: { affordable, resonance, keyHint, onClick }
  function cardEl(card, size, opts) {
    opts = opts || {};
    var suit = SC.SUITS[card.suit];
    var node = el('div', 'card ' + size + ' suit-' + card.suit +
      (opts.affordable === false ? ' unaffordable' : '') +
      (opts.affordable ? ' playable' : ''));
    node.style.setProperty('--suit', suit.colour);
    node.style.setProperty('--suit-deep', suit.deep);
    node.style.setProperty('--suit-soft', suit.soft);
    node.title = card.name + ' — ' + card.text;

    var head = '<div class="card-head">' +
      '<span class="cost" title="Energy cost">' + card.cost + '</span>' +
      '<span class="card-name">' + esc(card.name) + '</span>' +
      '<span class="suit-mark" style="color:' + suit.colour + '">' +
        SC.suitIcon(card.suit, size === 'big' ? 22 : 15) + '</span></div>';
    var art = '<div class="card-art" style="color:' + suit.colour + '">' +
      SC.suitIcon(card.suit, size === 'big' ? 54 : 30) +
      '<span class="suit-word">' + suit.name.toUpperCase() + '</span></div>';
    var body = '<div class="card-stats">' + statChips(card, opts.resonance) + '</div>';
    if (size === 'big') {
      body += '<p class="card-text">' + esc(card.text) + '</p>';
      if (opts.resonance) {
        body += '<div class="res-tag">Resonance +' + opts.resonance + '</div>';
      }
      if (opts.keyHint) body += '<div class="key-hint">' + opts.keyHint + '</div>';
    }
    node.innerHTML = head + art + body;
    if (opts.onClick) {
      node.setAttribute('role', 'button');
      node.addEventListener('click', opts.onClick);
    }
    return node;
  }

  function lifeBar(side) {
    var pct = Math.max(0, Math.round((side.life / SC.MAX_LIFE) * 100));
    var tone = side.life <= 8 ? 'critical' : (side.life <= 16 ? 'hurt' : 'fine');
    return '<div class="life-bar"><div class="life-fill ' + tone +
      '" style="width:' + pct + '%"></div>' +
      '<span class="life-num">' + side.life + ' / ' + SC.MAX_LIFE + ' LIFE</span></div>';
  }

  function energyOrbs(side) {
    var orbs = '';
    for (var i = 0; i < side.maxEnergy; i++) {
      orbs += '<span class="orb' + (i < side.energy ? ' full' : '') + '"></span>';
    }
    return '<span class="energy" title="Energy">' + orbs +
      '<b>' + side.energy + '/' + side.maxEnergy + '</b></span>';
  }

  function piles(side) {
    return '<span class="pile" title="Cards left in deck">DECK <b>' + side.deck.length + '</b></span>' +
      '<span class="pile" title="Cards in discard pile">DISCARD <b>' + side.discard.length + '</b></span>' +
      '<span class="pile" title="Cards in hand">HAND <b>' + side.hand.length + '</b></span>';
  }

  function panelHtml(state, sideKey) {
    var side = state[sideKey];
    var active = state.turn === sideKey;
    var shield = side.shield > 0
      ? '<span class="shield-badge" title="Shield absorbs damage first">' +
        '<svg width="15" height="17" viewBox="0 0 16 18"><path d="M8 1l6 2v6c0 4-2.6 6.6-6 8C4.6 15.6 2 13 2 9V3z" fill="currentColor"/></svg>' +
        side.shield + '</span>'
      : '<span class="shield-badge empty">no shield</span>';
    return '<div class="panel-top"><span class="duellist">' + esc(side.name) + '</span>' +
      (active ? '<span class="turn-flag">PLAYING</span>' : '') + shield + '</div>' +
      lifeBar(side) +
      '<div class="panel-meta">' + energyOrbs(side) + piles(side) + '</div>';
  }

  function resonanceHtml(state) {
    var side = state.turn === 'foe' ? state.foe : state.player;
    var parts = [];
    Object.keys(SC.SUITS).forEach(function (suit) {
      var n = side.suitsThisTurn[suit] || 0;
      if (n) {
        parts.push('<span class="res-pip" style="--suit:' + SC.SUITS[suit].colour + '">' +
          SC.suitIcon(suit, 14) + ' ' + SC.SUITS[suit].name + ' ×' + n +
          ' <b>next +' + n + '</b></span>');
      }
    });
    return parts.length
      ? '<span class="res-label">RESONANCE</span>' + parts.join('')
      : '<span class="res-none">Resonance: chain one suit in a turn for +1 per card</span>';
  }

  // ui: { onPlay(index), busy }
  function render(state, ui) {
    // Foe panel + open hand.
    var foePanel = document.getElementById('foe-panel');
    foePanel.innerHTML = panelHtml(state, 'foe');
    foePanel.classList.toggle('active', state.turn === 'foe');
    var foeHand = document.getElementById('foe-hand');
    foeHand.innerHTML = '';
    state.foe.hand.forEach(function (id) {
      foeHand.appendChild(cardEl(SC.cardById(id), 'mini', {}));
    });
    if (!state.foe.hand.length) {
      foeHand.appendChild(el('div', 'empty-hand', 'hand empty'));
    }

    // Centre strip: round, whose turn, last card played, resonance.
    var banner = state.turn === 'over'
      ? (state.winner === 'player' ? 'VICTORY' : 'DEFEAT')
      : state.turn === 'player' ? 'YOUR TURN' : 'CARTOGRAPHER’S TURN';
    document.getElementById('round-label').textContent =
      'ROUND ' + state.round;
    document.getElementById('turn-banner').textContent = banner;
    document.getElementById('turn-banner').className =
      'turn-banner ' + (state.turn === 'player' ? 'mine' : state.turn === 'foe' ? 'theirs' : 'over');
    var stage = document.getElementById('stage');
    stage.innerHTML = '';
    if (state.lastPlay) {
      var last = SC.cardById(state.lastPlay.cardId);
      var wrap = el('div', 'stage-wrap');
      wrap.appendChild(el('div', 'stage-label',
        state.lastPlay.side === 'player' ? 'YOU PLAYED' : 'FOE PLAYED'));
      wrap.appendChild(cardEl(last, 'mini', { resonance: state.lastPlay.resonance }));
      stage.appendChild(wrap);
    } else {
      stage.appendChild(el('div', 'stage-empty', 'the chart table'));
    }
    document.getElementById('resonance').innerHTML = resonanceHtml(state);

    // Player panel + hand.
    var playerPanel = document.getElementById('player-panel');
    playerPanel.innerHTML = panelHtml(state, 'player');
    playerPanel.classList.toggle('active', state.turn === 'player');
    var hand = document.getElementById('hand');
    hand.innerHTML = '';
    state.player.hand.forEach(function (id, i) {
      var card = SC.cardById(id);
      var affordable = !ui.busy && SC.canAfford(state, 'player', i);
      hand.appendChild(cardEl(card, 'big', {
        affordable: affordable,
        resonance: SC.resonanceFor(state, 'player', card),
        keyHint: String(i + 1),
        onClick: affordable ? function () { ui.onPlay(i); } : null
      }));
    });
    if (!state.player.hand.length) {
      hand.appendChild(el('div', 'empty-hand big-empty',
        'No cards in hand — end the turn to draw.'));
    }

    // Sidebar: score, log, end-turn state.
    document.getElementById('score-num').textContent = SC.score(state);
    var log = document.getElementById('log');
    log.innerHTML = state.log.slice(-16).map(function (entry) {
      return '<div class="log-line ' + entry.kind + '">' + esc(entry.text) + '</div>';
    }).join('');
    log.scrollTop = log.scrollHeight;
    var endBtn = document.getElementById('end-turn');
    endBtn.disabled = ui.busy || state.turn !== 'player';
    endBtn.textContent = state.turn === 'foe' ? 'Foe is playing…' : 'End Turn ⏎';
  }

  // Floating combat text over a duellist panel.
  function floatText(sideKey, text, cls) {
    var panel = document.getElementById(sideKey === 'player' ? 'player-panel' : 'foe-panel');
    if (!panel) return;
    var node = el('div', 'floater ' + (cls || ''), esc(text));
    node.style.left = (34 + Math.random() * 32) + '%';
    panel.appendChild(node);
    setTimeout(function () { node.remove(); }, 1250);
  }

  function shake(sideKey) {
    var panel = document.getElementById(sideKey === 'player' ? 'player-panel' : 'foe-panel');
    if (!panel) return;
    panel.classList.remove('shake');
    void panel.offsetWidth; // restart the animation
    panel.classList.add('shake');
  }

  // Translate rule events into sound + floating text. Called after render.
  function playEvents(events) {
    events.forEach(function (ev) {
      if (ev.type === 'play') SC.sound('play', SC.cardById(ev.cardId).suit);
      if (ev.type === 'hit') {
        if (ev.amount > 0) {
          floatText(ev.side, '−' + ev.amount + (ev.pierce ? ' PIERCE' : ''), 'hurt');
          shake(ev.side);
          SC.sound('hit', ev.amount >= 7);
        }
        if (ev.absorbed > 0) {
          floatText(ev.side, 'shield −' + ev.absorbed, 'blocked');
          SC.sound('blocked');
        }
      }
      if (ev.type === 'block' && ev.amount > 0) {
        floatText(ev.side, '+' + ev.amount + ' SHIELD', 'shield');
        SC.sound('shield');
      }
      if (ev.type === 'heal' && ev.amount > 0) {
        floatText(ev.side, '+' + ev.amount + ' LIFE', 'heal');
        SC.sound('heal');
      }
      if (ev.type === 'energy') floatText(ev.side, '+' + ev.amount + ' ENERGY', 'energy');
      if (ev.type === 'draw' && ev.side === 'player') SC.sound('draw');
    });
  }

  SC.render = render;
  SC.cardEl = cardEl;
  SC.playEvents = playEvents;
  SC.esc = esc;
})();
