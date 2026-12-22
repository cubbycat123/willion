import { test } from "node:test";
import assert from "node:assert/strict";
import { load, read } from "./load.mjs";

const w = load(), J = w.WS.judge, S = Object.fromEntries(w.WS_SENTENCES.map((s) => [s.id, s]));
const ctx = () => ({ tried: new Set(), used: new Set() });
const rule = (word, id, c) => J.rule(word, S[id], c || ctx());

test("the five tiers cover 0 to 100 at exactly the right boundaries", () => {
  const want = { 0: "Dr. Seuss", 20: "Dr. Seuss", 21: "Jeff Kinney", 45: "Jeff Kinney", 46: "J.K. Rowling", 70: "J.K. Rowling", 71: "Edgar Allan Poe", 89: "Edgar Allan Poe", 90: "William Shakespeare", 100: "William Shakespeare" };
  for (const [score, name] of Object.entries(want)) assert.equal(w.WS.tierOf(Number(score)).name, name, `score ${score}`);
});

test("all 25 starter sentences are in, with the common and rare words from the brief", () => {
  const brief = { 1: "scrambled absconded skittered", 2: "walked glided perambulated", 3: "bad dubious specious", 4: "angrily petulantly despondently", 5: "panic trepidation pandemonium", 6: "ran careened bolted", 7: "badly imperceptibly convulsively", 8: "big ostentatious gargantuan", 9: "small minuscule inconspicuous", 10: "jumped vaulted pounced", 11: "calmness nonchalance equanimity", 12: "shook groaned buckled", 13: "blank vacant inscrutable", 14: "quickly deftly effortlessly", 15: "gross putrid foul", 16: "pushed elbowed navigated", 17: "chaos bedlam mayhem", 18: "secretly surreptitiously covertly", 19: "loud raucous boisterous", 20: "ate devoured inhaled", 21: "boring monotonous soporific", 22: "quickly profusely abjectly", 23: "steep precipitous craggy", 24: "anger outrage uproar", 25: "silently soundlessly imperceptibly" };
  assert.equal(w.WS_SENTENCES.length, 25);
  for (const [id, words] of Object.entries(brief)) {
    const s = S[id], [common, ...rare] = words.split(" ");
    assert.equal(w.WS.crowdOf(s)[0].word, common, `sentence ${id}`);
    assert.deepEqual([...s.picks], rare, `sentence ${id}`);
    assert.equal(s.text.split("______").length, 2, `sentence ${id} has one blank`);
  }
});

test("the crowd favourite lands in Dr. Seuss and both rare words land in Shakespeare", () => {
  for (const s of w.WS_SENTENCES) {
    const fav = rule(w.WS.crowdOf(s)[0].word, s.id);
    assert.ok(fav.ok && fav.tier === 1, `${s.id} ${fav.word} ${fav.score}`);
    for (const p of s.picks) { const r = rule(p, s.id); assert.ok(r.ok && r.tier === 5 && r.pick, `${s.id} ${p} ${r.score}`); }
    for (const c of w.WS.crowdOf(s)) { const r = rule(c.word, s.id); assert.ok(r.ok && r.tier <= 2, `${s.id} ${c.word} ${r.score}`); }
  }
});

test("every word on a sentence's own list is accepted and scored 0 to 100", () => {
  for (const s of w.WS_SENTENCES) {
    const f = J.sense(s);
    for (const k of [...f.yes, ...f.maybe]) {
      const r = rule(k, s.id);
      assert.ok(r.ok, `${s.id} ${k}: ${r.reason}`);
      assert.ok(Number.isInteger(r.score) && r.score >= 0 && r.score <= 100, `${s.id} ${k} ${r.score}`);
      assert.equal(w.WS.tierOf(r.score).n, r.tier);
    }
  }
});

test("wrong part of speech is refused, and the judge says which one it wanted", () => {
  for (const [word, id, wants] of [["quickly", 1, "a past-tense verb"], ["purple", 1, "a past-tense verb"], ["banana", 6, "a past-tense verb"], ["quietly", 5, "a noun"], ["gigantic", 11, "a noun"], ["devoured", 14, null], ["furniture", 4, "an adverb"], ["scrambled", 25, null], ["happily", 17, "a noun"], ["swiftly", 20, "a past-tense verb"], ["dogs", 1, "a past-tense verb"], ["water", 12, "a past-tense verb"]]) {
    const r = rule(word, id);
    assert.equal(r.ok, false, `${word} in ${id}`);
    assert.equal(r.reason, "pos", `${word} in ${id}: ${r.reason}`);
    if (wants) assert.ok(r.message.includes(wants), r.message);
  }
});

test("the right verb in the wrong tense gets a tense ruling, and stays editable", () => {
  for (const [word, id] of [["scramble", 1], ["scrambling", 1], ["scrambles", 1], ["run", 6], ["eat", 20], ["eaten", 20], ["collapse", 12], ["leaping", 10], ["jump", 10], ["climbs", 1], ["fly", 2], ["climb", 1]]) {
    const r = rule(word, id);
    assert.equal(r.reason, "tense", `${word}: ${r.reason}`);
    assert.equal(r.keep, true);
  }
});

