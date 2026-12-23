import { test } from "node:test";
import assert from "node:assert/strict";
import { load, read } from "./load.mjs";

const { pattern, SHAKESPEARE } = load(["js/dots.js"]).WS.dots;
const plain = (x) => JSON.parse(JSON.stringify(x));
const dotsOf = (runs) => runs.flatMap(([row, from, to]) => Array.from({ length: to - from + 1 }, (_, i) => `${from + i} ${row}`));

test("the same seed always gives the same picture, and another seed another one", () => {
  assert.deepEqual(plain(pattern(SHAKESPEARE)), plain(pattern(SHAKESPEARE)));
  assert.notDeepEqual(plain(pattern(SHAKESPEARE)), plain(pattern({ ...SHAKESPEARE, seed: SHAKESPEARE.seed + 1 })));
});

test("the Shakespeare picture is 16:9", () => assert.equal(SHAKESPEARE.cols * 9, SHAKESPEARE.rows * 16));

test("any seed: every dot is on the grid, none is there twice, the left side is full, and some rows break out of it", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { cols, rows, edge } = SHAKESPEARE, runs = pattern({ ...SHAKESPEARE, seed }), dots = dotsOf(runs), all = new Set(dots);
    assert.equal(all.size, dots.length, `seed ${seed} draws a dot twice`);
    for (const [row, from, to] of runs) assert.ok(row >= 0 && row < rows && from >= 0 && from <= to && to < cols, `seed ${seed}, row ${row}`);
    for (let row = 0; row < rows; row++) for (let col = 0; col < edge - 4; col++) assert.ok(all.has(`${col} ${row}`), `seed ${seed} has a hole at ${col} ${row}`);
    const free = new Set(runs.filter((r) => r[2] >= edge).map((r) => r[0])).size / rows;
    assert.ok(free > 0.2 && free < 0.75, `seed ${seed}: ${free} of the rows break out`);
  }
});

test("a taller picture only gets more rows at the bottom", () => {
  const short = plain(pattern({ ...SHAKESPEARE, rows: 20 })), tall = plain(pattern({ ...SHAKESPEARE, rows: 60 }));
  assert.deepEqual(tall.filter((r) => r[0] < 20), short);
});

test("the saved picture has the same dots as the page (node tools/dots.mjs draws it again)", () => {
  const cell = 1920 / SHAKESPEARE.cols, saved = [...read("art/shakespeare-dots.svg").matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => `${m[1] / cell - 0.5} ${m[2] / cell - 0.5}`);
  assert.deepEqual(saved.sort(), dotsOf(plain(pattern(SHAKESPEARE))).sort());
});
