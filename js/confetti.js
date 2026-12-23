/* Gold dots, plus the letters of the winning word. */
(function () {
  "use strict";
  const WS = (window.WS = window.WS || {});
  const GOLD = ["#ffd95a", "#ffc526", "#f2ae00", "#c98500", "#fff0b8"];
  let stop = null;

  // Fills `host`, over its first child (the books) and under the rest, so the word and score stay readable.
  WS.confetti = function (word, host) {
    if (stop) stop();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.className = "confetti"; c.setAttribute("aria-hidden", "true");
    host.insertBefore(c, host.children[1] || null);
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = host.clientWidth, H = host.clientHeight;
    c.width = W * dpr; c.height = H * dpr; g.scale(dpr, dpr);
    const letters = word.toUpperCase().replace(/[^A-Z]/g, "").split("");
    const n = Math.round(Math.min(190, 90 + W / 8)), bits = [];
    for (let i = 0; i < n; i++) {
      const side = i % 3, letter = i % 6 === 0 ? letters[(i / 6) % letters.length | 0] : null;
      const a = side === 2 ? Math.PI / 2 + (Math.random() - 0.5) * 0.9 : side ? Math.PI * (1.15 + Math.random() * 0.3) : -Math.PI * (0.15 + Math.random() * 0.3);
      const v = side === 2 ? 60 + Math.random() * 160 : (0.75 + Math.random() * 0.75) * Math.sqrt(H) * 34;
      bits.push({
        x: side === 2 ? Math.random() * W : side ? W + 10 : -10, y: side === 2 ? -20 - Math.random() * H * 0.5 : H * (0.55 + Math.random() * 0.25),
        vx: Math.cos(a) * v * (side === 2 ? 0.3 : 0.62), vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 9, f: Math.random() * 6.3, vf: 4 + Math.random() * 8,
        w: letter ? 0 : 4 + Math.random() * 5, letter, size: 20 + Math.random() * 22, c: GOLD[Math.random() * GOLD.length | 0]
      });
    }
    let raf, t0 = performance.now(), last = t0;
    const end = () => { cancelAnimationFrame(raf); c.remove(); stop = null; };
    const draw = (now) => {
      const dt = Math.min(0.034, (now - last) / 1000), age = (now - t0) / 1000;
      last = now;
      g.clearRect(0, 0, W, H);
      g.globalAlpha = Math.max(0, Math.min(1, (4.6 - age) / 0.9));
      let live = 0;
      for (const b of bits) {
        b.vy += 620 * dt; b.vx *= 1 - 0.9 * dt; b.vy *= 1 - 1.15 * dt;
        b.x += (b.vx + Math.sin(b.f) * 34) * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.f += b.vf * dt;
        if (b.y > H + 40) continue;
        live++;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r);
        if (b.letter) { g.font = "500 " + b.size + 'px "Schibsted Grotesk", "Helvetica Neue", Arial, sans-serif'; g.fillStyle = "#fffdf2"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(b.letter, 0, 0); }
        else { const s = Math.cos(b.f); g.scale(1, s); g.fillStyle = s > 0 ? b.c : "#a66f00"; g.beginPath(); g.arc(0, 0, b.w, 0, 7); g.fill(); }
        g.restore();
      }
      if (age < 4.6 && live) raf = requestAnimationFrame(draw); else end();
    };
    raf = requestAnimationFrame(draw);
    stop = end;
  };
  WS.confetti.stop = () => stop && stop();
})();