test("gibberish, numbers, phrases, names and grammar words are refused", () => {
  for (const [word, reason] of [["asdfgh", /mash|unknown/], ["xqzt", /mash|unknown/], ["blorptastic", /unknown|typo/], ["zzzzz", /mash|unknown/], ["flibberwocked", /unknown/], ["12345", /letters/], ["run4", /letters/], ["", /empty/], ["   ", /empty/], ["ran away quickly", /phrase/], ["Kevin", /name/], ["London", /name/], ["Beyonce", /name|unknown/], ["the", /glue/], ["because", /glue/]])
    for (const id of [1, 3, 4, 5]) {
      const r = rule(word, id);
      assert.equal(r.ok, false, word);
      assert.match(r.reason, reason, `${word} in ${id}: ${r.reason}`);
    }
});

test("real words that make no sense in the sentence are refused", () => {
  for (const [id, words] of Object.entries({ 1: "photosynthesized subscribed graduated alphabetized", 2: "invoiced purchased", 3: "carnivorous triangular nocturnal", 5: "spreadsheet furniture algebra", 8: "bilingual vegetarian", 9: "carbonated", 11: "spreadsheet asphalt", 12: "apologized subscribed", 13: "rectangular carbonated", 15: "punctual bilingual", 17: "algebra citizenship", 19: "rectangular", 20: "apologized believed", 21: "rectangular carnivorous", 23: "bilingual punctual", 24: "furniture geometry" }))
    for (const word of words.split(" ")) { const r = rule(word, id); assert.equal(r.ok, false, `${word} was accepted in ${id}`); assert.equal(r.reason, "sense", `${word} in ${id}: ${r.reason}`); }
});

test("a misspelled word is played as the word it was meant to be, with that word's score", () => {
  for (const [typed, id, want] of [["absconnded", 1, "absconded"], ["scrambeld", 1, "scrambled"], ["surreptitously", 18, "surreptitiously"], ["preciptous", 23, "precipitous"], ["pandimoneum", 5, "pandemonium"], ["bosterous", 19, "boisterous"], ["humungus", 8, "humungous"], ["diaster", 17, "disaster"], ["suttle", 9, "subtle"]]) {
    const r = rule(typed, id);
    assert.ok(r.ok, `${typed}: ${r.message}`);
    assert.equal(r.word, want);
    assert.equal(r.typed, typed);
    assert.equal(r.score, rule(want, id).score, typed);
    assert.ok(r.reaction.toLowerCase().includes(typed), `the line doesn't say what was typed: ${r.reaction}`);
  }
  assert.equal(rule("absconded", 1).typed, undefined, "a word spelled right is not reported as corrected");
});

test("a misspelled word that doesn't fit is refused by its real name", () => {
  for (const [typed, id, want, reason] of [["quikly", 1, "quickly", "pos"], ["bannana", 6, "banana", "pos"], ["scrambel", 1, "scramble", "tense"], ["photosynthesised", 1, "photosynthesised", "sense"]]) {
    const r = rule(typed, id);
    assert.equal(r.ok, false, typed);
    assert.equal(r.word, want);
    assert.equal(r.reason, reason, `${typed}: ${r.reason}`);
    if (typed !== want) assert.ok(r.message.toLowerCase().includes(want), r.message);
  }
});

test("a real word is judged as typed, and a near miss is only suggested", () => {
  for (const [word, id, want] of [["wondered", 2, "wandered"], ["hoped", 10, "hopped"]]) {
    const r = rule(word, id);
    assert.equal(r.ok, false, word);
    assert.equal(r.word, word);
    assert.equal(r.suggest, want);
  }
});

test("the right word in the wrong shape gets the right shape suggested", () => {
  for (const [word, id, want] of [["run", 6, "ran"], ["eaten", 20, "ate"], ["jumping", 10, "jumped"], ["scurries", 1, "scurried"], ["quiet", 18, "quietly"], ["pathetically", 3, "pathetic"], ["happy", 5, "happiness"]]) {
    const r = rule(word, id);
    assert.equal(r.ok, false, word);
    assert.equal(r.suggest, want, word);
  }
});

test("every suggestion can be played", () => {
  const words = "scramble run flown spring sad quick violent quietly badly chaotic wondered hoped loopily hidden terror anger silently".split(" ");
  for (const s of w.WS_SENTENCES) for (const x of words) { const r = J.rule(x, s, ctx()); if (!r.ok && r.suggest) assert.ok(J.rule(r.suggest, s, ctx()).ok, `${s.id} ${x}: ${r.suggest}`); }
});

test("gibberish and swear words are refused without a guess", () => {
  const swear = Buffer.from("c2hpdHRlZA==", "base64").toString();
  for (const x of ["zzxqv", "asdfgh", "qwertyuiop", "blorptastic", swear]) for (const id of [1, 3, 5, 14]) {
    const r = rule(x, id);
    assert.equal(r.ok, false, `sentence ${id}`);
    assert.ok(!r.typed && !r.suggest, `sentence ${id}: ${r.suggest}`);
  }
});

