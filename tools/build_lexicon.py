#!/usr/bin/env python3
"""Build data/lexicon.js: every word the built-in judge knows, with its parts of
speech and how often it turns up in English.

    python tools/build_lexicon.py SOURCES_DIR data/lexicon.js [work.json]

SOURCES_DIR holds the raw inputs (see README, "Rebuild the word data"):
    wn/wordnet31/      WordNet 3.1 dictionary files
    cmu/cmudict/       CMU Pronouncing Dictionary (for "a" versus "an")
    npm/node_modules/  wordlist-english (SCOWL), naughty-words, cuss
Python packages: wordfreq (frequency), lemminflect (inflections).
"""
import csv, gzip, json, os, re, sys
from collections import defaultdict

import lemminflect
from lemminflect import getInflection
from wordfreq import zipf_frequency, top_n_list

from spellings import plain

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = sys.argv[1], sys.argv[2]
WORK = sys.argv[3] if len(sys.argv) > 3 else None

extra = json.load(open(os.path.join(HERE, "extra_words.json")))

# One bit per thing a word can be. js/judge.js reads the same table.
ADJ, ADV, PAST, PPART, BASE, THIRD, ING, NOUN, PLURAL, COMP, OTHER, NAME, AN = (1 << i for i in range(13))
WORD = re.compile(r"^[a-z]{2,22}$")

tags = defaultdict(int)          # word -> bits
def add(word, bit):
    word = word.lower()
    if WORD.match(word):
        tags[word] |= bit

# ---------------------------------------------------------------- WordNet
wn = os.path.join(SRC, "wn/wordnet31")
lower, upper = defaultdict(set), defaultdict(set)     # pos -> lemmas by letter case
for pos in ("noun", "verb", "adj", "adv"):
    for line in open(os.path.join(wn, f"data.{pos}"), encoding="latin-1"):
        if line.startswith("  "):
            continue
        f = line.split()
        for i in range(int(f[3], 16)):
            w = re.sub(r"\((a|p|ip)\)$", "", f[4 + 2 * i])
            (lower if w == w.lower() else upper)[pos].add(w)

sense_count = defaultdict(lambda: defaultdict(int))   # word -> pos -> tagged uses
for line in open(os.path.join(wn, "index.sense"), encoding="latin-1"):
    key, _, _, n = line.split()
    lemma, rest = key.split("%")
    sense_count[lemma][{"1": "n", "2": "v", "3": "a", "4": "r", "5": "a"}[rest[0]]] += int(n)

# ---------------------------------------------------------------- SPECIALIST inflections
res = os.path.join(os.path.dirname(lemminflect.__file__), "resources")
verbs, nouns, adjs = {}, {}, {}
with gzip.open(os.path.join(res, "infl_lu.csv.gz"), "rt", encoding="utf-8") as fh:
    for row in csv.reader(fh):
        if len(row) < 3:
            continue
        lemma, pos, forms = row[0], row[1], row[2:]
        if pos == "verb":
            verbs[lemma] = [x.split("/") if x else [] for x in (forms + [""] * 4)[:4]]
        elif pos == "noun":
            nouns[lemma] = forms[0].split("/") if forms and forms[0] else []
        elif pos == "adj":
            adjs[lemma] = [x for f in forms for x in f.split("/") if x]

for lemma in lower["verb"]:
    if WORD.match(lemma) and lemma not in verbs:
        verbs[lemma] = [list(getInflection(lemma, t)) for t in ("VBD", "VBN", "VBG", "VBZ")]
for lemma, (past, part, ing, third) in verbs.items():
    if lemma != lemma.lower():
        continue
    add(lemma, BASE)
    for w in past: add(w, PAST)
    for w in part or past: add(w, PPART)
    for w in ing: add(w, ING)
    for w in third: add(w, THIRD)

for lemma in lower["noun"]:
    if WORD.match(lemma) and lemma not in nouns:
        nouns[lemma] = list(getInflection(lemma, "NNS"))
for lemma, plural in nouns.items():
    if lemma != lemma.lower():
        continue
    add(lemma, NOUN)
    for w in plural:
        if w != lemma: add(w, PLURAL)

for lemma in lower["adj"] | {a for a in adjs if a == a.lower()}:
    add(lemma, ADJ)
    for w in adjs.get(lemma, []): add(w, ADJ | COMP)
for lemma in lower["adv"]:
    add(lemma, ADV)
