/* The built-in judge. Runs entirely in the browser.
   rule(word, sentence) checks, in order: is it a word, is it a name, is it the right part of speech,
   does it make sense in this sentence. Valid words then get a 0-100 rarity score from how often
   they turn up in English. No network, no setup. */
(function () {
  "use strict";
  const WS = (window.WS = window.WS || {});

  WS.TIERS = [
    { n: 1, name: "Dr. Seuss", min: 0, max: 20, emoji: "🐟", note: "Simple, everyday words" },
    { n: 2, name: "Jeff Kinney", min: 21, max: 45, emoji: "📓", note: "Casual, relatable vocabulary" },
    { n: 3, name: "J.K. Rowling", min: 46, max: 70, emoji: "🦉", note: "Descriptive, solid word choice" },
    { n: 4, name: "Edgar Allan Poe", min: 71, max: 89, emoji: "🖤", note: "Dramatic, intense, rare words" },
    { n: 5, name: "William Shakespeare", min: 90, max: 100, emoji: "👑", note: "Peak English mastery" }
  ];
  WS.tierOf = (score) => WS.TIERS.find((t) => score <= t.max) || WS.TIERS[4];

  WS.POS = {
    past: { label: "Past-tense verb", a: "a past-tense verb" },
    adj: { label: "Adjective", a: "an adjective" },
    adv: { label: "Adverb", a: "an adverb" },
    noun: { label: "Noun", a: "a noun" }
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

  /* ---------- which words make sense in which sentence ---------- */
  const senseCache = {};
  function sense(s) {
    if (senseCache[s.id]) return senseCache[s.id];
    const raw = (window.WS_FITS || {})[s.id];
    const set = (t) => new Set((t || "").split(" ").filter(Boolean).map(keyOf));
    const yes = set(raw && raw.yes), maybe = set(raw && raw.maybe);
    Object.keys(s.crowd || {}).concat(s.picks || []).forEach((w) => yes.add(keyOf(w)));
    return (senseCache[s.id] = { known: !!raw, yes, maybe });
  }

  /* ---------- small helpers ---------- */
  function keyOf(w) {
    return w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  }
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  const nice = (t) => t.replace(/'/g, "’");
  const fill = (t, w, was) => nice(t.replace(/\{word\}/g, w).replace(/\{Word\}/g, cap(w)).replace(/\{typed\}/g, was || w).replace(/\{Typed\}/g, cap(was || w)));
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
    f.yes.forEach((w) => weigh(w, 0));
    f.maybe.forEach((w) => weigh(w, 0.15));
    if (fitting) return best;
    for (let n = key.length - 3; n <= key.length + 3; n++)
      for (const w of common[n] || [])
        if ((w[0] === key[0] || w[1] === key[1] || w[0] === key[1] || w[1] === key[0]) && !f.yes.has(w) && !f.maybe.has(w)) weigh(w, look(w).bits === NAME ? 0.8 : 0.45);
    return best;
  }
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

  /* ---------- rarity: frequency in, 0 to 100 out ---------- */
  // Zipf scale: 6 is "very", 4 is "gross", 3 is "monotonous", 2 is "soporific", 1 is "perambulate"
  const CURVE = [[6.6, 0], [5.5, 2], [5, 6], [4.5, 13], [4, 24], [3.5, 38], [3, 54], [2.7, 64], [2.5, 72], [2.2, 81], [2, 87], [1.8, 91], [1.5, 95], [1.2, 98], [0.9, 100]];
  function curve(z) {
    if (z >= CURVE[0][0]) return 0;
    for (let i = 1; i < CURVE.length; i++)
      if (z >= CURVE[i][0]) {
        const [z1, s1] = CURVE[i - 1], [z0, s0] = CURVE[i];
        return s0 + ((s1 - s0) * (z - z0)) / (z1 - z0);
      }
    return 100;
  }
  function score(key, s, zipf) {
    const crowd = crowdOf(s), at = crowd.findIndex((c) => keyOf(c.word) === key);
    const base = Math.round(curve(zipf + (s.pos === "adv" ? 0.45 : 0)));   // adverbs are rarer across the board, so they are marked against other adverbs
    if ((s.picks || []).some((w) => keyOf(w) === key)) return Math.max(base, 90 + Math.max(0, Math.min(7, Math.round((3.4 - zipf) * 4))));
    if (at === 0) return Math.min(base, 20 - Math.round(crowd[0].pct / 5));
    if (at > 0) return Math.min(base, crowd[at].pct >= 15 ? 26 : crowd[at].pct >= 8 ? 36 : 45);
    return base;
  }
  function crowdOf(s) {
    return Object.entries(s.crowd || {}).map(([word, pct]) => ({ word, pct })).sort((a, b) => b.pct - a.pct);
  }
  WS.crowdOf = crowdOf;

  /* ---------- what the judge says ---------- */
  const PRAISE = {
    1: ["{Word}. A fine word for a picture book.", "Would you, could you, try a rarer one?", "Correct, in the way a potato is correct.", "The judge has seen “{word}” before. Every day, in fact.",
        "Perfectly legal. Perfectly beige.", "Points for speed. Very few for daring.", "“{Word}” has been in every book since the alphabet.", "A five-year-old nods in approval.", "That word wears velcro shoes.", "It works. So does plain toast."],
    2: ["Cafeteria-grade. Filling, if not fancy.", "Solid. The kind of word that gets picked fourth for dodgeball.", "{Word}: popular, but not annoyingly so.", "A comfortable word in comfortable shoes.",
        "Respectable. Your English teacher half smiles.", "“{Word}” will do. “{Word}” has always done.", "Passed. Though you forgot to put your name on it.", "That's a journal word. Do not call it a diary word.", "Decent. It'll grow into those sleeves.", "A B-minus with a sticker on it."],
    3: ["Now we're getting somewhere.", "Ten points to whoever taught you “{word}”.", "{Word}: somebody reads after lights-out.", "The judge put down the tea for that one.", "Good word. Worth its own chapter.",
        "That sentence just got a better cover.", "{Word}. There's a little magic in that.", "A word with its own weather.", "The owl approves. The owl rarely approves.", "Handsome. It could carry a sequel."],
    4: ["{Word}. A raven somewhere just looked up.", "The floorboards approve.", "Dark, precise and slightly alarming. More, please.", "Once upon a midnight, somebody owned a thesaurus.", "Rare enough to need a candle.",
        "The judge felt a chill. It may be the window.", "“{Word}” has been waiting in a crypt for you.", "Deliciously grim. Even if it isn't.", "The pendulum stopped to listen.", "That word has a cape."],
    5: ["The groundlings are throwing their hats.", "{Word}! Exit, pursued by applause.", "Take a bow. Take the whole curtain.", "The judge rises. The judge never rises.", "Somewhere in Stratford, a quill just snapped.",
        "{Word}! The Globe is standing room only.", "All the world's a stage, and you just stole it.", "The dictionary would like your autograph.", "“{Word}.” The balcony has fainted."]
  };
  const STRETCH = ["The judge squints, frowns, and allows it.", "Bold. The jury was out for a while.", "Legal by a whisker. “{Word}” stands.", "A stretch, but the judge does yoga.", "Nobody has ever said that. Now somebody has."];
  const BUZZER = ["In at the buzzer. The judge accepts it, breathing heavily.", "The clock hit zero mid-word. It counts.", "Photo finish. “{Word}” wins by a serif."];
  // For a misspelled word that was read as {word}. {typed} is what was in the box.
  const FIXED = ["You typed “{typed}”. The judge went with “{word}”.", "“{Typed}” looked a lot like “{word}”. It counts.", "The judge squinted at “{typed}” and saw “{word}”.",
    "This isn't a spelling test. “{Typed}” counts as “{word}”.", "Nice try, “{typed}”. The judge wrote down “{word}”."];
  const FIXED_BARD = ["“{Typed}”? Shakespeare couldn't spell either. It counts.", "You typed “{typed}”. Shakespeare spelled by ear, too."];
  const FIXED_LATE = ["The clock stopped you at “{typed}”. The judge read “{word}”.", "Time ran out on “{typed}”. The judge took it as “{word}”."];
  const BLANK = ["The blank stayed blank.", "Time's up. The silence was eloquent.", "All that time, zero words. A minimalist.", "The clock wins this one.", "Nothing. A bold use of white space."];

  const SAY = {
    empty: ["The blank is still blank.", "You have to write something. That's the game.", "Silence isn't a word. Well, it is, but type it."],
    letters: ["Letters only. The judge failed math.", "That's a password, not a word."],
    phrase: ["One blank, one word.", "Just the one word. It's a small blank."],
    unknown: ["“{word}” isn't in the dictionary. Strong delivery, though.", "Never heard of it. And the judge has heard of everything.", "“{word}”? The dictionary shrugged.", "The judge checked twice. Not a word.", "Creative. Also not a word."],
    mash: ["That's not a word, that's a cat on a keyboard.", "Bless you."],
    typo: ["Not quite a word. Did you mean “{fix}”?", "So close. “{fix}”, perhaps?"],
    near: ["“{Word}” doesn't fit, but “{fix}” would.", "Right neighborhood, wrong house. “{fix}”, perhaps?"],
    name: ["No names. The judge doesn't do autographs.", "Proper nouns need a proper sentence. Not this one.", "“{Word}” is a name. The blank wants a word."],
    glue: ["“{Word}” is grout, not a tile. Bigger word, please.", "“{Word}”? That's just holding the other words together."],
    pos: ["Need {slot} here, not {found}!", "“{Word}” is {found}. The blank ordered {slot}.", "That's {found}. This seat is saved for {slot}."],
    base: ["Right idea, wrong tense. It already happened!", "Past tense, please. This is ancient history.", "“{Word}” is happening now. We need then."],
    ing: ["“{Word}” is still going on. Past tense, please.", "Wrong tense. Finish the action, then finish the sentence."],
    part: ["“{Word}” needs a “had” to lean on. Plain past tense, please."],
    ly: ["Lose the “-ly” and we'll talk. Need an adjective."],
    noly: ["So close. That's an adjective, and adverbs usually like an “-ly”.", "That's an adjective. It forgot its “-ly”."],
    more: ["“{Word}” than what? Plain adjective, please."],
    most: ["“{Word}” needs a “the”, and there isn't one."],
    sense: ["Real word, wrong sentence.", "The dictionary allows it. The sentence does not.", "Grammatical, sure. Sensible, no."],
    again: ["Still no. The judge remembers everything.", "You already tried that one.", "Asked and answered. Next word!"]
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
    "swim:swam swing:swung take:took teach:taught tear:tore tell:told think:thought throw:threw tread:trod wake:woke wear:wore weave:wove weep:wept win:won wind:wound wring:wrung write:wrote gone:went flown:flew")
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
  // The same word in the shape the sentence asks for: jump and jumped, quick and quickly, boringly and boring, sad and sadness
  function shapes(key, pos) {
    if (pos === "past") return pastOf(key);
    if (pos === "adj") return /ly$/.test(key) ? [key.slice(0, -2), key.replace(/ily$/, "y"), key.slice(0, -1) + "e", key.replace(/ally$/, "")] : [];
    return pos === "adv" ? [key + "ly", key.replace(/y$/, "ily"), key.replace(/le$/, "ly"), key + "ally"] : [key + "ness", key.replace(/y$/, "iness")];
  }

  // The dictionary has "to purple" and "to dog", but nobody typing those means the verb.
  // If the past form is far rarer than the word itself, the word is really a noun or an adjective.
  function mostlyVerb(key, e) {
    if (!(e.bits & (NOUN | PLURAL | ADJ))) return true;
    const stems = e.bits & BASE ? [key] : [key.slice(0, -1), key.slice(0, -2)];
    if (stems.some((s) => IRREGULAR.has(s))) return true;
    const past = stems.flatMap((s) => [s + "ed", s + "d", s.replace(/y$/, "ied"), s + s.slice(-1) + "ed"]).map(look).filter((x) => x && x.bits & PAST);
    return !past.length || Math.max(...past.map((x) => x.zipf)) > e.zipf - 1.5;
  }

  const KEEP = ["letters", "phrase", "unknown", "typo", "tense"];
  const ALLOWED = { past: PAST, adj: ADJ, adv: ADV, noun: NOUN | PLURAL | ING };

  /* ---------- the ruling ---------- */
  // ctx: { tried: Set of keys already refused this round, used: Set of lines already said this game, late: true if time ran out }
  // was: what the player typed, when `raw` is our reading of a misspelling
  function rule(raw, s, ctx, was) {
    ctx = ctx || {};
    const typed = (raw || "").trim().replace(/[.,!?;:"“”]+$/g, "");
    const key = keyOf(typed), word = typed.toLowerCase(), e = look(key), f = sense(s);
    const no = (reason, list, extra) => {
      extra = extra || {};
      // Offer a word that would have worked: the same one in the right shape, or another that is only a slip away (wondered, wandered)
      const shape = e && shapes(key, s.pos).find((w) => w !== key && (f.yes.has(w) || f.maybe.has(w)));
      const fix = extra.fix || shape || (e && reason !== "tense" && reason !== "name" && key.length > 3 && nearest(key, s, 0.9, true)) || (was && nearest(keyOf(was), s, 1, true));
      const suggest = fix ? shown[fix] || fix : "";
      if (fix && e && (!shape || reason === "sense")) list = SAY.near;
      if (ctx.tried && key && ctx.tried.has(key)) { reason = "again"; list = SAY.again; }
      if (ctx.tried && key) ctx.tried.add(key);
      const line = choose(list, key + reason + (ctx.tried ? ctx.tried.size : 0), ctx.used);
      let message = fill(line.replace("{slot}", WS.POS[s.pos].a).replace("{found}", extra.found || "").replace("{fix}", suggest), word);
      if (was && !message.toLowerCase().includes(word)) message = `“${cap(word)}”? ${message}`;
      // `keep` marks near misses worth editing; anything else is cleared so the next word can be typed straight away
      return { ok: false, key, word, typed: was, reason, message, suggest, keep: KEEP.includes(reason) };
    };

    if (!typed) return no("empty", SAY.empty);
    if (!key || /[0-9@#$%^&*_=+<>/\\|~]/.test(typed)) return no("letters", SAY.letters);
    const inSense = f.yes.has(key) ? 2 : f.maybe.has(key) ? 1 : 0;
    if (/\s/.test(typed) && !inSense && !shown[key]) return no("phrase", SAY.phrase);

    if (inSense) return accept(key, s, e ? e.zipf : 1.4, inSense === 1, ctx, was);

    if (!e) {
      const [, root, end] = key.match(/^([a-z]{3,})(like|ish)$/) || [], stem = root && look(root);   // sewer-like, corpse-like, oldish
      if (s.pos === "adj" && stem && stem.bits & (end === "like" ? NOUN : NOUN | ADJ)) {
        if (end === "like") shown[key] = root + "-like";
        return accept(key, s, 1.9, true, ctx);
      }
      const m = meant(key, s);
      if (m && m.sure) return rule(m.word, s, ctx, word);
      if (m) return no("typo", SAY.typo, { fix: m.word });
      if (!/[aeiouy]/.test(key) || /^(asdf|qwer|zxcv|hjkl|dfgh|sdfg|jkl)/.test(key) || /(.)\1\1/.test(key)) return no("mash", SAY.mash);
      return no("unknown", SAY.unknown);
    }
    const b = e.bits;
    if (b === NAME) return no("name", SAY.name);
    if (b === OTHER) return e.zipf > 4.5 ? no("glue", SAY.glue) : no("sense", senseLines(s));

    const participle = b & (ING | PART) || (b & PAST && /ed$/.test(key));
    if (!(b & ALLOWED[s.pos]) && !(s.pos === "adj" && participle)) {
      if (s.pos === "past") {
        if (b & PART) return no("tense", SAY.part);
        if (b & ING) return no("tense", SAY.ing);
        if (b & (BASE | THIRD) && !(b & ADV) && mostlyVerb(key, e)) return no("tense", SAY.base);
      }
      if (s.pos === "adj" && b & ADV && /ly$/.test(key)) return no("pos", SAY.ly);
      if (s.pos === "adv" && b & ADJ && look(key + "ly")) return no("pos", SAY.noly);
      return no("pos", SAY.pos, { found: found(key, b, s.pos) });
    }
    if (s.pos === "adj" && b & COMP) return no("pos", /est$/.test(key) ? SAY.most : SAY.more);
    if (s.pos === "adv" && b & ADJ && !/ly$/.test(key) && look(key + "ly")) return no("pos", SAY.noly);   // "he slow apologized"
    if (f.known) return no("sense", senseLines(s));
    return accept(key, s, e.zipf, false, ctx, was);      // a sentence with no sense list: part of speech is enough
  }
  function senseLines(s) { return s.lines && s.lines.no ? [s.lines.no].concat(SAY.sense) : SAY.sense; }

  function accept(key, s, zipf, stretch, ctx, was) {
    const word = shown[key] || (s.picks || []).concat(Object.keys(s.crowd || {})).find((w) => keyOf(w) === key) || key;
    const points = score(key, s, zipf), tier = WS.tierOf(points);
    const pick = (s.picks || []).some((w) => keyOf(w) === key);
    const own = s.lines && s.lines[Object.keys(s.lines).find((k) => keyOf(k) === key)];
    const c = crowdOf(s).find((x) => keyOf(x.word) === key);
    const line = was ? choose(ctx.late ? FIXED_LATE : tier.n === 5 ? FIXED_BARD : FIXED, key + s.id, ctx.used)
      : ctx.late ? choose(BUZZER, key, ctx.used) : own || choose(stretch && tier.n < 5 ? STRETCH : PRAISE[tier.n], key + s.id, ctx.used);
    return { ok: true, key, word, typed: was, score: points, tier: tier.n, reaction: fill(line, word, was), stretch: !!stretch, pick, crowd: c ? c.pct : 0, zipf };
  }

  WS.judge = {
    load, look, rule, sense, score, curve, keyOf, meant,
    blank: (seed, used) => nice(choose(BLANK, String(seed), used)),
    // An outside judge said yes to a word the built-in one refused. Frequency still sets the score.
    overrule(raw, s, reaction, guess, ctx, was) {
      const key = keyOf(raw), e = look(key);
      const r = accept(key, s, e ? e.zipf : guess || 1.6, false, ctx || {}, was);
      if (reaction && !was) r.reaction = nice(reaction);
      return r;
    },
    nice, cap
  };
})();
