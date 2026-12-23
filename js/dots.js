/* Pictures made of round dots: an even grid on the left, and rows that break out of it and run to the right.
   The words Thesis, Point, Evidence and Analysis stand at the end of such rows on the title, and Shakespeare's texts
   have the whole picture. tools/dots.mjs saves it as a file. */
(function (root) {
  "use strict";
  const WS = (root.WS = root.WS || {});
  const SHAKESPEARE = { cols: 80, rows: 45, edge: 34, seed: 8 };      // 16:9
  const SIZE = 0.66;                                                  // the width of a dot, where the grid is 1

  /* The dots, row by row, as runs: [row, first column, last column]. The same seed always gives the same picture,
     and asking for more rows only adds to the bottom of it. */
  function pattern({ cols, rows, edge, seed }) {
    let a = seed >>> 0;
    const random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const between = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), room = cols - edge, runs = [];
    let row = 0, before = "";
    while (row < rows) {
      const x = random();
      let kind = x < 0.34 ? "still" : x < 0.56 ? "short" : x < 0.82 ? "mid" : "long";
      // white above and below most streaks, so that each one reads as a line of its own
      if (kind === before || (before !== "still" && kind !== "still" && random() < 0.72)) kind = before !== "still" ? "still" : random() < 0.6 ? "mid" : "long";
      before = kind;
      const many = kind === "still" ? between(1, 3) : kind === "long" ? (random() < 0.3 ? 2 : 1) : between(1, 2);
      const reach = room * (kind === "short" ? 0.06 + random() * 0.14 : kind === "mid" ? 0.24 + random() * 0.34 : 0.66 + random() * 0.5);
      for (let i = 0; i < many; i++, row++) {
        if (kind === "still") { runs.push([row, 0, edge - 1]); continue; }
        const bite = kind === "short" ? 0 : between(0, 3), gap = kind === "short" ? between(0, 1) : between(1, 3), stop = edge - 1 - bite;
        const end = Math.min(cols - 1, Math.round(edge + reach * (i ? 0.45 + random() * 0.4 : 1)));
        runs.push([row, 0, stop], [row, stop + 1 + gap, end]);
        if (end < cols - 6 && random() < 0.42) {                      // the last few got away
          const from = end + between(2, 5), to = from + between(0, 2);
          if (to < cols) runs.push([row, from, to]);
        }
      }
    }
    return runs.filter((r) => r[0] < rows);
  }

  // A run is one line, dashed with dashes of no length and round ends, so a thousand dots cost next to nothing.
  const line = (runs, pitch) => runs.map(([r, a, b]) => `M${(a + 0.5) * pitch} ${(r + 0.5) * pitch}h${(b - a + 0.1) * pitch}`).join("");

  let playing = 0;
  /* Fills `host` with runs of dots. With `move`, everything right of `edge` slides out of the grid once,
     and `arrived(row)` is called as each row gets to its end. */
  function draw(host, { runs, pitch, edge, move, arrived }) {
    cancelAnimationFrame(playing);
    const grid = runs.filter((r) => r[2] < edge), free = runs.filter((r) => r[2] >= edge);
    const look = `fill="none" stroke="currentColor" stroke-width="${pitch * SIZE}" stroke-linecap="round" stroke-dasharray=".001 ${pitch - 0.001}"`;
    let svg = host.querySelector("svg.field");
    if (!svg) { host.insertAdjacentHTML("afterbegin", '<svg class="field" aria-hidden="true"></svg>'); svg = host.firstElementChild; }
    svg.innerHTML = `<path ${look} d="${line(grid, pitch)}"/><path ${look} d="${move ? "" : line(free, pitch)}"/>`;
    if (!move) return;
    const out = svg.lastChild, t0 = performance.now(), there = new Set();
    // Rows start a little apart, in an order that looks like chance
    const when = free.map(([r, a, b]) => { const at = ((r * 7) % 12) * 45, takes = 260 + (b - edge) * 11; return [at, takes]; });
    const step = (now) => {
      let busy = false;
      const seen = [];
      free.forEach(([r, a, b], i) => {
        const [at, takes] = when[i], x = Math.min(1, Math.max(0, (now - t0 - at) / takes)), front = edge - 4 + (b - edge + 4) * (1 - Math.pow(1 - x, 3));
        if (x < 1) busy = true; else if (arrived && !there.has(r)) { there.add(r); arrived(r); }
        if (x > 0 && front >= a) seen.push([r, a, Math.min(b, Math.round(front))]);
      });
      out.setAttribute("d", line(seen, pitch));
      if (busy) playing = requestAnimationFrame(step);
    };
    playing = requestAnimationFrame(step);
  }

  // The nearest grid that lands on whole pixels, so that every dot looks the same
  const whole = (px) => { const dpr = root.devicePixelRatio || 1; return Math.max(1, Math.round(px * dpr)) / dpr; };

  // Has `host` kept the size it had the last time? Then its picture can stay, and rows on their way are left alone.
  function same(host) {
    const now = [host.clientWidth, host.clientHeight, root.devicePixelRatio].join(" "), before = host.dataset.size;
    host.dataset.size = now;
    return now === before;
  }

  // The picture for Shakespeare, in the width of `host`: the same rows everywhere, and only as many as there is room for
  function shakespeare(host, move) {
    const w = host.clientWidth, h = host.clientHeight, S = SHAKESPEARE;
    if (!w || !h || (same(host) && !move)) return;
    const pitch = whole(w / S.cols), cols = Math.ceil(w / pitch - 0.2), rows = Math.floor(h / pitch + 0.2);
    const runs = pattern({ ...S, rows }).filter((r) => r[1] < cols).map(([r, a, b]) => [r, a, b === S.cols - 1 ? cols - 1 : Math.min(b, cols - 1)]);
    draw(host, { runs, pitch, edge: S.edge, move });
  }

  WS.dots = { pattern, draw, whole, same, shakespeare, SHAKESPEARE, SIZE };
})(typeof window === "undefined" ? globalThis : window);