with gzip.open(os.path.join(res, "lemma_lu.csv.gz"), "rt", encoding="utf-8") as fh:
    names_sp = set()
    for row in csv.reader(fh):
        if len(row) < 3: continue
        form, pos = row[0], row[1]
        if form != form.lower():
            names_sp.add(form.lower()); continue
        if pos == "adv": add(form, ADV)
        elif pos == "adj": add(form, ADJ)

# ---------------------------------------------------------------- SCOWL: is it a real word at all?
scowl = {}
sd = os.path.join(SRC, "npm/node_modules/wordlist-english")
for size in (70, 60, 55, 50, 40, 35, 20, 10):
    for region in ("english", "american", "british", "canadian", "australian"):
        for w in json.load(open(os.path.join(sd, f"{region}-words-{size}.json"))):
            if w == w.lower(): scowl[w] = size

# -ly adverbs and -ness nouns that the dictionaries leave out
for w in list(scowl):
    if w not in tags or not tags[w] & ADV:
        if w.endswith("ly") and len(w) > 5:
            stems = (w[:-2], w[:-3] + "y" if w.endswith("ily") else "", w[:-1] + "e", w[:-2] + "l", re.sub("ally$", "", w))
            if any(s and tags.get(s, 0) & (ADJ | ING | PPART) for s in stems): add(w, ADV)
    if w not in tags and w.endswith("ness"): add(w, NOUN)
def a_verb(w):
    """contextualize, screenshot: there is an -ing form and an -ed form too"""
    ing, ed = {w + "ing", re.sub("e$", "", w) + "ing", w + w[-1] + "ing"}, {w + "ed", w + "d", re.sub("y$", "ied", w), w + w[-1] + "ed"}
    return len(w) > 3 and w in scowl and w not in extra["names"] and any(x in scowl for x in ing - {w}) and any(x in scowl for x in ed - {w})
def guess(w):
    """Real words that no source gives a part of speech for: go by the ending."""
    T = lambda s: tags.get(s, 0)
    if w in extra["names"]: return OTHER
    if a_verb(w): return BASE
    if w.endswith("s") and a_verb(w[:-3] + "y" if w.endswith("ies") else w[:-1]): return THIRD
    if w.endswith("ed") and (w[:-2] in scowl or w[:-1] in scowl or w[-3:-2] == w[-4:-3] or re.match("(un|re|de|mis|over|out)", w)): return PAST | ADJ
    if w.endswith("ing"): return ING
    if w.endswith("ness") or re.search("(ity|ment|ion|ism|ship|hood|ability|ance|ence)$", w): return NOUN
    if re.search("(able|ible|ful|less|ous|ish|ic|ical|ive|like|some|proof|worthy)$", w): return ADJ
    if w.endswith("er") and T(w[:-2]) & ADJ or w.endswith("est") and T(w[:-3]) & ADJ: return ADJ | COMP
    if w.endswith("ier") and T(w[:-3] + "y") & ADJ or w.endswith("iest") and T(w[:-4] + "y") & ADJ: return ADJ | COMP
    if w.endswith("s") and (T(w[:-1]) & NOUN or w[:-1] in scowl or T(w[:-2]) & NOUN): return PLURAL
    if re.match("(un|non|anti|sub|super|ultra|hyper|over|under|pre|post)", w) and T(re.sub("^(un|non|anti|sub|super|ultra|hyper|over|under|pre|post)", "", w)): return T(re.sub("^(un|non|anti|sub|super|ultra|hyper|over|under|pre|post)", "", w))
    if w.endswith("y"): return ADJ
    return OTHER
for w in list(scowl):
    if WORD.match(w) and w not in tags: add(w, guess(w))

# ---------------------------------------------------------------- function words: grammar's glue
GLUE = """the a an and or but nor so yet for of to in on at by with from into onto upon over under about above below
between through during before after against among around behind beside besides beyond despite except inside outside near
off out per since than till toward towards underneath until unto up via within without i me my mine myself you your yours
yourself he him his himself she her hers herself it its itself we us our ours ourselves they them their theirs themselves
who whom whose which what that this these those if unless although though because while whereas whether as is am are was
were be been being do does did done has have had having can could shall should will would may might must ought not no yes
each every either neither both some any all such own same few many much more most less least several another other
gonna wanna gotta hello hey oh wow ouch hmm um uh""".split()
for w in GLUE: tags[w] |= OTHER
only_glue = set("""the a an and or but nor of to at by with from into onto upon per than till unto via i me my mine myself you your
yours yourself he him his himself she her hers herself it its itself we us our ours ourselves they them their theirs
themselves who whom whose which what that this these those if unless although because while whereas whether as is am are was
were be been being do does did done has have had having can could shall should will would may might must ought not no yes each every
either neither some any such another other gonna wanna gotta hello hey oh wow ouch hmm um uh for""".split())
for w in only_glue: tags[w] = OTHER

