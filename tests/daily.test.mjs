import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const w = load(["js/config.js", "js/sentences.js", "js/store.js"]);
const pos = Object.fromEntries(w.WS_SENTENCES.map((s) => [s.id, s.pos]));

test("the same date always deals the same five, on any device", () => {
  const again = load(["js/config.js", "js/sentences.js", "js/store.js"]);
  for (const n of [1, 2, 77, 365, 1000]) assert.deepEqual([...w.WS.dailyIds(n)], [...again.WS.dailyIds(n)]);
});

test("1,000 days: five different sentences, no repeats two days running, a mix of parts of speech, all 25 used equally", () => {
  const seen = {};
  let last = [];
  for (let n = 1; n <= 1000; n++) {
    const ids = [...w.WS.dailyIds(n)];
    assert.equal(new Set(ids).size, 5, `day ${n}`);
    assert.ok(!ids.some((id) => last.includes(id)), `day ${n} repeats yesterday`);
    assert.ok(new Set(ids.map((id) => pos[id])).size >= 3, `day ${n} is samey`);
    ids.forEach((id) => (seen[id] = (seen[id] || 0) + 1));
    last = ids;
  }
  assert.deepEqual([...new Set(Object.values(seen))], [200]);
});

test("day numbers follow the calendar, including clock changes and dates before launch", () => {
  assert.equal(w.WS.dayNumber(new Date(2026, 11, 22, 0, 1)), 1);
  assert.equal(w.WS.dayNumber(new Date(2026, 11, 22, 23, 59)), 1);
  assert.equal(w.WS.dayNumber(new Date(2026, 11, 23, 0, 0)), 2);
  assert.equal(w.WS.dayNumber(new Date(2027, 2, 14, 12)) + 1, w.WS.dayNumber(new Date(2027, 2, 15, 12)));
  for (const n of [0, -1, -40]) assert.equal(new Set(w.WS.dailyIds(n)).size, 5);
});

test("endless practice goes through all 25 before repeating", () => {
  const drawn = [];
  for (let i = 0; i < 5; i++) drawn.push(...w.WS.drawPractice());
  assert.equal(new Set(drawn).size, 25);
  for (let i = 0; i < 40; i++) assert.equal(new Set(w.WS.drawPractice()).size, 5);
});

test("progress survives a reload, and damaged or blocked storage can't break the game", () => {
  const files = ["js/config.js", "js/sentences.js", "js/store.js"];
  const shelf = {}, localStorage = { getItem: (k) => shelf[k] ?? null, setItem: (k, v) => (shelf[k] = String(v)) };
  load(files, { localStorage }).WS.store.save({ streak: 4, best: 377, days: { 3: { rounds: [] } } });
  const back = load(files, { localStorage }).WS.store.read();
  assert.equal(back.streak, 4);
  assert.equal(back.best, 377);
  assert.ok(back.days[3]);
  for (const bad of ["{", "null", "[]", '"x"', "7", '{"days":5,"deck":"no"}', '{"days":null}']) {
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
  const files = ["js/config.js", "js/sentences.js", "js/store.js"];
  for (const [shelf, sound] of [[{ "wordsmith.v2": '{"sound":false,"best":480,"streak":3}' }, false], [{ "wordsmith.v1": '{"sound":false}' }, false], [{ "wordsmith.v2": '{"sound":true,"best":480}' }, true], [{}, true], [{ "wordsmith.v2": "{broken" }, true]]) {
    const d = load(files, { localStorage: { getItem: (k) => shelf[k] ?? null, setItem() {} } }).WS.store.read();
    assert.equal(d.sound, sound, JSON.stringify(shelf));
    assert.equal(d.best + d.streak, 0);
  }
});
