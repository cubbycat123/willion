import { test } from "node:test";
import assert from "node:assert/strict";
import { load, read } from "./load.mjs";

const w = load(), J = w.WS.judge, S = Object.fromEntries(w.WS_SENTENCES.map((s) => [s.id, s]));
const ctx = () => ({ tried: new Set(), used: new Set() });
const rule = (word, id, c) => J.rule(word, S[id], c || ctx());

test("the five levels cover 0 to 100 at exactly the right boundaries", () => {
  const want = { 0: "Barely Fits", 20: "Barely Fits", 21: "Sounds Odd", 45: "Sounds Odd", 46: "Makes Sense", 70: "Makes Sense", 71: "Sounds Natural", 89: "Sounds Natural", 90: "Perfect Fit", 100: "Perfect Fit" };
  for (const [score, name] of Object.entries(want)) assert.equal(w.WS.tierOf(Number(score)).name, name, `score ${score}`);
});

test("all 25 starter sentences are in, with the common word from the brief first and its rare words still allowed", () => {
  const brief = { 1: "scrambled absconded skittered", 2: "walked glided perambulated", 3: "bad dubious specious", 4: "angrily petulantly despondently", 5: "panic trepidation pandemonium", 6: "ran careened bolted", 7: "badly imperceptibly convulsively", 8: "big ostentatious gargantuan", 9: "small minuscule inconspicuous", 10: "jumped vaulted pounced", 11: "calmness nonchalance equanimity", 12: "shook groaned buckled", 13: "blank vacant inscrutable", 14: "quickly deftly effortlessly", 15: "gross putrid foul", 16: "pushed elbowed navigated", 17: "chaos bedlam mayhem", 18: "secretly surreptitiously covertly", 19: "loud raucous boisterous", 20: "ate devoured inhaled", 21: "boring monotonous soporific", 22: "quickly profusely abjectly", 23: "steep precipitous craggy", 24: "anger outrage uproar", 25: "silently soundlessly imperceptibly" };
  assert.equal(w.WS_SENTENCES.length, 25);
  for (const [id, words] of Object.entries(brief)) {
    const s = S[id], [common, ...rare] = words.split(" ");
    assert.equal(w.WS.crowdOf(s)[0].word, common, `sentence ${id}`);
    for (const x of rare) assert.ok(rule(x, id).ok, `${x} in ${id}`);
    assert.ok(s.ask.endsWith("?") && s.lines.no, `sentence ${id} has a question and a line for words that make no sense`);
    assert.equal(s.text.split("______").length, 2, `sentence ${id} has one blank`);
  }
});

test("the word that fits best wins, however plain it is, and long, rare words don't", () => {
  for (const [id, plain, fancy] of [[1, "climbed", "absconded"], [2, "walked", "perambulated"], [3, "weak", "specious"], [4, "sadly", "petulantly"], [5, "fear", "trepidation"], [6, "ran", "careened"], [7, "badly", "imperceptibly"], [8, "big", "ostentatious"], [9, "small", "inconspicuous"], [11, "calm", "equanimity"], [13, "blank", "inscrutable"], [14, "quickly", "deftly"], [15, "bad", "malodorous"], [16, "pushed", "navigated"], [18, "secretly", "surreptitiously"], [21, "boring", "soporific"], [23, "steep", "precipitous"], [25, "quickly", "imperceptibly"]]) {
    const a = rule(plain, id), b = rule(fancy, id);
    assert.ok(a.ok && a.tier === 5, `${id} ${plain} ${a.score}`);
    assert.ok(b.ok && b.score < a.score, `${id} ${fancy} ${b.score}`);
  }
});

test("each sentence has words to learn: at least four that fit perfectly, common enough to be useful, each with a meaning", () => {
  for (const s of w.WS_SENTENCES) {
    const best = w.WS.best(s, 4);
    assert.equal(best.length, 4, `sentence ${s.id}`);
    assert.equal(rule(best[0], s.id).score, 100, `sentence ${s.id}`);
    for (const x of best) { assert.ok(J.look(J.keyOf(x)).zipf >= 1.5, `${x} is rare`); assert.ok(rule(x, s.id).tier === 5); }
    assert.ok(!w.WS.best(s, 3, best[0]).includes(best[0]), "the word that was played isn't repeated");
    for (const x of J.sense(s).best) assert.ok(w.WS.meaning(s.id, x), `no meaning for ${x} in ${s.id}`);
  }
  for (const words of Object.values(w.WS_MEANINGS)) for (const [x, m] of Object.entries(words)) assert.ok(m.length > 2 && m.length < 90 && !/[{}<>_.]$|undefined/.test(m), `${x}: ${m}`);
  assert.notEqual(w.WS.meaning(13, "empty"), w.WS.meaning(3, "empty"), "a word is explained in the sense the sentence gives it");
});