# ---------------------------------------------------------------- house additions
BITS = {"adj": ADJ, "adv": ADV, "past": PAST | PPART, "noun": NOUN, "plural": PLURAL}
manual_zipf, display = {}, {}
for kind, words in extra["add"].items():
    for w, z in words.items():
        key = re.sub(r"[^a-z]", "", w.lower())
        if kind != "verb": forms = {key: BITS[kind]}
        else:                                # regular ones only: reframe, reframes, reframed, reframing. Also the British spelling
            forms = {}
            for v in {key, re.sub("ize$", "ise", key)}:
                stem = v[:-1] if v[-1] in "ey" else v
                y = v[-1] == "y"
                forms |= {v: BASE, stem + "ies" if y else v + "s": THIRD, stem + ("ied" if y else "ed"): PAST | PPART, v + "ing" if y else stem + "ing": ING}
        for form, bits in forms.items(): tags[form] |= bits; manual_zipf[form] = z
        if key != w: display[key] = w
for w, fix in extra["retag"].items():
    tags[w] = sum(BITS.get(k) or {"base": BASE, "ing": ING, "third": THIRD, "part": PPART, "comp": COMP, "other": OTHER}[k] for k in fix.split())

# ---------------------------------------------------------------- never ship these
nd = os.path.join(SRC, "npm/node_modules")
blocked = {w.lower() for w in json.load(open(f"{nd}/naughty-words/en.json"))}
cuss = open(f"{nd}/cuss/index.js").read()
blocked |= {m[0] for m in re.findall(r"['\"]?([a-z][a-z' -]*)['\"]?:\s*([012])", cuss) if m[1] == "2"}
blocked = {re.sub(r"[^a-z]", "", w) for w in blocked} | set(extra["block"])
HARD = re.compile(r"^(mother|bull|horse|dip|bat|ape)?(fuck|shit)|^(cunt|nigg(?!l)|fagg|fags?$|kike|gook|jigaboo|wetback|towelhead|raghead|retard|bitch|whore|slut|jizz|wank|twat|cums?$|cumm|dildo|blowjob|handjob|rapist|molest|pedo|paedo)")
blocked -= set(extra["unblock"])
blocked |= {w for w in tags if HARD.match(w)}

# ---------------------------------------------------------------- frequency, then keep or drop
def base_adjective(w):
    """tiredly -> tired, happily -> happy, coldness -> cold"""
    if w.endswith("ly"): stems = (w[:-2], w[:-3] + "y" if w.endswith("ily") else "", w[:-1] + "e", w[:-2] + "l", re.sub("ally$", "", w))
    elif w.endswith("ness"): stems = (w[:-4], w[:-5] + "y" if w.endswith("iness") else "")
    else: return None
    found = [s for s in stems if s and tags.get(s, 0) & (ADJ | ING | PPART | PAST)]
    return max(found, key=lambda s: zipf_frequency(s, "en")) if found else None

def zipf(w):
    if w in manual_zipf: return manual_zipf[w]
    z = zipf_frequency(w, "en")
    # "Tiredly" is rare in print but nobody would call it a rare word. Adverbs and -ness nouns
    # are therefore judged halfway between their own frequency and that of the adjective inside them.
    if len(w) > 5 and tags[w] & (ADV if w.endswith("ly") else NOUN):
        base = base_adjective(w)
        if base: z = max(z, 0.5 * max(z, 0.9) + 0.5 * (zipf_frequency(base, "en") - 0.9))
    return round(z, 2)

keep = {}
for w, t in tags.items():
    if w in blocked or w in extra["misspelled"]: continue      # source lists have a few typos of their own
    z = zipf(w)
    size = scowl.get(w)
    if (size and (z or size <= 60 or t & (ADJ | ADV | PAST | NOUN))) or w in manual_zipf or w in extra["retag"] or z >= 1.0 and not (len(w) < 4 and z < 3.5):
        keep[w] = [t, z]
    elif t & (ADJ | ADV | PAST) and len(w) > 3:      # rare but documented: exactly what this game rewards
        keep[w] = [t, 0]

