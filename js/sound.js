/* Sound effects, made on the spot with the Web Audio API so there are no files to load. */
(function () {
  "use strict";
  const WS = (window.WS = window.WS || {});
  let ctx = null, out = null, on = true;

  function ready() {
    if (!on) return false;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = 0.5;
      const soft = ctx.createDynamicsCompressor();
      out.connect(soft); soft.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return true;
  }
  function note(freq, at, len, type, vol, glide) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function hiss(at, len, freq, vol) {
    const t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * len), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 0.8; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  const play = (fn) => (...a) => { try { if (ready()) fn(...a); } catch (e) { /* sound is never worth breaking the game */ } };

  const LAND = {
    0: () => { note(196, 0, 0.28, "triangle", 0.2); note(147, 0.18, 0.5, "triangle", 0.2); },
    1: () => { note(392, 0, 0.12, "square", 0.05); note(330, 0.12, 0.22, "square", 0.05); },
    2: () => { note(392, 0, 0.14, "triangle", 0.2); note(494, 0.12, 0.3, "triangle", 0.2); },
    3: () => [392, 494, 587, 784].forEach((f, i) => note(f, i * 0.07, 0.5, "triangle", 0.16)),
    4: () => { [392, 494, 587, 784, 988].forEach((f, i) => note(f, i * 0.07, 0.9, "triangle", 0.15)); note(196, 0, 1.1, "triangle", 0.2); note(1568, 0.3, 1, "sine", 0.05); },
    5: () => {
      [[523, 0], [523, 0.12], [523, 0.24], [698, 0.36], [659, 0.6], [698, 0.72], [784, 0.84], [1047, 1.02]].forEach(([f, t], i) => {
        note(f, t, i === 7 ? 1.4 : 0.22, "sawtooth", 0.07); note(f / 2, t, i === 7 ? 1.4 : 0.22, "triangle", 0.14);
      });
      [523, 659, 784].forEach((f) => note(f, 1.02, 1.6, "triangle", 0.12));
      for (let i = 0; i < 14; i++) note(1568 + Math.random() * 1600, 1 + i * 0.09, 0.4, "sine", 0.03);
    }
  };

  WS.sound = {
    set(v) { on = v; if (!v && ctx) ctx.suspend().catch(() => {}); },
    get on() { return on; },
    wake: play(() => {}),
    start: play(() => { note(523, 0, 0.08, "triangle", 0.12); note(784, 0.08, 0.14, "triangle", 0.12); }),
    tick: play((last) => note(last ? 988 : 740, 0, 0.07, "square", 0.05)),
    no: play(() => { note(185, 0, 0.12, "square", 0.08); note(139, 0.11, 0.2, "square", 0.08); }),
    stamp: play(() => { hiss(0, 0.09, 420, 0.7); note(130, 0, 0.14, "sine", 0.4, 60); }),
    climb: play((p) => note(260 + p * 760, 0, 0.05, "triangle", 0.07)),
    floor: play((n) => note([0, 330, 392, 494, 587, 784][n], 0, 0.22, "sine", 0.16)),
    land: play((n) => LAND[n]()),
    copy: play(() => note(880, 0, 0.12, "triangle", 0.12))
  };
})();