test("the simulated crowd gives sensible answers", () => {
  for (const s of w.WS_SENTENCES) for (const c of w.WS.crowdOf(s)) { const r = rule(c.word, s.id); assert.ok(r.ok && r.score >= 46, `${s.id} ${c.word} ${r.score}`); }
});

test("every word on a sentence's own list is accepted and scored 0 to 100", () => {
  for (const s of w.WS_SENTENCES) {
    const f = J.sense(s);
    for (const k of f.fit.keys()) {
      const r = rule(k, s.id);
      // "Bored" for "boring" and "bended" for "bent" are on the lists, but get explained instead
      if (!r.ok && (r.reason === "tense" || (r.reason === "pos" && r.suggest))) continue;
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
    assert.ok(r.note.includes(typed) && r.note.includes(want), `the note doesn't say what was corrected: ${r.note}`);
  }
  assert.equal(rule("absconded", 1).typed, undefined, "a word spelled right is not reported as corrected");
});

test("wrong spellings that many people use, and some word lists allow, are corrected too", () => {
  for (const [wrong, right, id] of [["surprizingly", "surprisingly", 4], ["publically", "publicly", 22], ["miniscule", "minuscule", 9], ["glamourous", "glamorous", 8], ["catastrophy", "catastrophe", 17], ["malodourous", "malodorous", 15], ["kaos", "chaos", 17], ["jumpt", "jumped", 1], ["magicly", "magically", 14], ["lazyly", "lazily", 4], ["smokey", "smoky", 15]]) {
    const r = rule(wrong, id);
    assert.equal(r.word, right, wrong);
    assert.equal(r.note, `You typed “${wrong}”. The correct spelling is “${right}”.`);
  }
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
  for (const [word, id, want] of [["run", 6, "ran"], ["eaten", 20, "ate"], ["jumping", 10, "jumped"], ["scurries", 1, "scurried"], ["quiet", 18, "quietly"], ["pathetically", 3, "pathetic"], ["happy", 5, "happiness"], ["goes", 1, "went"], ["took", 16, ""], ["quick", 14, "quickly"]].filter((x) => x[2])) {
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
    assert.ok(J.look(a) && J.look(b), `${a} and ${b}`);
    if (id) { const x = rule(a, id), y = rule(b, id); assert.equal(x.ok, y.ok, `${a} and ${b} in ${id}`); assert.equal(x.score, y.score); }
  }
});

test("a word cut short by the clock can be finished, and the judge says so", () => {
  const c = Object.assign(ctx(), { late: true }), r = rule("surreptitiou", 18, c);
  assert.equal(r.suggest, "surreptitiously");
  const done = J.rule(r.suggest, S[18], c, "surreptitiou");
  assert.ok(done.ok && done.typed === "surreptitiou" && done.note.includes("surreptitiou”"), done.note);
});

test("names and nationalities are refused as names", () => {
  for (const word of ["french", "British", "italian", "london"]) { const r = rule(word, 3); assert.equal(r.reason, "name", word); assert.equal(r.suggest, ""); }
});

test("a regular ending on an irregular verb is corrected, with the rule spelled out", () => {
  for (const [typed, id, want, verb] of [["goed", 1, "went", "go"], ["runned", 6, "ran", "run"], ["creeped", 2, "crept", "creep"], ["flyed", 2, "flew", "fly"], ["flied", 2, "flew", "fly"], ["drawed", 6, "drew", "draw"], ["eated", 20, "ate", "eat"], ["stoled", 20, "stole", "steal"], ["taked", 20, "took", "take"], ["breaked", 12, "broke", "break"], ["bended", 12, "bent", "bend"], ["fighted", 16, "fought", "fight"], ["maked", 16, "made", "make"], ["winded", 16, "wound", "wind"], ["cutted", 16, "cut", "cut"]]) {
    const r = rule(typed, id);
    assert.ok(r.ok && r.word === want, `${typed}: ${r.word} ${r.message || ""}`);
    assert.equal(r.score, rule(want, id).score);
    assert.equal(r.note, `The past of “${verb}” is “${want}”, not “${typed}”.`);
  }
  for (const [word, id] of [["sneaked", 1], ["leaped", 10], ["crept", 2]]) assert.equal(rule(word, id).typed, undefined, `${word} is right as it is`);
  const r = rule("teached", 1);
  assert.ok(!r.ok && r.message.includes("“taught”"), r.message);
});

test("people feel bored, lectures are boring", () => {
  for (const [word, id, want] of [["bored", 21, "boring"], ["tired", 21, "tiring"], ["confusing", 13, "confused"], ["scary", 13, "scared"], ["shocking", 13, "shocked"], ["interested", 9, "interesting"], ["disgusted", 15, "disgusting"], ["scared", 23, "scary"], ["impressed", 8, "impressive"], ["confused", 3, "confusing"]]) {
    const r = rule(word, id);
    assert.ok(!r.ok && r.suggest === want, `${word} in ${id}: ${r.suggest}`);
    assert.ok(r.message.includes(`“${word}”`) && r.message.includes(`“${want}”`), r.message);
  }
  assert.ok(rule("tired", 3).ok, "a tired excuse is a real phrase");
  assert.ok(rule("bored", 19).ok, "a laugh can be bored");
});

test("the wrong member of a word family leads to the right one", () => {
  for (const [word, id, want] of [["angry", 24, "anger"], ["afraid", 5, "fear"], ["scared", 5, "fear"], ["excited", 5, "excitement"], ["calmly", 11, "calm"], ["patient", 11, "patience"], ["confident", 11, "confidence"], ["muddy", 17, "mud"], ["miserable", 17, "misery"], ["chaotic", 17, "chaos"], ["rock", 23, "rocky"], ["height", 23, "high"], ["stink", 15, "stinky"], ["boredom", 21, "boring"], ["silence", 25, "silently"], ["magic", 14, "magically"], ["anger", 4, "angrily"], ["loudly", 19, "loud"], ["angryness", 24, "anger"]]) {
    const r = rule(word, id);
    assert.ok(!r.ok && r.suggest === want, `${word} in ${id}: ${r.suggest}`);
  }
});

test("fast, hard and hardly", () => {
  for (const id of [4, 14, 18, 22, 25]) { const r = rule("fast", id); assert.ok(!r.ok && r.suggest === "quickly" && r.message.includes("after the verb"), r.message); }
  assert.ok(rule("fast", 7).ok, "shaking fast is fine");
  assert.ok(rule("hard", 7).tier === 4 && rule("hardly", 7).tier === 1);
});

test("offensive words never earn praise", () => {
  for (const [word, id] of [["racist", 3], ["sexist", 3], ["incestuous", 19]]) assert.ok(rule(word, id).tier === 1, word);
});

test("words that mean something to JavaScript are judged like any other", () => {
  for (const x of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) for (const s of w.WS_SENTENCES) {
    const r = rule(x, s.id);
    assert.equal(typeof (r.ok ? r.reaction : r.message), "string", `${x} in ${s.id}`);
    assert.equal(w.WS.meaning(s.id, x), "");
  }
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
    for (const x of [...words, ...words, "", w.WS.crowdOf(s)[0].word, ...w.WS.best(s, 4), "goed", "bored", "confusing", "fast", "much"]) {
      const r = J.rule(x, s, c), m = r.ok ? r.reaction : r.message;
      assert.ok(!r.note || !/[{}]|undefined|null|'/.test(r.note), r.note);
      assert.ok(m && !/[{}]|undefined|null/.test(m), `${s.id} ${x}: ${m}`);
      assert.ok(m.length <= 96, `${m.length}: ${m}`);
      assert.ok(!/'/.test(m), `straight quote: ${m}`);
    }
  }
});

test("the title screen shows one word per level, and the plain one wins", () => {
  const list = JSON.parse(read("js/app.js").match(/const DEMO = (\[\[.*?\]\]);/)[1]);
  list.forEach(([word, score], i) => assert.equal(w.WS.tierOf(score).n, i + 1, word));
  assert.equal(list.at(-1)[0], "danced");
});

test("an outside judge can overturn a refusal and set the score", () => {
  const r = J.overrule("glorped", S[1], { valid: true, score: 88, reaction: "It's a word now." }, ctx());
  assert.ok(r.ok && r.score === 88 && r.tier === 4 && r.reaction === "It’s a word now.");
  const q = J.overrule("subscribed", S[1], { valid: true }, ctx());
  assert.ok(q.ok && q.score > 0 && q.score < 71 && q.reaction, String(q.score));
});

test("answers a player might plausibly give are accepted, and silly ones are not", () => {
  const words = JSON.parse(read("tests/player_words.json"));
  for (const s of w.WS_SENTENCES) {
    for (const x of words[s.id].yes.split(" ")) { const r = rule(x, s.id); assert.ok(r.ok, `${x} was refused in ${s.id} (${r.reason})`); }
    for (const x of words[s.id].no.split(" ")) assert.equal(rule(x, s.id).ok, false, `${x} was accepted in ${s.id}`);
  }
});
