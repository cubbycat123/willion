/* The built-in judge. Runs entirely in the browser.
   rule(word, sentence) checks, in order: is it a word, is it a name, is it the right part of speech,
   does it make sense in this sentence. A valid word then gets one of five categories. A strong word that fits exactly
   is Perfect. A simple word that works is Basic, and the judge offers a stronger one. No network, no setup. */
(function () {
  "use strict";
  const WS = (window.WS = window.WS || {});

  /* The categories, lowest first. Too Niche and Doesn't Fit are one level with two names, just below Basic.
     The notes explain them in How to play, for the sentence "The violin played a ______ tune in the rain." */
  WS.TIERS = [
    { n: 1, id: "unfit", name: "Doesn’t Fit", points: 60, emoji: "🧩", note: "“Hungry” has the wrong meaning. Tunes don’t eat." },
    { n: 2, id: "niche", name: "Too Niche", points: 60, emoji: "❓", note: "“Lugubrious” fits, but very few people use it." },
    { n: 3, id: "basic", name: "Basic", points: 70, emoji: "💬", note: "“Sad” is a simple word. It works, but you can do better." },
    { n: 4, id: "strong", name: "Strong", points: 85, emoji: "💡", note: "“Gloomy” is a good, clear word. It’s almost perfect." },
    { n: 5, id: "perfect", name: "Perfect", points: 100, emoji: "🎯", note: "“Melancholy” is a strong word, and it fits exactly." }
  ];
  const [UNFIT, NICHE, BASIC, STRONG, PERFECT] = [1, 2, 3, 4, 5];
  /* What a whole game says about a player's English, by average points per round */
  WS.RANKS = [
    { n: 1, name: "New Learner", from: 0 },
    { n: 2, name: "Fast Learner", from: 50 },
    { n: 3, name: "Clear Speaker", from: 70 },
    { n: 4, name: "Fluent Speaker", from: 82 },
    { n: 5, name: "True Wordsmith", from: 94 }
  ];
  WS.rankOf = (average) => WS.RANKS.filter((r) => average >= r.from).pop();

  WS.POS = {
    past: { label: "Past-tense verb", a: "a past-tense verb", help: "says what happened" },
    adj: { label: "Adjective", a: "an adjective", help: "describes something" },
    adv: { label: "Adverb", a: "an adverb", help: "says how it happened" },
    noun: { label: "Noun", a: "a noun", help: "a thing or a feeling" }
  };

  // Same bit order as tools/build_lexicon.py
  const ADJ = 1, ADV = 2, PAST = 4, PART = 8, BASE = 16, THIRD = 32, ING = 64, NOUN = 128, PLURAL = 256, COMP = 512, OTHER = 1024, NAME = 2048;

  /* ---------- the dictionary: unpacked once, on first use ---------- */
  let words = null, shown = Object.create(null), rude = new Set();
  function load() {
    if (words) return words;
    words = new Map();
    const L = window.WS_LEXICON;
    if (!L) return words;
    shown = Object.assign(Object.create(null), L.display);   // no inherited names: "constructor" is a word people can type
    rude = new Set((L.rude || "").split(" "));               // swear words, as hashes: refused, and never "corrected" into something innocent
    const tag = {}, freq = {}, b = L.blob, end = b.length;
    L.combos.forEach((bits, i) => (tag[L.tagChars[i]] = bits));
    for (let i = 0; i < L.zipfChars.length; i++) freq[L.zipfChars[i]] = i;
    let prev = "";
    for (let i = 0; i < end; ) {
      let j = i, c = b.charCodeAt(j);
      while (c > 96) c = b.charCodeAt(++j);
      const w = prev.slice(0, c - 65) + b.slice(i, j);
      words.set(w, tag[b[j + 1]] * 64 + freq[b[j + 2]]);
      prev = w;
      i = j + 3;
    }
    return words;
  }
  function look(key) {
    const v = load().get(key);
    return v === undefined ? null : { bits: Math.floor(v / 64), zipf: 0.9 + (v % 64) / 10 };
  }

  /* ---------- which words make sense in which sentence, and in which category ---------- */
  const senseCache = {};
  function sense(s) {
    if (senseCache[s.id]) return senseCache[s.id];
    const raw = (window.WS_FITS || {})[s.id] || {}, list = (t) => (t ? t.split(" ") : []);
    // fit: category number by word. why: what is wrong with it. better: a stronger word that means nearly the same. dress: words with a hyphen
    const f = { known: !!raw.perfect, fit: new Map(), why: new Map(), better: new Map(), dress: new Map(), has: (k) => f.fit.has(k) };
    for (const t of WS.TIERS)
      f[t.id] = list(raw[t.id]).map((w) => { const k = keyOf(w); f.fit.set(k, t.n); if (k !== w) f.dress.set(k, w); return w; });
    for (const r in raw.why || {}) list(raw.why[r]).forEach((w) => f.why.set(keyOf(w), r));
    list(raw.better).forEach((p) => f.better.set(...p.split(">")));
    Object.keys(s.crowd || {}).forEach((w) => f.has(keyOf(w)) || f.fit.set(keyOf(w), BASIC));
    return (senseCache[s.id] = f);
  }
  /* Words to learn from: `n` of a category, without the one that was played (in any spelling: leaped, leapt).
     Which ones depends on what was played, so that coming back to a sentence teaches new words. They are always among the
     first nine. The Perfect words start with the one that is closest in meaning to what was played. */
  WS.words = function (s, category, n, played) {
    const f = sense(s), key = keyOf(played || ""), all = f[category], from = key ? (hash(key) % 3) * 3 : 0;
    const same = (a, b) => a === b || (a.length > 4 && a.slice(0, 4) === b.slice(0, 4));
    const close = category === "perfect" && f.better.get(key), out = close ? [close] : [];
    for (const w of [].concat(all.slice(from, 9), all.slice(0, from), all.slice(9)))
      if (out.length < n && !same(keyOf(w), key) && !out.some((x) => same(x, w))) out.push(w);
    return out;
  };
  // What a word means, in the sense this sentence gives it
  WS.meaning = (id, word) => {
    const m = window.WS_MEANINGS || {};
    return nice(entry(m[id], word) || entry(m["*"], word) || "");
  };

  /* ---------- small helpers ---------- */
  function keyOf(w) {
    return w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  }
  // What an object holds under a word. Plain o[word] would find a function under "constructor", which people can type.
  const entry = (o, word) => (o && Object.prototype.hasOwnProperty.call(o, word) ? o[word] : undefined);
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  const nice = (t) => t.replace(/'/g, "’");
  const fill = (t, w, s, best) => nice(t.replace(/\{word\}/g, w).replace(/\{Word\}/g, cap(w)).replace(/\{best\}/g, best || "").replace(/\{Best\}/g, cap(best || "")).replace("{ask}", (s && s.ask) || ""));
  function hash(t) {
    let h = 2166136261;
    for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  // A steady choice for the same word, moving on if that line was already used this game.
  function choose(list, seed, used) {
    const start = hash(seed) % list.length;
    for (let i = 0; i < list.length; i++) {
      const line = list[(start + i) % list.length];
      if (!used || !used.has(line)) { if (used) used.add(line); return line; }
    }
    return list[start];
  }

  /* "a" or "an", by sound: an hour, a unicorn */
  WS.article = function (w) {
    const k = keyOf(w);
    if (!k) return "a";
    if (/^(heir|honest|honor|honour|hour)/.test(k)) return "an";
    if (/^(eu|ewe|once|one(?!ir|r)|oui|ubiq|unanim|u[kt][aeiou]|ufo|uni(?!n|mp|mm|ma|de|ss)|ur(?!g|b|ch|s)|us[aeiu])/.test(k)) return "a";
    return /^[aeiou]/.test(k) ? "an" : "a";
  };

  /* ---------- spelling: which word was meant? ----------
     An edit distance in which slips people really make cost less than a random wrong letter: the next key along, two letters
     swapped, a letter doubled or not, one vowel for another, k for c. */
  const KEYBOARD = "aqwsz bvghn cxdfv dserfcx ewsdr fdrtgvc gftyhbv hgyujnb iujko jhuikmn kjiolm lkop mnjk nbhjm oiklp pol qwa redft sawedxz trfgy uyhji vcfgb wqase xzsdc ytghu zasx";
  const ALIKE = "ck cs ks sz xs ct ts td gj gk fv bp mn qk", VOWEL = /[aeiouy]/;
  const at = (c) => c.charCodeAt(0) - 97;
  let swap = null, common = null;
  function prepare() {
    swap = new Float32Array(676).fill(1);
    const price = (a, b, p) => { swap[at(a) * 26 + at(b)] = swap[at(b) * 26 + at(a)] = p; };
    KEYBOARD.split(" ").forEach((k) => [...k.slice(1)].forEach((c) => price(k[0], c, 0.75)));
    ALIKE.split(" ").forEach((p) => price(p[0], p[1], 0.6));
    for (const a of "aeiouy") for (const b of "aeiouy") price(a, b, 0.6);
    for (const a of "abcdefghijklmnopqrstuvwxyz") price(a, a, 0);
    common = [];                                      // words people use, by length
    for (const [w, v] of load()) if (v % 64 >= 17 && w.length > 2) (common[w.length] = common[w.length] || []).push(w);
  }
  // A letter that is in one word and not in the other.
  function gap(t, i) {
    const c = t[i], a = t[i - 1], b = t[i + 1];
    return c === a || c === b ? 0.4 : (c === "c" && b === "k") || (c === "d" && b === "g") ? 0.5 : VOWEL.test(c) ? 0.7 : 0.9;
  }
  function letters(w) { let m = 0; for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) - 97); return m; }
  function many(m) { let n = 0; for (; m; m &= m - 1) n++; return n; }
  // What it costs to turn `a` into `b`. Gives up (9) once that is more than `max`.
  function slips(a, b, max) {
    if (a[0] !== b[0]) max -= 0.35;                   // people nearly always get the first letter right
    let p2 = null, p = [0];
    for (let j = 1; j <= b.length; j++) p[j] = p[j - 1] + gap(b, j - 1);
    for (let i = 1; i <= a.length; i++) {
      const extra = gap(a, i - 1), row = at(a[i - 1]) * 26, c = [p[0] + extra];
      let low = c[0];
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(p[j] + extra, c[j - 1] + gap(b, j - 1), p[j - 1] + swap[row + at(b[j - 1])]);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 0.6);
        c[j] = v;
        if (v < low) low = v;
      }
      if (low > max) return 9;
      p2 = p; p = c;
    }
    return p[b.length] > max ? 9 : p[b.length] + (a[0] === b[0] ? 0 : 0.35);
  }
  // The likeliest word within `max`: least to fix, with a head start for common words and for words that fit the sentence.
  function nearest(key, s, max, fitting) {
    if (!swap) prepare();
    const f = sense(s), has = letters(key);
    let best = null, low = 9;
    const weigh = (w, late) => {
      if (w === key || Math.abs(w.length - key.length) > 3) return;
      const v = load().get(w), start = late - 0.07 * (v === undefined ? 1 : 0.9 + (v % 64) / 10), room = Math.min(max, low - start), theirs = letters(w);
      if (0.6 * Math.max(many(has & ~theirs), many(theirs & ~has)) > room) return;
      const c = slips(key, w, room);
      if (c <= room && c + start < low) { low = c + start; best = w; }
    };
    f.fit.forEach((n, w) => { if (!fitting || worth(w, f)) weigh(w, n === UNFIT ? 0.15 : 0); });
    if (fitting) return best;
    for (let n = key.length - 3; n <= key.length + 3; n++)
      for (const w of common[n] || [])
        if ((w[0] === key[0] || w[1] === key[1] || w[0] === key[1] || w[1] === key[0]) && !f.has(w)) weigh(w, look(w).bits === NAME ? 0.8 : 0.45);
    return best;
  }
  // Common misspellings that some word lists let through
  const SLIPS = { glamourous: "glamorous", humourous: "humorous", publically: "publicly", occured: "occurred", occuring: "occurring", refered: "referred", refering: "referring", jewelery: "jewelry", wellfare: "welfare", kaos: "chaos",
    catastrophy: "catastrophe", malodourous: "malodorous", indispensible: "indispensable", miniscule: "minuscule", subtlely: "subtly", passible: "passable", dizzyness: "dizziness", smokey: "smoky" };
  const respell = (key) => entry(SLIPS, key) || (look(key) ? key : key.replace(/yly$/, "ily").replace(/icly$/, "ically")).replace(/^((?:un)?surpri|exerci|improvi|compromi|supervi|advi|revi|devi|disgui|despi|televi|adverti|enterpri|merchandi|compri|exci)z(?=e|i)/, "$1s");

  // "Loopily" and "unserene" are missing from the dictionary but built the way real words are, so they were probably meant.
  function coined(key) {
    const is = (w, bits) => { const e = look(w); return !!e && !!(e.bits & bits) && e.zipf >= 2; }, any = ADJ | PAST | PART | ING;
    const [, front] = key.match(/^(?:un|re|out|over|under|mis|pre|non|super)(.{4,})$/) || [], [, stem, end] = key.match(/^(.{3,}?)(ly|ness|less|ful)$/) || [];
    if (front && is(front, any)) return true;
    if (!stem) return false;
    if (end === "less" || end === "ful") return is(stem, NOUN);
    if (end === "ness" && is(stem, NOUN)) return true;
    return is(stem.replace(/i$/, "y"), any) || (end === "ly" && (is(stem + "le", ADJ) || is(stem.replace(/al$/, ""), ADJ)));
  }
  /* For a word that isn't in the dictionary: { word, sure } or null. A sure one is played as if it had been typed. */
  function meant(key, s) {
    if (key.length < 3 || rude.has(hash(key).toString(36))) return null;
    const sure = coined(key) ? null : nearest(key, s, Math.min(1.6, 0.5 + 0.12 * key.length));
    const word = sure || nearest(key, s, Math.min(3.4, key.length / 3), true);
    return word && { word: shown[word] || word, sure: !!sure };
  }

  /* ---------- the category ---------- */
  function category(key, s, zipf) {
    // In a sentence without a list, all there is to go by is how common the word is.
    return sense(s).fit.get(key) || (zipf >= 4.2 ? BASIC : zipf >= 2.3 ? STRONG : NICHE);
  }
  function crowdOf(s) {
    return Object.entries(s.crowd || {}).map(([word, pct]) => ({ word, pct })).sort((a, b) => b.pct - a.pct);
  }
  WS.crowdOf = crowdOf;

  /* ---------- what the judge says ---------- */
  // Short sentences and everyday words: the players are learning English. {best} is a Perfect word, close in meaning if there is one.
  const SAID = {
    5: ["“{Word}” is exactly the right word here.", "Perfect. A strong word in the right place.", "“{Word}” fits like a key in a lock.", "Perfect. The blank was waiting for “{word}”.",
      "Yes. “{Word}” says it all in one word.", "Perfect. The judge has nothing to add.", "Exactly. Now the sentence is easy to picture.", "“{Word}” is just right. Remember this one."],
    4: ["Strong word. “{Best}” is one step closer.", "Good choice. “{Best}” is a little more exact.", "Very close to perfect. “{Best}” fits even better.", "“{Word}” is a strong word. “{Best}” is even stronger here.",
      "Well chosen. The judge nods, and offers “{best}”.", "Nice word. For full points, try “{best}”.", "That gives a clear picture. “{Best}” gives a sharper one."],
    3: ["OK, “{word}” works. Can you do better? Try “{best}”.", "“{Word}” is correct, but simple. “{Best}” says more.", "It works. “{Best}” gives a better picture.", "OK, it fits. “{Best}” is the stronger word.",
      "Everyone knows “{word}”. Now learn “{best}”.", "Correct and simple. Next time, try “{best}”.", "“{Word}” does the job. “{Best}” does it better."],
    p: ["OK, but “{word}” can mean many things. “{Best}” is clearer.", "It works, but “{word}” is very general. “{Best}” tells us more.", "Correct. A more exact word, like “{best}”, gives a better picture."],
    f: ["“{Word}” fits, but it is very formal. “{Best}” is better here.", "“{Word}” sounds too formal here. “{Best}” is a better choice.", "Big word, small fit. “{Best}” says it better."],
    2: ["A real word, but few people know it. “{Best}” is better here.", "“{Word}” is very rare. “{Best}” is the word to learn.", "Most people would need a dictionary for “{word}”. Try “{best}”.", "You know a lot of words. Most people would say “{best}”."],
    c: ["“{Word}” needs “a” or “an” before it, and this sentence has none.", "Close. “{Word}” needs “a” or “an”. “{Best}” works without it."],
    r: ["“{Word}” repeats what the sentence already says.", "The sentence already says that. “{Best}” adds something new."],
    h: ["“{Word}” doesn't say how it happened. “{Best}” does.", "This blank asks how. “{Best}” answers it, but “{word}” doesn't."],
    1: ["The grammar is right, but the meaning is strange. Try “{best}”.", "That word belongs in a different sentence. “{Best}” fits here.", "That's hard to picture. “{Best}” is easier to see.", "The judge tried to picture that and had to sit down.",
      "A real word, but it doesn't go with this sentence. “{Best}” does."]
  };
  // The reason a word lost points, if there is a line for it
  const REASON = { 3: "p", 2: "f", 1: "crh" };
  // For a sentence that has no Perfect words yet, so there is nothing to offer
  const PLAIN = { 2: "“{Word}” fits, but few people know it.", 3: "OK, “{word}” works. It's a simple word.", 4: "“{Word}” is a strong word, and it fits." };
  const BLANK = ["Time's up. One good answer was “{best}”.", "The clock won this time. “{Best}” would fit well.", "No answer this time. Try to remember “{best}”."];

  const SAY = {
    empty: ["Type a word first.", "The blank is still empty."],
    letters: ["Letters only, please.", "Numbers and symbols don't count here."],
    phrase: ["Only one word goes in the blank.", "One word, please."],
    unknown: ["“{word}” isn't in the dictionary.", "The judge can't find “{word}” in the dictionary.", "“{Word}” isn't an English word. Good try, though."],
    mash: ["That looks like a cat walking on a keyboard.", "Those are letters, but they aren't a word."],
    typo: ["Did you mean “{fix}”?", "Almost. Is it “{fix}”?"],
    near: ["“{Word}” doesn't fit here, but “{fix}” does.", "Close. Did you mean “{fix}”?"],
    name: ["“{Word}” is a name. Try an ordinary word.", "No names, please. Try an ordinary word."],
    glue: ["“{Word}” only joins other words. We need {slot}."],
    pos: ["“{Word}” is {found}. We need {slot}.", "That's {found}. This blank needs {slot}."],
    base: ["“{Word}” is the present. We need the past.", "This already happened, so use the past tense."],
    own: ["The past of “{verb}” is “{past}”, but it doesn't fit here."],
    ing: ["You can say “was {word}”, but here we need the simple past."],
    part: ["“{Word}” needs “had” before it. We need the simple past."],
    ly: ["“{Word}” is an adverb. Take away “-ly” to make an adjective."],
    noly: ["“{Word}” is an adjective. Add “-ly” to say how it happened.", "Adjectives describe things. To say how, add “-ly”."],
    flat: ["“{Word}” goes after the verb. Before a verb, say “{fix}”."],
    after: ["“{Word}” can't go before a noun. Say “{fix}”.", "“{Word}” never goes before a noun, but “{fix}” can."],
    before: ["“{Word}” can't go before a noun. {ask}"],
    more: ["“{Word}” compares two things. Use the simple form here."],
    most: ["“{Word}” needs “the” before it. Use the simple form here."],
    sense: ["“{Word}” doesn't make sense here. {ask}", "That word belongs in a different sentence. {ask}"],
    again: ["You already tried that word. Try a new one.", "Still no. Try a different word."]
  };

  const zipfOf = (w) => (look(w) || { zipf: 0 }).zipf;

  // What to call the word that was typed, going by its most common use.
  function found(key, bits, slot) {
    if (bits & ADV && slot !== "adv" && (/ly$/.test(key) || !(bits & ADJ))) return "an adverb";
    if (bits & ING && zipfOf(key + "s") < 3) return "a verb";                   // shaking, but not building
    if (bits & (PAST | BASE | THIRD | PART) && (!(bits & (NOUN | PLURAL | ADJ | ADV)) || (bits & PAST && !/ed$/.test(key)))) return "a verb";
    const noun = bits & (NOUN | PLURAL) && slot !== "noun", adj = bits & ADJ && slot !== "adj";
    if (noun && adj) {
      const compares = [key + "er", key + "r", key.replace(/y$/, "ier"), key + key.slice(-1) + "er"].some((w) => (look(w) || { bits: 0 }).bits & COMP && zipfOf(w) > 2.5);
      return compares || zipfOf(key + "s") < zipfOf(key) - 1.2 ? "an adjective" : "a noun";
    }
    return adj ? "an adjective" : noun ? "a noun" : "a verb";
  }

  const IRREGULAR = new Map(("bear:bore beat become:became begin:began bend:bent bet bite:bit bleed:bled blow:blew break:broke breed:bred bring:brought build:built burn:burned burst buy:bought cast catch:caught " +
    "come:came cost creep:crept cut dig:dug dive:dove draw:drew dream:dreamed drink:drank drive:drove eat:ate fall:fell feed:fed feel:felt fight:fought find:found flee:fled fling:flung fly:flew forget:forgot " +
    "freeze:froze get:got give:gave go:went grind:ground grow:grew hang:hung hide:hid hit hold:held hurt keep:kept kneel:knelt know:knew lay:laid lead:led lean:leaned leap:leapt learn:learned leave:left lend:lent let " +
    "lie:lay light:lit make:made meet:met pay:paid put quit read ride:rode ring:rang rise:rose run:ran saw:sawed say:said see:saw seek:sought sell:sold send:sent set sew:sewed shake:shook shed shine:shone " +
    "shoot:shot show:showed shrink:shrank shut sing:sang sink:sank sit:sat sleep:slept slide:slid sling:slung slink:slunk slit smell:smelled sneak:snuck speak:spoke speed:sped spell:spelled spend:spent spill:spilled " +
    "spin:spun spit:spat split spoil:spoiled spread spring:sprang stand:stood steal:stole stick:stuck sting:stung stink:stank stride:strode strike:struck string:strung swear:swore sweep:swept swell:swelled " +
    "swim:swam swing:swung take:took teach:taught tear:tore tell:told think:thought throw:threw tread:trod wake:woke wear:wore weave:wove weep:wept win:won wind:wound wring:wrung write:wrote arise:arose awake:awoke be:was bind:bound choose:chose cling:clung deal:dealt do:did forgive:forgave have:had hear:heard lose:lost mean:meant overcome:overcame thrust understand:understood withdraw:withdrew gone:went flown:flew")
    .split(" ").map((p) => [p.split(":")[0], p.split(":").pop()]));
  // The ways a verb's past tense could be spelled, likeliest first: ran, hopped, hoped, hurried, jumped
  const pasts = (v) => [IRREGULAR.get(v), /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(v) && v + v.slice(-1) + "ed", /e$/.test(v) && v + "d", v.replace(/y$/, "ied"), v + "ed", v + v.slice(-1) + "ed"].filter((w) => w && w !== v || IRREGULAR.get(v) === v);
  function pastOf(key) {                              // from any other form of the verb: jump, jumps, jumping, driven, swum
    const ing = key.replace(/ing$/, ""), s = key.replace(/s$/, ""), n = key.replace(/n$/, "");
    return pasts(key).concat(
      ing === key ? [] : [ing, ing + "e", ing.replace(/(.)\1$/, "$1")].map((x) => IRREGULAR.get(x)).concat(ing + "ed", pasts(ing)),
      s === key ? [] : [s, key.slice(0, -2), key.replace(/ies$/, "y")].flatMap(pasts),
      n === key ? [] : [n].concat([n, key.slice(0, -2), key.replace(/(.)\1en$/, "$1e")].flatMap(pasts)), key.replace(/u(?=[nm])/, "a"));
  }
  /* Goed, runned, catched: the usual -ed on a verb that has its own past. Returns [go, went], and a third item
     if the wrong form is also a word people use: "winded" is one, but not for "wound his way through". */
  let wrong = null;
  function ownPast(key) {
    if (!wrong) {
      wrong = new Map();
      const zipf = (w) => (look(w) || { zipf: 0 }).zipf;
      for (const [v, past] of IRREGULAR)
        for (const w of [v + "ed", v + "d", v + v.slice(-1) + "ed", v.replace(/y$/, "ied"), past + "ed", past + "d", past + past.slice(-1) + "ed"])
          if (w !== past && w !== v && !wrong.has(w) && w !== "sawed") wrong.set(w, zipf(w) < zipf(past) - 1.6 || !look(w) ? [v, past] : [v, past, true]);
    }
    return wrong.get(key);
  }
  /* Word families: a player who types "angry" where a noun belongs was looking for "anger" */
  const FAMILIES = `fear afraid scared fearful frightened fearfully scare fright frighten|anger angry angrily angriness angryness angered|panic panicked panicky panicking|terror terrified terrifying terrify
    |horror horrified horrible horribly horrifying|happiness happy happily|joy joyful joyfully joyous|sadness sad sadly|excitement excited exciting excitedly excite|surprise surprised surprising surprisingly
    |shock shocked shocking|relief relieved relieve|confusion confused confusing confuse|chaos chaotic|anxiety anxious anxiously|worry worried worrying|nervousness nervous nervously nerves|dread dreadful
    |awe awesome awed|hope hopeful hopefully|calm calmness calmly|confidence confident confidently|politeness polite politely|kindness kind kindly|patience patient patiently|professionalism professional professionally
    |honesty honest honestly|grace graceful gracefully|ease easy easily easiness|warmth warm warmly|care careful carefully carefull|gentleness gentle gently|enthusiasm enthusiastic enthusiastically
    |compassion compassionate|sympathy sympathetic|courage courageous courageously|bravery brave bravely|cheer cheerful cheerfully cheerfulness|seriousness serious seriously|coldness cold coldly
    |misery miserable miserably|disaster disastrous disastrously|mud muddy muddiness wet|ruin ruined|mess messy messily|violence violent violently|fury furious furiously|outrage outraged outrageous
    |silence silent silently|secret secretly secrecy|noise noisy noisily|quiet quietly quietness quite|magic magical magically|mystery mysterious mysteriously|speed speedy quick quickly quickness|slowness slow slowly
    |boredom boring bored boringly|tiredness tired tiring tiredly weary wearily|exhaustion exhausted exhausting|sleepiness sleepy sleepily|laziness lazy lazily|danger dangerous dangerously|height high hight
    |rock rocky rocks|stone stony|luxury luxurious luxuriously|wealth wealthy|stink stinky|rot rotten rotting|disgust disgusting disgusted|poison poisonous|importance important importantly
    |strangeness strange strangely|suspicion suspicious suspiciously|success successful successfully|sincerity sincere sincerely|regret regretful regretfully sorry sorrow sorrowfully
    |embarrassment embarrassed embarrassing|shame shameful ashamed|guilt guilty guiltily|frustration frustrated frustrating|disappointment disappointed disappointing|weakness weak weakly|strength strong strongly
    |stupidity stupid stupidly|ridicule ridiculous ridiculously|emptiness empty|blankness blank blankly|destruction destroy destroyed destructive|madness mad madly|despair desperate desperately desperation
    |hunger hungry hungrily|curiosity curious curiously|pride proud proudly|amazement amazed amazing amazingly|effort effortless effortlessly|stealth stealthy stealthily|shyness shy shyly|size big huge`;
  const kin = new Map();
  FAMILIES.split("|").forEach((line) => { const all = line.trim().split(" "); all.forEach((w) => kin.set(w, all)); });
  // Feelings: people are bored, lectures are boring
  const FEELS = new Map(("bored interested tired excited confused surprised shocked frightened annoyed amused disappointed embarrassed exhausted fascinated amazed relaxed depressed disgusted frustrated irritated puzzled intrigued overwhelmed alarmed astonished bewildered thrilled worried terrified horrified satisfied "
    + "baffled perplexed mystified befuddled dumbfounded stunned petrified stupefied bemused hypnotized hypnotised startled humiliated")
    .split(" ").map((w) => [w, w.replace(/ied$/, "y").replace(/ed$/, "") + "ing"]).concat([["scared", "scary"], ["impressed", "impressive"]]));
  const CAUSES = new Map(Array.from(FEELS, ([a, b]) => [b, a]));

  // "The man is afraid", but "a frightened man": these can't stand before a noun
  const AFTER = { afraid: "frightened", asleep: "sleepy", alone: "lonely", alive: "lively", awake: "alert" };

  // The same word in the shape the sentence asks for: jump and jumped, quick and quickly, boringly and boring, sad and sadness.
  // The first word of a family is its noun.
  function shapes(key, pos) {
    const family = kin.get(key) || [];
    return pos === "noun" ? family.concat(endings(key, pos)) : endings(key, pos).concat(family);
  }
  function endings(key, pos) {
    if (pos === "past") return pastOf(key);
    if (pos === "adj") return /ly$/.test(key) ? [key.slice(0, -2), key.replace(/ily$/, "y"), key.slice(0, -1) + "e", key.replace(/ally$/, "")] : [];
    return pos === "adv" ? [key + "ly", key.replace(/y$/, "ily"), key.replace(/le$/, "ly"), key + "ally"] : [key + "ness", key.replace(/y$/, "iness")];
  }

  // The dictionary has "to purple" and "to dog", but nobody typing those means the verb.
  // If the past form is far rarer than the word itself, the word is really a noun or an adjective.
  function mostlyVerb(key, e) {
    if (!(e.bits & (NOUN | PLURAL | ADJ))) return true;
    const stems = e.bits & BASE ? [key] : [key.slice(0, -1)].concat(/es$/.test(key) ? key.slice(0, -2) : []);
    if (stems.some((s) => IRREGULAR.has(s))) return true;
    const past = stems.flatMap((s) => [s + "ed", s + "d", s.replace(/y$/, "ied"), s + s.slice(-1) + "ed"]).map(look).filter((x) => x && x.bits & PAST);
    return !past.length || Math.max(...past.map((x) => x.zipf)) > e.zipf - 1.5;
  }

  const KEEP = ["letters", "phrase", "unknown", "typo", "tense"];
  const ALLOWED = { past: PAST, adj: ADJ, adv: ADV, noun: NOUN | PLURAL | ING };

  /* ---------- the ruling ---------- */
  // ctx: { tried: Set of keys already refused this round, used: Set of lines already said this game, late: true if time ran out }
  // was: what the player typed, when `raw` is our reading of a misspelling
  // Only suggest words worth learning: they make sense here, and people really use them
  const worth = (w, f) => f.fit.get(w) >= BASIC && (look(w) || { zipf: 0 }).zipf >= 2;
  const suits = (key, s) => shapes(key, s.pos).find((w) => w !== key && worth(w, sense(s)));
  function rule(raw, s, ctx, was) {
    ctx = ctx || {};
    const typed = (raw || "").trim().replace(/[.,!?;:"“”]+$/g, "");
    const key = keyOf(typed), word = typed.toLowerCase(), e = look(key), f = sense(s);
    const no = (reason, list, extra) => {
      extra = extra || {};
      // Offer a word that would have worked: the same one in the right shape, or another that is only a slip away (wondered, wandered)
      const shape = e && suits(key, s);
      const fix = extra.fix || shape || (e && reason !== "tense" && reason !== "name" && key.length > 3 && nearest(key, s, 0.9, true)) || (was && nearest(keyOf(was), s, 1, true));
      const suggest = fix ? shown[fix] || fix : "";
      if (fix && e && !extra.fix && (!shape || reason === "sense")) list = SAY.near;
      if (ctx.tried && key && ctx.tried.has(key)) { reason = "again"; list = SAY.again; }
      if (ctx.tried && key) ctx.tried.add(key);
      const line = choose(list, key + reason + (ctx.tried ? ctx.tried.size : 0), ctx.used);
      let message = fill(line.replace("{slot}", WS.POS[s.pos].a).replace("{found}", extra.found || "").replace("{fix}", suggest), word, s).trim();
      if (was && !message.toLowerCase().includes(word)) message = `“${cap(word)}”? ${message}`;
      // `keep` marks near misses worth editing; anything else is cleared so the next word can be typed straight away
      return { ok: false, key, word, typed: was, reason, message, suggest, keep: KEEP.includes(reason) };
    };

    if (!typed) return no("empty", SAY.empty);
    if (!key || /[0-9@#$%^&*_=+<>/\\|~]/.test(typed)) return no("letters", SAY.letters);
    const inSense = f.has(key);
    if (respell(key) !== key) return rule(respell(key), s, ctx, word);
    if (/\s/.test(typed) && !inSense && !shown[key]) return no("phrase", SAY.phrase);

    const own = s.pos === "past" && !(ownPast(key) && ownPast(key)[2] && inSense) && ownPast(key);
    if (own && f.has(own[1])) return accept(own[1], s, look(own[1]).zipf, ctx, word);
    if (own && !own[2]) return no("tense", SAY.own.map((line) => line.replace("{verb}", own[0]).replace("{past}", own[1])));
    // "A bored lecture", "a confusing expression"
    const pair = s.mix && (/feel/.test(s.mix[0]) ? FEELS : CAUSES).get(key);
    if (pair && !(f.fit.get(key) >= BASIC) && worth(pair, f)) return no("pos", [`${s.mix[0]} “{word}”. ${s.mix[1]} “{fix}”.`], { fix: pair });

    const other = s.pos === "adj" && /(^| )(an?|the|my|his|her) (\w+ly )?_/i.test(s.text) && entry(AFTER, key);
    if (other) return worth(other, f) ? no("pos", SAY.after, { fix: other }) : no("pos", SAY.before);

    if (inSense) return accept(key, s, e ? e.zipf : 1.4, ctx, was);

    if (!e) {
      const [, root, end] = key.match(/^([a-z]{3,})(like|ish)$/) || [], stem = root && look(root);   // sewer-like, corpse-like, oldish
      if (s.pos === "adj" && stem && stem.bits & (end === "like" ? NOUN : NOUN | ADJ)) {
        if (end === "like") shown[key] = root + "-like";
        return accept(key, s, 1.9, ctx);
      }
      const jumped = s.pos === "past" && /t$/.test(key) && pasts(key.slice(0, -1)).find((w) => f.has(w));      // jumpt, stept
      if (jumped) return rule(jumped, s, ctx, word);
      if (kin.has(key) && suits(key, s)) return no("typo", SAY.typo, { fix: suits(key, s) });
      const m = meant(key, s);
      if (m && m.sure) return rule(m.word, s, ctx, word);
      if (m) return no("typo", SAY.typo, { fix: m.word });
      if (!/[aeiouy]/.test(key) || /^(asdf|qwer|zxcv|hjkl|dfgh|sdfg|jkl)/.test(key) || /(.)\1\1/.test(key)) return no("mash", SAY.mash);
      return no("unknown", SAY.unknown);
    }
    const b = e.bits;
    if (b === NAME) return no("name", SAY.name);
    if (b === OTHER) return e.zipf > 4.5 ? no("glue", SAY.glue) : no("sense", senseLines(s, key));

    const participle = b & (ING | PART) || (b & PAST && /ed$/.test(key));
    if (!(b & ALLOWED[s.pos]) && !(s.pos === "adj" && participle)) {
      if (s.pos === "past") {
        if (b & PART) return no("tense", SAY.part);
        if (b & ING) return no("tense", SAY.ing);
        if (b & (BASE | THIRD) && !(b & ADV) && mostlyVerb(key, e)) return no("tense", SAY.base);
      }
      if (s.pos === "adj" && b & ADV && /ly$/.test(key)) return no("pos", SAY.ly);
      if (s.pos === "adv" && b & ADJ && look(key + "ly")) return no("pos", SAY.noly, worth(key + "ly", f) ? { fix: key + "ly" } : {});
      return no("pos", SAY.pos, { found: found(key, b, s.pos) });
    }
    if (s.pos === "adv" && key === "fast" && f.has("quickly")) return no("pos", SAY.flat, { fix: "quickly" });
    if (s.pos === "adj" && b & COMP) return no("pos", /est$/.test(key) ? SAY.most : SAY.more);
    if (s.pos === "adv" && b & ADJ && !/ly$/.test(key) && look(key + "ly")) return no("pos", SAY.noly, worth(key + "ly", f) ? { fix: key + "ly" } : {});   // "he slow apologized"
    if (f.known) return no("sense", senseLines(s, key));
    return accept(key, s, e.zipf, ctx, was);      // a sentence with no sense list: part of speech is enough
  }
  function senseLines(s, key) {
    const own = entry(s.lines, key), no = entry(s.lines, "no");
    return own ? [own] : no ? [no + " {ask}"].concat(SAY.sense) : SAY.sense;
  }

  function accept(key, s, zipf, ctx, was, said) {
    const f = sense(s), word = shown[key] || f.dress.get(key) || key;
    const tier = said || category(key, s, zipf), why = f.why.get(key) || "", best = WS.words(s, "perfect", 1, word)[0];
    const line1 = s.lines && s.lines[Object.keys(s.lines).find((k) => k !== "no" && keyOf(k) === key)];
    const c = crowdOf(s).find((x) => keyOf(x.word) === key);
    const line = line1 || (!best && PLAIN[tier]) || choose(SAID[why && (REASON[tier] || "").includes(why) ? why : tier], key + s.id, ctx.used);
    // `note` says what became of a word that was misspelled or cut short
    const own = was && s.pos === "past" && ownPast(keyOf(was));
    const note = own ? `The past of “${own[0]}” is “{word}”, not “${was}”.` : was ? (ctx.late ? "Time ran out at “{was}”. It counts as “{word}”." : "You typed “{was}”. The correct spelling is “{word}”.").replace("{was}", was) : ctx.late ? "Time ran out, but your word counts." : "";
    return { ok: true, key, word, typed: was, note: fill(note, word), score: WS.TIERS[tier - 1].points, tier, reaction: fill(line, word, s, best), why, crowd: c ? c.pct : 0, zipf };
  }

  WS.judge = {
    load, look, rule, sense, category, keyOf, meant,
    // Time ran out with nothing typed, or with a word that can't go in the blank
    blank(s, used, word) {
      const best = WS.words(s, "perfect", 1, word)[0] || crowdOf(s)[0].word;
      return fill(word ? "Time's up. “{Word}” doesn't fit here, but “{best}” does." : choose(BLANK, String(s.id), used), word || "", s, best);
    },
    // An outside judge accepted a word: `said` is its ruling, { category, reaction }
    overrule(raw, s, said, ctx, was) {
      const key = keyOf(raw), e = look(key), t = WS.TIERS.find((x) => x.id === said.category);
      const r = accept(key, s, e ? e.zipf : 3, ctx || {}, was, t && t.n);
      if (said.reaction) r.reaction = nice(said.reaction);
      return r;
    },
    nice, cap
  };
})();