# two spellings of a word are equally rare: "surprizing" is no more of a find than "surprising"
same = defaultdict(list)
for w in keep: same[plain(w)].append(w)
for group in same.values():
    for w in group: keep[w][1] = max(keep[v][1] for v in group)

# proper nouns, so "Kevin" gets a better answer than "never heard of it"
cap = {x.lower() for p in upper for x in upper[p]} | names_sp
for w in cap | {n.lower() for n in extra["names"]}:
    unsorted = w not in keep or keep[w][0] == OTHER and w in extra["names"]      # some lists give "French" in lower case
    if WORD.match(w) and unsorted and w not in blocked and w not in extra["misspelled"] and (zipf(w) >= 2.4 or w in extra["names"]):
        keep[w] = [NAME, zipf(w)]

# ---------------------------------------------------------------- a or an? (only where spelling misleads)
vowel = {}
for line in open(os.path.join(SRC, "cmu/cmudict/cmudict"), encoding="latin-1"):
    f = line.split()
    if len(f) > 2 and f[1] == "1": vowel[f[0].lower()] = f[2][:2] in {"AA","AE","AH","AO","AW","AY","EH","ER","EY","IH","IY","OW","OY","UH","UW"}
odd_an = sorted(w for w, (t, z) in keep.items() if t & (ADJ | ING | PPART) and w in vowel and vowel[w] != (w[0] in "aeiou"))

# ---------------------------------------------------------------- swear words
# They are not in the dictionary, and the judge must know them, or it would take them for misspellings of something innocent.
# Only their hashes are shipped. The hash is the one in js/judge.js (FNV-1a), in base 36.
def hashed(w):
    h = 2166136261
    for c in w: h = (h ^ ord(c)) * 16777619 & 0xFFFFFFFF
    out = ""
    while h: h, d = divmod(h, 36); out = "0123456789abcdefghijklmnopqrstuvwxyz"[d] + out
    return out
rude = sorted(hashed(w) for w in blocked if WORD.match(w) and len(w) > 2 and w not in keep)

# ---------------------------------------------------------------- write it
for v in keep.values():          # fewer distinct combinations: drop bits that change no ruling
    if v[0] & PAST: v[0] &= ~PPART
    if v[0] & ~(OTHER | NAME): v[0] &= ~(OTHER | NAME)
def q(z):  # frequency in tenths, 0..60
    return max(0, min(60, round((z - 0.9) * 10))) if z else 0
combos = sorted({t for t, _ in keep.values()}, key=lambda t: -sum(1 for v in keep.values() if v[0] == t))
C = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+,-./:;<=>?@[]^_{|}~"
Z = C[:61]
assert len(combos) <= len(C), len(combos)
idx = {t: C[i] for i, t in enumerate(combos)}
prev, buf = "", []
for w in sorted(keep):
    n = 0
    while n < min(len(prev), len(w), 25) and prev[n] == w[n]: n += 1
    buf.append(w[n:] + chr(65 + n) + idx[keep[w][0]] + Z[q(keep[w][1])])
    prev = w
blob = "".join(buf)
with open(OUT, "w") as fh:
    fh.write("// Generated by tools/build_lexicon.py. Do not edit by hand.\n"
             "// Frequencies derive from wordfreq (CC BY-SA 4.0); see CREDITS.md.\n"
             "window.WS_LEXICON = " + json.dumps({"combos": combos, "zipfChars": Z, "tagChars": C, "display": display, "rude": " ".join(rude), "count": len(keep), "blob": blob}, separators=(",", ":")) + ";\n")
print(f"{len(keep)} words, {len(combos)} tag combinations, {os.path.getsize(OUT)/1024:.0f} KB, gzip {len(gzip.compress(open(OUT,'rb').read(), 9))/1024:.0f} KB")
for name, bit in (("adj", ADJ), ("adv", ADV), ("past", PAST), ("part", PPART), ("ing", ING), ("noun", NOUN), ("plural", PLURAL), ("name", NAME), ("other", OTHER)):
    print(f"  {name:7}{sum(1 for t, _ in keep.values() if t & bit)}")
print(f"  {'rude':7}{len(rude)}")
print("a/an exceptions by sound:", len(odd_an), " ".join(odd_an[:400]))
if WORK:
    json.dump({"keep": keep, "senses": {w: dict(c) for w, c in sense_count.items() if w in keep}}, open(WORK, "w"))
