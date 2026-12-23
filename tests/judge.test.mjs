import { test } from "node:test";
import assert from "node:assert/strict";
import { load, read } from "./load.mjs";

const w = load(), J = w.WS.judge, ALL = [...w.WS_SENTENCES], S = Object.fromEntries(ALL.map((s) => [s.id, s]));
const ctx = () => ({ tried: new Set(), used: new Set() });
const rule = (word, id, c) => J.rule(word, S[id], c || ctx());
const cat = (word, id) => { const r = rule(word, id); return r.ok ? w.WS.TIERS[r.tier - 1].id : `refused: ${r.reason}`; };
const quoted = (line) => [...line.matchAll(/“([^”]+)”/g)].map((m) => m[1].toLowerCase());

/* ---------- categories and levels ---------- */
test("five categories: Perfect is 100, Basic is 70, and Too Niche and Doesn't Fit share a level just below Basic", () => {
  assert.deepEqual([...w.WS.TIERS].map((t) => `${t.n} ${t.id} ${t.name} ${t.points}`), ["1 unfit Doesn’t Fit 60", "2 niche Too Niche 60", "3 basic Basic 70", "4 strong Strong 85", "5 perfect Perfect 100"]);
});

test("the level at the end of a game follows the average", () => {
  for (const [rounds, name] of [[[100, 100, 100, 85, 85], "True Wordsmith"], [[100, 100, 100, 85, 70], "Strong Writer"], [[85, 85, 85, 85, 70], "Strong Writer"], [[70, 70, 70, 70, 70], "Clear Writer"], [[70, 70, 60, 60, 60], "Growing Writer"], [[60, 60, 60, 60, 60], "New Writer"], [[0, 0, 0, 0, 0], "New Writer"]])
    assert.equal(w.WS.rankOf(rounds.reduce((a, b) => a + b) / 5).name, name, rounds.join(" "));
});

/* ---------- the paragraphs ---------- */
test("15 paragraphs, one for each practice text and in the same order: a thesis, a point, evidence and two sentences of analysis", () => {
  const texts = load(["js/texts.js"]).WS_TEXTS;
  assert.deepEqual([...w.WS_PARAGRAPHS].map((p) => p.of), [...texts].map((t) => t.id));
  assert.equal(ALL.length, 75);
  w.WS_PARAGRAPHS.forEach((p, n) => {
    assert.deepEqual([...p.sentences].map((s) => s.id), [1, 2, 3, 4, 5].map((k) => (n + 1) * 100 + k));
    assert.deepEqual([...p.sentences].map((s) => `${s.of} ${s.part}`), ["Thesis", "Point", "Evidence", "Analysis", "Analysis"].map((part) => `${p.of} ${part}`));
  });
});

