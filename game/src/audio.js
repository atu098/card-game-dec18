// Salt & Cinder — tiny WebAudio synth. No audio files, no network:
// every sound is an oscillator with a short envelope. Each suit has its
// own pitch (see cards.js), so a Tide chain literally sounds different
// from an Ember chain. M mutes; the context only starts after the first
// click or keypress, as browsers require.
(function () {
  'use strict';
  var SC = window.SC;
  var ctx = null;
  var muted = false;

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (muted) return;
    var ac = ensure();
    if (!ac) return;
    var t0 = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var amp = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain || 0.12, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  var sounds = {
    play: function (suit) {
      var base = (SC.SUITS[suit] || {}).pitch || 440;
      tone(base, 0.16, 'triangle', 0.14);
      tone(base * 1.5, 0.2, 'sine', 0.08, null, 0.05);
    },
    hit: function (big) {
      tone(big ? 160 : 210, 0.22, 'sawtooth', 0.1, 60);
      tone(90, 0.18, 'sine', 0.16, 45);
    },
    blocked: function () { tone(660, 0.12, 'square', 0.05, 520); },
    heal: function () {
      tone(523, 0.18, 'sine', 0.1);
      tone(659, 0.18, 'sine', 0.1, null, 0.09);
      tone(784, 0.26, 'sine', 0.1, null, 0.18);
    },
    shield: function () { tone(440, 0.16, 'triangle', 0.1, 587); },
    draw: function () { tone(880, 0.07, 'sine', 0.05, 1175); },
    turn: function () { tone(392, 0.14, 'triangle', 0.09); },
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) {
        tone(f, 0.34, 'triangle', 0.13, null, i * 0.14);
      });
    },
    lose: function () {
      [392, 330, 262, 196].forEach(function (f, i) {
        tone(f, 0.38, 'triangle', 0.12, null, i * 0.17);
      });
    }
  };

  SC.sound = function (name, arg) {
    if (sounds[name]) sounds[name](arg);
  };
  SC.toggleMute = function () {
    muted = !muted;
    return muted;
  };
  SC.isMuted = function () { return muted; };
})();
