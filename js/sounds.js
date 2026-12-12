/* Timer sounds, made with Web Audio (no sound files).
   Sounds.play(ctx, name, when?) plays on any AudioContext or OfflineAudioContext:
     "warn"   – two rising bell notes when time is getting low
     "tick"   – a soft tick for each of the last seconds
     "buzzer" – the time's-up buzzer
   Sounds.unlock() / Sounds.ctx(): one shared AudioContext for the page, unlocked during a tap.
   iPhones and iPads mute Web Audio in silent mode and suspend it between taps; unlock() handles both. */
(function () {
  "use strict";

  function out(ctx) {
    // light compression so overlapping sounds never clip
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 4;
    comp.connect(ctx.destination);
    return comp;
  }

  function bell(ctx, dest, freq, t0, len, peak) {
    [[1, 1], [2, 0.25], [3, 0.08]].forEach(([mult, level]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak * level, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + len / mult);
      o.connect(g).connect(dest);
      o.start(t0);
      o.stop(t0 + len + 0.05);
    });
  }

  const SOUNDS = {
    // two rising bell notes, played twice: "time is getting low"
    warn(ctx, dest, t) {
      [[0, 784], [0.16, 1047], [0.42, 784], [0.58, 1047]].forEach(([at, f]) => bell(ctx, dest, f, t + at, 0.55, 0.4));
      return 1.2;
    },
    // short wooden tick for the final countdown
    tick(ctx, dest, t) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(1400, t);
      o.frequency.exponentialRampToValueAtTime(900, t + 0.05);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.9, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + 0.09);
      return 0.1;
    },
    // game-show style buzzer: two detuned square waves, filtered so it's loud but not harsh
    buzzer(ctx, dest, t) {
      const len = 1.1;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 2200;
      filter.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.42, t + 0.015);
      g.gain.setValueAtTime(0.42, t + len - 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      filter.connect(g).connect(dest);
      [146.8, 155.6, 293.6].forEach((f, k) => {
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = k === 2 ? "sawtooth" : "square";
        o.frequency.value = f;
        og.gain.value = k === 2 ? 0.25 : 0.5;
        o.connect(og).connect(filter);
        o.start(t);
        o.stop(t + len + 0.02);
      });
      return len;
    },
  };

  function play(ctx, name, when) {
    const fn = SOUNDS[name];
    if (!ctx || !fn) return 0;
    const dest = ctx.__soundsOut || (ctx.__soundsOut = out(ctx));
    return fn(ctx, dest, Math.max(when ?? 0, ctx.currentTime) + 0.01);
  }

  // ---- the page's shared context
  let shared = null;
  function ctx() {
    if (!shared) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      shared = new AC();
    }
    return shared;
  }

  // Call from inside a tap or key press. Safe to call often.
  function unlock() {
    try {
      // Safari 16.4+: treat this like media playback, so it isn't muted by the silent switch
      if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback";
    } catch { /* ignore */ }
    const c = ctx();
    if (!c) return;
    if (c.state !== "running") { try { c.resume(); } catch { /* ignore */ } }
    if (!c.__primed) {
      // older iOS needs a sound to start during the tap; this one is silent
      try {
        const b = c.createBuffer(1, 1, 22050);
        const s = c.createBufferSource();
        s.buffer = b;
        s.connect(c.destination);
        s.start(0);
        c.__primed = true;
      } catch { /* ignore */ }
    }
  }

  function playNow(name) {
    const c = ctx();
    if (!c) return;
    if (c.state !== "running") { try { c.resume(); } catch { /* ignore */ } }
    try { play(c, name); } catch { /* audio unavailable */ }
  }

  const api = { play, playNow, unlock, ctx, names: Object.keys(SOUNDS) };
  if (typeof window !== "undefined") window.Sounds = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