test("every sentence has one blank and a question, and can be read with 20 seconds on the clock", () => {
  for (const s of ALL) {
    const [before, after, ...more] = s.text.split("______");
    assert.ok(after && !more.length, `${s.id} has one blank`);
    assert.ok(s.text.length <= 95 && s.ask.length <= 45, `${s.id} is long`);
    assert.ok(/^[A-Z“]/.test(s.text) && s.text.endsWith(".") || s.text.endsWith(".”"), `${s.id}: ${s.text}`);
    assert.ok(s.ask.endsWith("?") && s.lines.no, `${s.id} needs a question, and a line for words that make no sense`);
    assert.ok(!/['"]/.test(s.text), `${s.id} has a straight quotation mark`);
    assert.ok(w.WS.POS[s.pos], `${s.id}: ${s.pos}`);
    assert.equal(/\bto $/.test(before), s.pos === "base", `${s.id}: a plain verb goes after “to”, and only there`);
  }
});

test("everything in quotation marks is word for word in the text it comes from", () => {
  const flat = (t) => t.replace(/\s+/g, " ").toLowerCase(), texts = Object.fromEntries([...load(["js/texts.js"]).WS_TEXTS].map((t) => [t.id, flat(`${t.text} ${t.title}`)]));
  let n = 0;
  for (const s of ALL) for (const [, q] of s.text.matchAll(/“([^”]+)”/g)) { n++; assert.ok(texts[s.of].includes(flat(q).replace(/[.,]$/, "")), `${s.id}: “${q}”`); }
  assert.ok(n > 25, `only ${n} quotations`);
});

test("the word lists and the meanings belong to these sentences", () => {
  assert.deepEqual(Object.keys(w.WS_FITS).map(Number), ALL.map((s) => s.id));
  for (const id of Object.keys(w.WS_MEANINGS)) assert.ok(id === "*" || S[id], id);
});

/* ---------- which word is in which category ---------- */
const EXAMPLES = `101 implies suggests | shows says
102 monotonous bleak tedious | long boring sad
103 wearily mournfully hopelessly | sadly slowly
104 personifies portrays | describes shows
105 despair emptiness | sadness pain
201 demonstrate illustrate | show explain
202 compassionate benevolent | kind caring
203 ironically mockingly | always often
204 irony repetition | trick joke
205 undermines erodes | destroys breaks
301 resilient steadfast | little brave
302 solace resilience | strength joy
303 emphasizes observes | says explains
304 illustrate emphasize | show explain
305 subtly implicitly | also clearly
401 evoke elicit | get create
402 isolated alienated | lonely sad
403 accusingly mournfully | sadly angrily
404 allusion analogy | statement story
405 intensifies heightens | shows increases
501 symbolize explore | show describe
502 ambivalent torn | unsure confused
503 reluctantly nostalgically | sadly honestly
504 ambiguity uncertainty | mystery confusion
505 implies hints | shows says
601 satirizes mocks | describes hates
602 ironic hollow | silly empty
603 arrogantly scornfully | proudly loudly
604 irony futility | message lesson
605 demonstrates reveals | shows proves
701 illustrate symbolize | show explain
702 suppressed concealed | hidden silent
703 nurtures cultivates | feeds waters
704 symbol manifestation | result sign
705 disturbingly perversely | secretly strangely
801 implies argues | shows says
802 callousness avarice | greed anger
803 vivid evocative | funny clever
804 symbolizes parallels | shows matches
805 jealously possessively | carefully always
901 satirizes critiques | describes shows
902 status prosperity | money power
903 ironically satirically | cleverly simply
904 dehumanizing satirical | strange rude
905 criticizes condemns | shows explains
1001 challenges defies | hates fights
1002 assertive defiant | brave strong
1003 bluntly rhetorically | angrily directly
1004 defiance dignity | honesty bravery
1005 emphasize assert | show prove
1101 portrays depicts | describes sees
1102 unattainable futile | impossible dead
1103 poetically pensively | sadly beautifully
1104 momentum persistence | power strength
1105 intensifies prolongs | shows describes
1201 asserts emphasizes | believes says
1202 resolute tenacious | brave strong
1203 determination willpower | strength power
1204 shrewdly strategically | cleverly quickly
1205 undermines erodes | breaks destroys
1301 satirizes mocks | describes shows
1302 condescending dismissive | rude mean
1303 curtly sternly | angrily rudely
1304 insecurity deference | fear respect
1305 illustrate highlight | show explain
1401 metaphor symbol | example sign
1402 symbolizes signifies | means shows
1403 mournfully helplessly | sadly loudly
1404 emphasizes intensifies | shows describes
1405 poignant devastating | painful sad
1501 heighten generate | create build
1502 agitated unhinged | nervous crazy
1503 obsessively frantically | honestly openly
1504 rhythm cadence | sound feeling
1505 suggests indicates | shows proves`.split("\n").map((row) => { const [id, ...rest] = row.split(" "); return [id, ...rest.join(" ").split(" | ").map((x) => x.split(" "))]; });

test("an academic word that fits exactly is Perfect, and a simple word that works is Basic, in every sentence", () => {
  assert.equal(EXAMPLES.length, 75);
  for (const [id, perfect, basic] of EXAMPLES) {
    for (const x of perfect) { assert.equal(cat(x, id), "perfect", `${x} in ${id}`); assert.equal(rule(x, id).score, 100); }
    for (const x of basic) { assert.equal(cat(x, id), "basic", `${x} in ${id}`); assert.equal(rule(x, id).score, 70); }
  }
});

test("rare words and words with the wrong meaning share the lowest level", () => {
  for (const [id, niche, unfit] of [[101, "avers", "predicts"], [102, "insipid", "thin"], [103, "lugubriously", "angrily"], [105, "ennui", "greed"], [201, "evince", "symbolize"], [204, "antithesis", "compliment"], [302, "balm", "food"], [502, "equivocal", "jealous"], [605, "evinces", "explores"], [802, "parsimony", "loneliness"], [1205, "attenuates", "reveals"], [1504, "timbre", "heartbeat"]]) {
    assert.equal(cat(niche, id), "niche", `${niche} in ${id}`);
    assert.equal(cat(unfit, id), "unfit", `${unfit} in ${id}`);
    assert.equal(rule(niche, id).score, 60);
    assert.equal(rule(unfit, id).score, 60);
  }
});

test("every word on a sentence's own list is accepted, with the points of its category", () => {
  for (const s of ALL) for (const [k, n] of J.sense(s).fit) {
    const r = rule(k, s.id);
    assert.ok(r.ok, `${s.id} ${k}: ${r.reason}`);
    if (!r.typed) assert.equal(r.tier, n, `${s.id} ${k}`);
    assert.equal(r.score, w.WS.TIERS[r.tier - 1].points);
  }
});

test("the simulated crowd gives sensible answers, most common first", () => {
  for (const s of ALL) {
    const crowd = w.WS.crowdOf(s);
    assert.ok(crowd.length >= 5 && crowd.reduce((n, c) => n + c.pct, 0) <= 100, `${s.id}`);
    assert.equal(crowd[0].word, Object.keys(s.crowd)[0], `${s.id}: the first one is the most common`);
    crowd.forEach((c, i) => assert.match(cat(c.word, s.id), i ? /perfect|strong|basic|unfit/ : /perfect|strong|basic/, `${s.id} ${c.word}`));
  }
});

/* ---------- learning from it ---------- */
test("a word that isn't Perfect always gets a Perfect one offered, close in meaning where there is one", () => {
  for (const s of ALL) {
    const f = J.sense(s), perfect = new Set(f.perfect);
    for (const [k, better] of f.better) { assert.ok(perfect.has(better), `${better} in ${s.id}`); assert.equal(w.WS.words(s, "perfect", 3, k)[0], better); }
    for (const x of f.basic) { const r = rule(x, s.id); assert.ok(quoted(r.reaction).some((q) => perfect.has(q)), `${s.id} ${x}: ${r.reaction}`); }
  }
  for (const [id, word, better] of [[101, "shows", "reveals"], [102, "boring", "tedious"], [103, "sadly", "despairingly"], [105, "sadness", "despair"], [205, "breaks", "undermines"], [402, "lonely", "isolated"], [802, "greed", "avarice"]]) assert.ok(quoted(rule(word, id).reaction).includes(better), rule(word, id).reaction);
});

test("each sentence has words to learn from, in two lists, each with a meaning", () => {
  for (const s of ALL) for (const c of ["perfect", "basic"]) {
    const list = J.sense(s)[c];
    assert.ok(list.length >= 5, `sentence ${s.id} has ${list.length} ${c} words`);
    for (const x of c === "perfect" ? list : list.slice(0, 9)) assert.ok(w.WS.meaning(s.id, x), `no meaning for ${x} in ${s.id}`);
    for (const x of c === "perfect" ? list : []) assert.ok([x, x.replace(/ly$/, ""), x.replace(/s$/, "")].some((y) => (J.look(J.keyOf(y)) || { zipf: 0 }).zipf >= 1.4), `${x} is rare`);
    for (const played of ["", "shows", "sadly", "melancholy", list[0], list[4]]) {
      const some = w.WS.words(s, c, 3, played);
      assert.equal(new Set(some).size, 3, `sentence ${s.id}`);
      assert.ok(!some.includes(played), "the word that was played isn't repeated");
      assert.ok(some.every((x) => list.includes(x) && w.WS.meaning(s.id, x)), `${s.id}: ${some}`);
    }
  }
});

test("meanings are short, and explain a word in the sense its sentence gives it", () => {
  for (const words of Object.values(w.WS_MEANINGS)) for (const [x, m] of Object.entries(words)) assert.ok(m.length > 2 && m.length < 90 && !/[{}<>_.*]$|undefined/.test(m), `${x}: ${m}`);
  assert.match(w.WS.meaning(101, "demonstrates"), /^shows/, "a verb with -s is explained with one");
  assert.match(w.WS.meaning(201, "demonstrate"), /^show /, "and a verb after “to” without");
  assert.doesNotMatch(w.WS.meaning(302, "reasons"), /^thinks/, "a noun isn't explained as a verb");
});

test("the judge's own lines for certain words agree with their categories", () => {
  for (const s of ALL) {
    const f = J.sense(s), perfect = new Set(f.perfect);
    for (const [words, line] of Object.entries(s.lines)) {
      if (words === "no") continue;
      assert.ok(line.length <= 96, `${s.id} ${words}: ${line.length}`);
      for (const x of words.split(" ")) {
        const tier = f.fit.get(J.keyOf(x)), said = /^Perfect/.test(line) ? 5 : /^Strong word/.test(line) ? 4 : /^OK/.test(line) ? 3 : 1;
        assert.ok(tier === said || (said === 1 && !tier), `${s.id} ${x} is in category ${tier}: ${line}`);
        if (tier && tier < 5) assert.ok(quoted(line).some((q) => perfect.has(q)), `${s.id} ${x} offers no Perfect word: ${line}`);
      }
    }
  }
});

test("the judge says what is missing in a general or formal word, and why a word can't stand there", () => {
  for (const [id, x, says] of [[302, "something", /exact word/], [302, "gift", /needs “a” or “an” before it/], [1401, "symbolism", /“a” or “an”/], [704, "imagery", /“a” or “an”/], [301, "hopeful", /already say/], [103, "repeatedly", /already says/]]) assert.match(rule(x, id).reaction, says, `${x} in ${id}`);
});

/* ---------- refusals that teach ---------- */
test("wrong part of speech is refused, and the judge says which one it wanted", () => {
  for (const [word, id, wants] of [["quickly", 101, "a present-tense verb"], ["purple", 101, "a present-tense verb"], ["metaphor", 104, "a present-tense verb"], ["evidence", 605, "a present-tense verb"], ["banana", 201, "a verb"], ["happiness", 102, "an adjective"], ["furniture", 103, "an adverb"], ["quietly", 105, "a noun"], ["gigantic", 204, "a noun"], ["tragic", 203, null], ["cruelly", 802, "a noun"]]) {
    const r = rule(word, id);
    assert.equal(r.ok, false, `${word} in ${id}`);
    assert.equal(r.reason, "pos", `${word} in ${id}: ${r.reason}`);
    if (wants) assert.ok(r.message.includes(wants), r.message);
  }
});

test("the right verb in the wrong form is refused with the rule: -s for one person, the present for books, a plain verb after “to”", () => {
  assert.ok(ALL.filter((s) => s.pos === "verb").every((s) => rule("show", s.id).suggest === "shows" || !rule("shows", s.id).ok));
  for (const [word, id, fix, says] of [["show", 101, "shows", /-s/], ["imply", 101, "implies", /-s/], ["showed", 101, "shows", /present/], ["wrote", 303, "writes", /present/], ["said", 505, "says", /present/], ["knew", 505, "knows", /present/], ["shown", 101, "shows", /present/], ["showing", 101, "shows", /“is”/], ["demonstrates", 201, "demonstrate", /After “to”/], ["demonstrating", 201, "demonstrate", /After “to”/], ["undermine", 205, "undermines", /-s/], ["mocked", 601, "mocks", /present/]]) {
    const r = rule(word, id);
    assert.equal(r.reason, "tense", `${word}: ${r.reason}`);
    assert.equal(r.suggest, fix);
    assert.ok(r.keep && r.message.includes(`“${fix}”`) && says.test(r.message), r.message);
  }
});

test("academic verbs are known as verbs, in American and British spelling", () => {
  for (const x of "contextualizes romanticizes romanticises villainizes problematizes commodifies juxtaposes foregrounds satirises anthropomorphizes gaslights reframes".split(" ")) { const r = rule(x, 101); assert.equal(r.reason, "sense", `${x}: ${r.message}`); }
});

test("a verb that the rest of the sentence can't take is explained", () => {
  for (const [word, id, says] of [["describes", 101, /“Describes” can’t stand before “that”/], ["portray", 101, /“Portrays” can’t stand before “that”/], ["tells", 801, /needs a person after it, like “tells us”/], ["persuade", 201, /like “persuade us”/]]) {
    const r = rule(word, id);
    assert.ok(!r.ok && says.test(r.message), `${word}: ${r.message || r.reaction}`);
  }
});

test("adjectives that can't stand before a noun are explained", () => {
  for (const [id, x, want] of [[301, "afraid", ""], [301, "asleep", ""], [301, "alone", ""], [301, "alive", "lively"], [702, "alone", ""]]) {
    const r = rule(x, id);
    if (id === 702) { assert.ok(!r.ok, x); continue; }        // no “a” before the blank
    assert.ok(!r.ok && r.reason === "pos" && r.message.includes("before a noun"), `${x} in ${id}: ${r.message || r.reaction}`);
    assert.equal(r.suggest, want, `${x} in ${id}`);
  }
  for (const [id, x] of [[402, "alone"], [402, "afraid"], [502, "afraid"]]) assert.ok(rule(x, id).ok, `nothing follows the blank in ${id}`);
});

test("people feel bored, days are boring", () => {
  for (const [word, id, want] of [["bored", 102, "boring"], ["isolating", 402, "isolated"], ["depressing", 402, "depressed"], ["confusing", 502, "confused"], ["devastated", 1405, "devastating"], ["heartbroken", 1405, "heartbreaking"]]) {
    const r = rule(word, id);
    assert.ok(!r.ok && r.suggest === want, `${word} in ${id}: ${r.suggest}`);
    assert.ok(r.message.includes(`“${word}”`) && r.message.includes(`“${want}”`), r.message);
  }
});

test("words that students mix up in essays are told apart", () => {
  for (const [word, id, want] of [["infers", 101, "implies"], ["infer", 505, "implies"], ["illusion", 404, "allusion"], ["ambiguous", 502, "ambivalent"]]) {
    const r = rule(word, id);
    assert.ok(!r.ok && r.suggest === want && r.keep, `${word} in ${id}: ${r.suggest}`);
    assert.ok(quoted(r.message).length >= 2 && /imply|allusion|ambivalent/.test(r.message), r.message);
  }
});

test("the wrong literary device is explained", () => {
  for (const [word, id, says] of [["metaphor", 204, /^A metaphor/], ["simile", 204, /^A simile/], ["alliteration", 204, /^Alliteration/], ["onomatopoeia", 404, /^Onomatopoeia/], ["simile", 1401, /simile/i]]) { const r = rule(word, id); assert.match(r.message || r.reaction, says); }
});

test("the wrong member of a word family leads to the right one", () => {
  for (const [word, id, want] of [["irony", 203, "ironically"], ["ironic", 203, "ironically"], ["ironically", 204, "irony"], ["isolation", 402, "isolated"], ["loneliness", 402, "lonely"], ["emphasis", 303, "emphasizes"], ["symbol", 605, "symbolizes"], ["satire", 601, "satirizes"], ["criticism", 601, "criticizes"], ["metaphor", 305, "metaphorically"], ["sad", 103, "sadly"], ["bravely", 301, "brave"], ["greedy", 802, "greed"], ["cruel", 802, "cruelty"], ["miser", 802, "miserliness"], ["brave", 1004, "bravery"], ["motivated", 1203, "motivation"], ["insecure", 1304, "insecurity"], ["anxious", 1304, "anxiety"], ["jealous", 805, "jealously"], ["convenient", 902, "convenience"], ["tragedy", 1405, "tragic"], ["insanity", 1502, "insane"], ["contrasts", 204, "contrast"], ["ambiguous", 504, "ambiguity"]]) {
    const r = rule(word, id);
    assert.ok(!r.ok && r.suggest === want, `${word} in ${id}: ${r.suggest}`);
  }
});

test("fast and hardly", () => {
  for (const id of [1204, 1303]) { const r = rule("fast", id); assert.ok(!r.ok && r.suggest === "quickly" && r.message.includes("goes after the verb"), r.message); }
  assert.ok(!rule("hardly", 103).ok);
});

test("every suggestion can be played", () => {
  const words = "show showed imply isolation irony ironic sad quick boldness emphasis symbol symbolism satire greedy brave infer illusion ambiguous bored boring hope terror anger silently rich insecure evidence metaphor".split(" ");
  for (const s of ALL) for (const x of words) { const r = J.rule(x, s, ctx()); if (!r.ok && r.suggest) assert.ok(J.rule(r.suggest, s, ctx()).ok, `${s.id} ${x}: ${r.suggest}`); }
});

test("real words that make no sense in the sentence are refused", () => {
  for (const [id, words] of Object.entries({ 101: "eats sings", 102: "delicious triangular carnivorous", 105: "spreadsheet furniture algebra", 201: "swallow", 205: "photosynthesizes", 301: "bilingual rectangular", 402: "carbonated", 504: "asphalt", 602: "vegetarian", 703: "alphabetizes", 802: "geometry", 904: "nocturnal", 1104: "citizenship", 1302: "rectangular", 1405: "punctual" }))
    for (const word of words.split(" ")) { const r = rule(word, id); assert.equal(r.ok, false, `${word} was accepted in ${id}`); assert.equal(r.reason, "sense", `${word} in ${id}: ${r.reason}`); }
});

test("gibberish, numbers, phrases, names and grammar words are refused", () => {
  for (const [word, reason] of [["asdfgh", /mash|unknown/], ["xqzt", /mash|unknown/], ["blorptastic", /unknown|typo/], ["zzzzz", /mash|unknown/], ["flibberwocked", /unknown/], ["12345", /letters/], ["run4", /letters/], ["", /empty/], ["   ", /empty/], ["he says that", /phrase/], ["Kevin", /name/], ["London", /name/], ["Beyonce", /name|unknown/], ["the", /glue/], ["because", /glue/]])
    for (const id of [101, 102, 103, 105, 201]) {
      const r = rule(word, id);
      assert.equal(r.ok, false, word);
      assert.match(r.reason, reason, `${word} in ${id}: ${r.reason}`);
    }
});

test("names and nationalities are refused as names", () => {
  for (const word of ["french", "British", "italian", "london"]) { const r = rule(word, 202); assert.equal(r.reason, "name", word); assert.equal(r.suggest, ""); }
});

test("gibberish and swear words are refused without a guess", () => {
  const swear = Buffer.from("c2hpdHRlZA==", "base64").toString();
  for (const x of ["zzxqv", "asdfgh", "qwertyuiop", "blorptastic", swear]) for (const id of [101, 102, 105, 203]) {
    const r = rule(x, id);
    assert.equal(r.ok, false, `sentence ${id}`);
    assert.ok(!r.typed && !r.suggest, `sentence ${id}: ${r.suggest}`);
  }
});

test("offensive words never earn praise", () => {
  for (const [word, id] of [["racist", 1302], ["sexist", 1302], ["racist", 202], ["incestuous", 402]]) { assert.match(cat(word, id), /unfit|refused/, word); assert.ok(!/good|nice|strong/i.test(rule(word, id).reaction || ""), rule(word, id).reaction); }
});

/* ---------- spelling ---------- */
test("a misspelled word is played as the word it was meant to be, in that word's category", () => {
  for (const [typed, id, want] of [["demonstates", 101, "demonstrates"], ["sugests", 101, "suggests"], ["conveyes", 101, "conveys"], ["monotonus", 102, "monotonous"], ["tedius", 102, "tedious"], ["wearyly", 103, "wearily"], ["personafies", 104, "personifies"], ["dispair", 105, "despair"], ["repitition", 204, "repetition"], ["resiliant", 301, "resilient"], ["persistant", 301, "persistent"], ["simbolize", 501, "symbolize"], ["ambivelant", 502, "ambivalent"], ["exemplifys", 605, "exemplifies"], ["miserlyness", 802, "miserliness"], ["momentom", 1104, "momentum"], ["anxiaty", 1304, "anxiety"], ["condesending", 1302, "condescending"], ["emphisizes", 1404, "emphasizes"], ["rythm", 1504, "rhythm"]]) {
    const r = rule(typed, id);
    assert.ok(r.ok, `${typed}: ${r.message}`);
    assert.equal(r.word, want);
    assert.equal(r.typed, typed);
    assert.equal(r.tier, rule(want, id).tier, typed);
    assert.equal(r.note, `You typed “${typed}”. The correct spelling is “${want}”.`);
  }
  assert.equal(rule("implies", 101).typed, undefined, "a word spelled right is not reported as corrected");
  assert.match(rule("insecurityness", 1304).note, /“insecurityness”/, "the note shows what was typed, even after two corrections");
});

test("wrong spellings that many people use, and some word lists allow, are corrected too", () => {
  for (const [wrong, right, id] of [["humourously", "humorously", 903], ["publically", "publicly", 203], ["surprizing", "surprising", 803], ["lonelyness", "loneliness", 105], ["comicly", "comically", 903], ["lazyly", "lazily", 1303]]) {
    const r = rule(wrong, id);
    assert.equal(r.word, right, wrong);
    assert.equal(r.note, `You typed “${wrong}”. The correct spelling is “${right}”.`);
  }
});

test("a misspelled word that doesn't fit is refused by its real name", () => {
  for (const [typed, id, want, reason] of [["quikly", 101, "quickly", "pos"], ["bannana", 201, "banana", "pos"], ["demonstrat", 101, "demonstrate", "tense"], ["determinded", 1203, "determined", "pos"]]) {
    const r = rule(typed, id);
    assert.equal(r.ok, false, typed);
    assert.equal(r.word, want);
    assert.equal(r.reason, reason, `${typed}: ${r.reason}`);
    assert.ok(r.message.toLowerCase().includes(want), r.message);
  }
});

test("a real word is judged as typed, and a near miss is only suggested", () => {
  const r = rule("compare", 404);
  assert.ok(!r.ok && r.word === "compare" && r.suggest === "comparison", r.suggest);
  for (const [word, id] of [["allusive", 1102], ["moaning", 604]]) { const q = rule(word, id); assert.equal(q.ok, false, word); assert.equal(q.word, word); }
});

test("British, Canadian and American spellings count the same", () => {
  for (const [a, b, id] of [["emphasizes", "emphasises", 303], ["symbolizes", "symbolises", 1402], ["ostracized", "ostracised", 402], ["satirizes", "satirises", 601], ["patronizing", "patronising", 1302], ["agonizing", "agonising", 1405], ["colorless", "colourless", 102], ["humorless", "humourless", 1302], ["gray", "grey", 102], ["honor", "honour", 902], ["behavior", "behaviour", 802], ["skeptical", "sceptical", 502]]) {
    const x = rule(a, id), y = rule(b, id);
    assert.ok(J.look(J.keyOf(a)) && J.look(J.keyOf(b)), `${a} and ${b}`);
    assert.equal(x.ok, y.ok, `${a} and ${b} in ${id}`);
    assert.equal(x.tier, y.tier);
    assert.equal(y.typed, undefined, `${b} is right as it is`);
  }
});

test("a word cut short by the clock can be finished, and the judge says so", () => {
  const c = Object.assign(ctx(), { late: true }), r = rule("nostalgicall", 503, c);
  const done = r.ok ? r : J.rule(r.suggest, S[503], c, "nostalgicall");
  assert.ok(done.ok && done.word === "nostalgically" && done.typed === "nostalgicall" && done.note.includes("nostalgicall”"), done.note);
});

test("words that mean something to JavaScript are judged like any other", () => {
  for (const x of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__"]) for (const s of ALL) {
    const r = rule(x, s.id);
    assert.equal(typeof (r.ok ? r.reaction : r.message), "string", `${x} in ${s.id}`);
    assert.equal(w.WS.meaning(s.id, x), "");
  }
});

test("words with a hyphen that students like are known", () => {
  for (const [word, id] of [["strong-willed", 1002], ["strongwilled", 1202], ["self-centered", 1302], ["pent-up", 702], ["bottled-up", 702], ["thought-provoking", 803], ["heart-wrenching", 1405], ["never-ending", 102], ["self-doubt", 1304]]) assert.match(cat(word, id), /perfect|strong/, `${word} in ${id}`);
  for (const word of ["strong-willed", "self-centered", "passive-aggressive"]) assert.equal(rule(word, 102).reason, "sense", `${word} is a word, but not for this line`);
});

test("capitals, spaces, hyphens, accents and stray punctuation don't matter", () => {
  for (const [word, id] of [[" Implies! ", 101], ["IMPLIES", 101], ["“implies”", 101], ["never-ending", 102], ["neverending", 102], ["never ending", 102], ["self-assured", 1002], ["selfassured", 1002]]) { const r = rule(word, id); assert.ok(r.ok, `${word}: ${r.message}`); }
});

/* ---------- during a game ---------- */
test("a refused word tried again is remembered", () => {
  const c = ctx();
  assert.equal(rule("quickly", 101, c).reason, "pos");
  assert.equal(rule("Quickly", 101, c).reason, "again");
  assert.ok(rule("implies", 101, c).ok);
});

test("a or an, by sound", () => {
  const want = { a: "dubious unique one-off useless european euphoric bleak", an: "ironic evocative honest hour-long unusual awful unsettling allegory" };
  for (const [art, words] of Object.entries(want)) for (const x of words.split(" ")) assert.equal(w.WS.article(x), art, x);
});

test("no message leaves a placeholder behind or runs long", () => {
  const words = "quickly purple banana show showing showed asdfgh Kevin the 123 demonstates photosynthesized bigger biggest nicely nice bilingual happy metaphor tells describes afraid evidence transportation".split(" ");
  for (const s of ALL) {
    const c = ctx();
    for (const x of [...words, ...words, "", w.WS.crowdOf(s)[0].word, ...w.WS.words(s, "perfect", 4), ...Object.keys(s.lines).join(" ").split(" "), "goed", "bored", "confusing", "fast", "much"]) {
      const r = J.rule(x, s, c), m = r.ok ? r.reaction : r.message;
      assert.ok(!r.note || !/[{}]|undefined|null|'/.test(r.note), r.note);
      assert.ok(m && !/[{}]|undefined|null/.test(m), `${s.id} ${x}: ${m}`);
      assert.ok(m.length <= 110, `${m.length}: ${m}`);
      assert.ok(!/'/.test(m), `straight quote: ${m}`);
    }
  }
});

test("the title screen shows one word per category, and How to play explains its five words", () => {
  assert.equal(JSON.parse(read("js/app.js").match(/const DEMO = (\[.*?\]);/)[1]).length, w.WS.TIERS.length);
  assert.deepEqual([...w.WS.TIERS].map((t) => quoted(t.note)[0]), ["hungry", "lugubrious", "sad", "gloomy", "melancholy"]);
});

test("an outside judge can overturn a refusal and set the category", () => {
  const r = J.overrule("glorps", S[101], { valid: true, category: "strong", reaction: "It's a word now." }, ctx());
  assert.ok(r.ok && r.score === 85 && r.tier === 4 && r.reaction === "It’s a word now.");
  for (const category of [undefined, "legendary"]) {
    const q = J.overrule("sings", S[101], { valid: true, category }, ctx());
    assert.ok(q.ok && q.tier >= 1 && q.tier <= 4 && q.reaction, `${category}: ${q.tier}`);
  }
});

test("a new sentence works before anyone has sorted words for it", () => {
  const s = { id: 99, pos: "adj", text: "The poem’s ______ tone suits its story of lost love.", ask: "How does the poem feel?", crowd: { sad: 40, slow: 12 } };
  for (const [x, id, line] of [["melancholy", "strong", "“Melancholy” is a strong word, and it fits."], ["sad", "basic", "OK, “sad” works. It’s a simple word."], ["lugubrious", "niche", "“Lugubrious” fits, but few people know it."]]) {
    const r = J.rule(x, s, ctx());
    assert.ok(r.ok, x); assert.equal(w.WS.TIERS[r.tier - 1].id, id, x); assert.equal(r.reaction, line);
  }
  assert.equal(J.rule("quickly", s, ctx()).ok, false);
  assert.match(J.blank(s, new Set()), /“sad”/);
  assert.equal(J.blank(s, new Set(), "quickly"), "Time’s up. “Quickly” doesn’t fit here, but “sad” does.");
  assert.equal(w.WS.words(s, "perfect", 3).length, 0);
});

test("answers a student might plausibly give are accepted, and silly ones are not", () => {
  const words = JSON.parse(read("tests/player_words.json"));
  assert.deepEqual(Object.keys(words).map(Number), ALL.map((s) => s.id));
  for (const s of ALL) {
    for (const x of words[s.id].yes.split(" ")) { const r = rule(x, s.id); assert.ok(r.ok, `${x} was refused in ${s.id} (${r.reason})`); }
    for (const x of words[s.id].no.split(" ")) assert.equal(rule(x, s.id).ok, false, `${x} was accepted in ${s.id}`);
  }
});
