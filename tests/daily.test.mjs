import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const files = ["js/config.js", "js/sentences.js", "js/store.js"], w = load(files);
const about = Object.fromEntries([...w.WS_SENTENCES].map((s) => [s.id, s.of])), games = w.WS_PARAGRAPHS.length;
const of = (ids) => { const all = new Set([...ids].map((id) => about[id])); assert.equal(all.size, 1, "a game is about one text"); return [...all][0]; };

test("the same date always deals the same paragraph, on any device", () => {
  const again = load(files);
  for (const n of [1, 2, 77, 365, 1000]) assert.deepEqual([...w.WS.dailyIds(n)], [...again.WS.dailyIds(n)]);
});

test("a game is one paragraph with its parts in order, and all of them have their turn before one comes back", () => {
  const parts = Object.fromEntries([...w.WS_SENTENCES].map((s) => [s.id, s.part]));
  for (let n = 1; n <= 1000; n++) {
    const ids = [...w.WS.dailyIds(n)];
    assert.deepEqual(ids.map((id) => parts[id]), ["Thesis", "Point", "Evidence", "Analysis", "Analysis"], `day ${n}`);
    assert.equal(of(ids), w.WS_PARAGRAPHS[(n - 1) % games].of, `day ${n}`);
  }
});

test("the game and the essay of a day are about the same text", () => {
  const e = load(["js/config.js", "js/sentences.js", "js/texts.js", "js/store.js"]);
  assert.equal(e.WS_TEXTS.length, games);
  for (let n = 1; n <= games * 2; n++) assert.equal(of(e.WS.dailyIds(n)), e.WS_TEXTS[(n - 1) % e.WS_TEXTS.length].id, `day ${n}`);
});

test("day numbers follow the calendar, including clock changes and dates before launch", () => {
  assert.equal(w.WS.dayNumber(new Date(2026, 11, 22, 0, 1)), 1);
  assert.equal(w.WS.dayNumber(new Date(2026, 11, 22, 23, 59)), 1);
  assert.equal(w.WS.dayNumber(new Date(2026, 11, 23, 0, 0)), 2);
  assert.equal(w.WS.dayNumber(new Date(2027, 2, 14, 12)) + 1, w.WS.dayNumber(new Date(2027, 2, 15, 12)));
  for (const n of [0, -1, -40]) assert.equal(new Set(w.WS.dailyIds(n)).size, 5);
});

test("endless practice goes through every paragraph before one comes back, and keeps today's for the daily game", () => {
  const v = load(files), today = of(v.WS.dailyIds(v.WS.dayNumber())), drawn = [];
  for (let i = 0; i < games - 1; i++) drawn.push(of(v.WS.drawPractice()));
  assert.equal(new Set(drawn).size, games - 1);
  assert.ok(!drawn.includes(today), "today's paragraph would give the daily game away");
  for (let i = 0, last = drawn.at(-1); i < 200; i++) { const next = of(v.WS.drawPractice()); assert.notEqual(next, last); assert.notEqual(next, today); last = next; }
});

test("progress survives a reload, and damaged or blocked storage can't break the game", () => {
  const shelf = {}, localStorage = { getItem: (k) => shelf[k] ?? null, setItem: (k, v) => (shelf[k] = String(v)) };
  load(files, { localStorage }).WS.store.save({ streak: 4, best: 377, days: { 3: { rounds: [] } } });
  const back = load(files, { localStorage }).WS.store.read();
  assert.equal(back.streak, 4);
  assert.equal(back.best, 377);
  assert.ok(back.days[3]);
  for (const bad of ["{", "null", "[]", '"x"', "7", '{"days":5,"deck":"no"}', '{"days":null}', '{"deck":[3,17,"nothing"]}']) {
    const v = load(files, { localStorage: { getItem: () => bad, setItem() {} } });
    const d = v.WS.store.read();
    assert.equal(d.streak, 0, bad);
    assert.equal(typeof d.days, "object", bad);
    assert.ok(d.days, bad);
    v.WS.store.save({ best: 10 });
    assert.equal(v.WS.drawPractice().length, 5, bad);
  }
  const blocked = load(files, { localStorage: { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } } });
  blocked.WS.store.save({ best: 99 });
  assert.equal(blocked.WS.store.read().best, 99);
});

test("results from earlier versions, scored another way, are left behind, but the sound setting is kept", () => {
  for (const [shelf, sound] of [[{ "wordsmith.v2": '{"sound":false,"best":480,"streak":3}' }, false], [{ "wordsmith.v1": '{"sound":false}' }, false], [{ "wordsmith.v2": '{"sound":true,"best":480}' }, true], [{}, true], [{ "wordsmith.v2": "{broken" }, true]]) {
    const d = load(files, { localStorage: { getItem: (k) => shelf[k] ?? null, setItem() {} } }).WS.store.read();
    assert.equal(d.sound, sound, JSON.stringify(shelf));
    assert.equal(d.best + d.streak, 0);
  }
});
