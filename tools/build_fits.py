#!/usr/bin/env python3
"""Turn hand-picked answers and scored candidates into data/fits.js.

  python3 tools/build_fits.py            (needs nothing but Python and the files in this folder)

Where these disagree, the first one named wins:
sense_by_hand.txt  words read one by one for each sentence: yes, maybe (a stretch) or no. The place to change a ruling
sense_seeds.json   the first words picked for each sentence
sense_adverbs.json adverbs sorted into kinds, each of which fits certain sentences
sense_learned.txt  rare words judged by a classifier that was trained on the rulings above
sense_scores.tsv   sentence id, word, score: how strongly a small language model preferred "yes, that works in this
                   sentence" over "no" (0 is a coin toss). Used only for words the other files leave out
A clear yes is a natural fit; a word near the line is accepted as a stretch, and the judge says so.
A word that is accepted in one spelling is accepted in the others too (favorite, favourite).
"""
import json, os, re
from collections import defaultdict

from spellings import plain

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, "../js/sentences.js"), encoding="utf-8").read()
POS = {int(a): b for a, b in re.findall(r'\{ id: (\d+), pos: "(\w+)"', SRC)}

# natural fit from, accepted as a stretch from. Verbs need more: "the raccoon destroyed out of the bin" reads as a yes to nobody.
CUT = {"past": (2.5, 0.5), "adj": (1.0, -1.0), "adv": (1.0, -0.5), "noun": (1.0, -1.0)}
CUT_BY_ID = {16: (1.5, 0.0), 24: (1.0, -1.5)}

DROP = set("""irish scottish suicidal epileptically spastically legerdemainly prestidigitatorily somersaultingly felinely zombily
escarped scarped ragnarok legged lensed branded""".split())
FLAT = " quick fast wild straight catlike ninja-like undetected unnoticed unseen undercover"     # adjectives, not adverbs
DROP_BY_ID = {4: "choleric" + FLAT, 7: FLAT, 14: "alarmingly" + FLAT, 18: FLAT, 22: FLAT, 25: FLAT,
              12: "undermined severed detonated took fought succeeded", 10: "swatted pulled"}
# hand-picked, but more funny than right: accepted with a raised eyebrow
STRETCH = {2: "disapparated", 3: "smug chilly usual", 5: "wailing shrieking oxygen inertia feeling commotion screaming", 6: "tacked", 7: "haywire",
           8: "epicurean wealthy uncomfortable", 10: "swanned", 13: "shook cooked fried", 15: "wafting", 17: "ooze bathos",
           20: "evicted obtained enjoyed polished savored", 21: "muffled comatose", 23: "fatal", 24: "hush spleen"}

key = lambda w: re.sub("[^a-z]", "", w.lower())


def spellings():
    """{key: every spelling of that word in the dictionary}"""
    text = open(os.path.join(HERE, "../data/lexicon.js"), encoding="utf-8").read()
    lexicon, same, last, i = json.loads(text[text.index("{"):text.rindex("}") + 1]), defaultdict(list), "", 0
    blob, a_name = lexicon["blob"], lexicon["tagChars"][lexicon["combos"].index(2048)]
    while i < len(blob):                   # each entry: new letters, how many to keep from the last word, part of speech, frequency
        j = i
        while blob[j] > "`": j += 1
        last = last[:ord(blob[j]) - 65] + blob[i:j]
        if blob[j + 1] != a_name: same[plain(last)].append(last)
        i = j + 3
    return same


def rulings(name, out):
    """Add a file of `ID yes|maybe|no: words` lines to {sentence: {key: (word, verdict)}}. Later rulings replace earlier ones."""
    for line in open(os.path.join(HERE, name), encoding="utf-8"):
        found = re.match(r"(\d+) (yes|maybe|no):(.*)", line)
        if found:
            i, verdict, words = found.groups()
            here = out.setdefault(int(i), {})
            for w in words.split():        # keep the spelling already there, which may have a hyphen
                here[key(w)] = (here.get(key(w), (w,))[0], verdict)
    return out


def sorted_words(seeds):
    """Every ruling except the scores, weakest source first, so sense_by_hand.txt has the last word."""
    out = rulings("sense_learned.txt", {})
    for kind in json.load(open(os.path.join(HERE, "sense_adverbs.json"), encoding="utf-8"))["kinds"].values():
        for verdict in ("yes", "maybe"):
            for i in kind[verdict]:
                out.setdefault(i, {}).update({key(w): (w, verdict) for w in kind["words"].split()})
    for i, words in seeds.items():
        stretch = set(map(key, STRETCH.get(i, "").split()))
        out.setdefault(i, {}).update({key(w): (w, "maybe" if key(w) in stretch else "yes") for w in words})
    return rulings("sense_by_hand.txt", out)


def main():
    seeds = {int(k): v.split() for k, v in json.load(open(os.path.join(HERE, "sense_seeds.json"))).items()}
    scored = {i: {} for i in POS}
    for line in open(os.path.join(HERE, "sense_scores.tsv"), encoding="utf-8"):
        i, w, d = line.rstrip("\n").split("\t")
        scored[int(i)][w] = float(d)
    blocked = {key(w) for w in json.load(open(os.path.join(HERE, "extra_words.json"))).get("block", [])}
    ruled, out, report, same = sorted_words(seeds), {}, [], spellings()
    for i, pos in POS.items():
        if not seeds.get(i) and not scored[i]:
            continue                       # no list: the judge then accepts any word with the right part of speech
        hi, lo = CUT_BY_ID.get(i, CUT[pos])
        drop = {key(w) for w in DROP | set(DROP_BY_ID.get(i, "").split())} | blocked
        yes, maybe, here = {}, {}, ruled.get(i, {})
        for k, (w, verdict) in here.items():
            if verdict != "no" and k not in drop:
                (yes if verdict == "yes" else maybe)[k] = w
        for w, d in scored[i].items():
            k = key(w)
            if k in drop or k in here:
                continue
            if d >= hi:
                yes[k] = w
            elif d >= lo:
                maybe[k] = w
        for words in (yes, maybe):
            for k in list(words):
                for other in same.get(plain(k), ()):
                    if other not in yes and other not in maybe and other not in drop and here.get(other, "  ")[1] != "no":
                        words[other] = other
        out[i] = (sorted(yes.values()), sorted(maybe.values()))
        report.append(f"{i}:{len(yes)}+{len(maybe)}")
    with open(os.path.join(HERE, "../data/fits.js"), "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/build_fits.py. Which words make sense in which sentence:\n   yes = natural fit, maybe = a stretch the judge will allow. */\nwindow.WS_FITS = {\n")
        f.write(",\n".join(f'{i}: {{ yes: "{" ".join(y)}",\n  maybe: "{" ".join(m)}" }}' for i, (y, m) in out.items()))
        f.write("\n};\n")
    print(" ".join(report), "| total", sum(len(y) + len(m) for y, m in out.values()))


main()
