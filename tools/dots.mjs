/* Saves the picture for Shakespeare as files, 16:9 and black on white: art/shakespeare-dots.svg (every dot is a circle)
   and art/shakespeare-dots.png (3840 × 2160). js/dots.js decides where the dots go, so the files match the page.

     node tools/dots.mjs        the picture on the page
     node tools/dots.mjs 12     the same idea with another set of rows, as art/shakespeare-dots-12.svg and .png */
import fs from "node:fs";
import zlib from "node:zlib";
import "../js/dots.js";

const { pattern, SHAKESPEARE, SIZE } = globalThis.WS.dots;
const seed = Number(process.argv[2]) || SHAKESPEARE.seed;
const { cols, rows } = SHAKESPEARE, runs = pattern({ ...SHAKESPEARE, seed });
const file = new URL(`../art/shakespeare-dots${seed === SHAKESPEARE.seed ? "" : "-" + seed}`, import.meta.url);
const dotsOf = (list) => list.flatMap(([row, from, to]) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, row]));

/* ---------- vector ---------- */
function svg(cell) {
  const group = (id, list) => `<g id="${id}">\n${dotsOf(list).map(([x, y]) => `<circle cx="${(x + 0.5) * cell}" cy="${(y + 0.5) * cell}" r="${(cell * SIZE) / 2}"/>`).join("\n")}\n</g>`;
  const w = cols * cell, h = rows * cell;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n<rect width="${w}" height="${h}" fill="#fff"/>\n`
    + `${group("grid", runs.filter((r) => r[1] === 0))}\n${group("streaks", runs.filter((r) => r[1] > 0))}\n</svg>\n`;
}

/* ---------- pixels ---------- */
// All dots look the same, so one is drawn with smooth edges and then stamped on every place.
function png(cell) {
  const w = cols * cell, h = rows * cell, r = (cell * SIZE) / 2, fine = 16, dot = Buffer.alloc(cell * cell);
  for (let i = 0; i < dot.length; i++) {
    let inside = 0;
    for (let k = 0; k < fine * fine; k++) {
      const x = (i % cell) + ((k % fine) + 0.5) / fine - cell / 2, y = Math.floor(i / cell) + (Math.floor(k / fine) + 0.5) / fine - cell / 2;
      if (x * x + y * y < r * r) inside++;
    }
    dot[i] = Math.round(255 * (1 - inside / (fine * fine)));
  }
  const line = w + 1, raw = Buffer.alloc(line * h, 255);             // each line of pixels starts with a 0
  for (let y = 0; y < h; y++) raw[y * line] = 0;
  dotsOf(runs).forEach(([x, y]) => { for (let k = 0; k < cell; k++) dot.copy(raw, (y * cell + k) * line + 1 + x * cell, k * cell, (k + 1) * cell); });
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;                                                      // 8 bits per pixel, gray
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

fs.mkdirSync(new URL("../art/", import.meta.url), { recursive: true });
fs.writeFileSync(file.pathname + ".svg", svg(24));
fs.writeFileSync(file.pathname + ".png", png(48));
console.log(`${dotsOf(runs).length} dots`);