test("British, Canadian and American spellings count the same", () => {
  for (const [a, b, id] of [["realized", "realised", null], ["skeptical", "sceptical", 13], ["colorless", "colourless", 9], ["humor", "humour", 11], ["traumatized", "traumatised", 13], ["gray", "grey", null]]) {
    assert.equal(J.curve(J.look(a).zipf), J.curve(J.look(b).zipf), `${a} and ${b}`);
    if (id) { const x = rule(a, id), y = rule(b, id); assert.equal(x.ok, y.ok, `${a} and ${b} in ${id}`); assert.equal(x.score, y.score); }
  }
});

test("a word cut short by the clock can be finished, and the judge says so", () => {
  const c = Object.assign(ctx(), { late: true }), r = rule("surreptitiou", 18, c);
  assert.equal(r.suggest, "surreptitiously");
  const done = J.rule(r.suggest, S[18], c, "surreptitiou");
  assert.ok(done.ok && done.typed === "surreptitiou" && done.reaction.includes("surreptitiou”"), done.reaction);
});

test("words coined by the game's own authors count, and so do adjectives made from their names", () => {
  for (const [word, id, shown] of [["splinched", 1], ["grinched", 20], ["frumious", 15], ["cromulent", 3], ["apparated", 1], ["shakespearean", 21, "Shakespearean"], ["dickensian", 9, "Dickensian"], ["seussian", 19, "Seussian"], ["poe-esque", 23, "Poe-esque"]]) {
    const r = rule(word, id);
    assert.ok(r.ok && !r.typed, `${word}: ${r.message || "changed to " + r.word}`);
    assert.equal(r.word, shown || word);
  }
  for (const word of ["french", "British", "italian", "london"]) { const r = rule(word, 3); assert.equal(r.reason, "name", word); assert.equal(r.suggest, ""); }
});

test("capitals, spaces, accents and stray punctuation don't matter", () => {
  for (const [word, id] of [[" Absconded! ", 1], ["ABSCONDED", 1], ["blasé", 13], ["blase", 13], ["half-baked", 3], ["halfbaked", 3]]) assert.ok(rule(word, id).ok, word);
});

test("a refused word tried again is remembered", () => {
  const c = ctx();
  assert.equal(rule("quickly", 1, c).reason, "pos");
  assert.equal(rule("Quickly", 1, c).reason, "again");
  assert.ok(rule("scrambled", 1, c).ok);
});

test("a or an, by sound", () => {
  const want = { a: "dubious unique one-off useless european steep", an: "ostentatious inconspicuous honest hour-long unusual awful unsettling" };
  for (const [art, words] of Object.entries(want)) for (const x of words.split(" ")) assert.equal(w.WS.article(x), art, x);
});

test("no message leaves a placeholder behind or runs long", () => {
  const words = "quickly purple banana scramble scrambling asdfgh Kevin the 123 absconnded photosynthesized bigger biggest nicely nice bilingual happy".split(" ");
  for (const s of w.WS_SENTENCES) {
    const c = ctx();
    for (const x of [...words, ...words, "", w.WS.crowdOf(s)[0].word, ...s.picks]) {
      const r = J.rule(x, s, c), m = r.ok ? r.reaction : r.message;
      assert.ok(m && !/[{}]|undefined|null/.test(m), `${s.id} ${x}: ${m}`);
      assert.ok(m.length <= 96, `${m.length}: ${m}`);
      assert.ok(!/'/.test(m), `straight quote: ${m}`);
    }
  }
});

test("the title screen's demo words show the judge's real scores", () => {
  const list = JSON.parse(read("js/app.js").match(/const DEMO = (\[\[.*?\]\]);/)[1]);
  list.forEach(([word, score], i) => {
    assert.equal(Math.round(J.curve(J.look(word).zipf)), score, word);
    assert.equal(w.WS.tierOf(score).n, i + 1, word);
  });
});

test("an outside judge can overturn a refusal, and frequency still sets the score", () => {
  const r = J.overrule("glorped", S[1], "It's a word now.", 0, ctx());
  assert.ok(r.ok && r.score >= 90 && r.reaction === "It’s a word now.");
  const q = J.overrule("subscribed", S[1], "", 0, ctx());
  assert.ok(q.ok && q.score < 60, String(q.score));
});

test("answers a player might plausibly give are accepted, and silly ones are not", () => {
  const words = JSON.parse(read("tests/player_words.json"));
  for (const s of w.WS_SENTENCES) {
    for (const x of words[s.id].yes.split(" ")) { const r = rule(x, s.id); assert.ok(r.ok, `${x} was refused in ${s.id} (${r.reason})`); }
    for (const x of words[s.id].no.split(" ")) assert.equal(rule(x, s.id).ok, false, `${x} was accepted in ${s.id}`);
  }
});
