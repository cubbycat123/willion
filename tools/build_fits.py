#!/usr/bin/env python3
"""Decide which words are accepted in each sentence and how well each one fits, and write data/fits.js.

  python3 tools/build_fits.py            (needs nothing but Python and the files in this folder)

How well a word fits (0 to 100, this is the score a player gets):
fit_grades.txt     graded by hand, with the reason for a lower score. The place to change a score.
                   Lines that start with a star set the most a word can score anywhere
fit_learned.txt    everything else: worked out from the hand-graded words closest in meaning, never above 79

Which words are accepted at all. Where these disagree, the first one named wins:
sense_by_hand.txt  words read one by one for each sentence: yes, maybe (a stretch) or no. The place to change a ruling
sense_seeds.json   the first words picked for each sentence
sense_adverbs.json adverbs sorted into kinds, each of which fits certain sentences
sense_learned.txt  rare words judged by a classifier that was trained on the rulings above
sense_scores.tsv   sentence id, word, score: how strongly a small language model preferred "yes, that works in this
                   sentence" over "no" (0 is a coin toss). Used only for words the other files leave out
A word graded 40 or more by hand is accepted even if these say no.
A word that is accepted in one spelling is accepted in the others too, with the same score (favorite, favourite).
"""
import json, os, re
from collections import defaultdict

from spellings import dictionary, plain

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
    same = defaultdict(list)
    for w, a_name, _ in dictionary():
        if not a_name: same[plain(w)].append(w)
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


def ceilings():
    """{key: (highest score, reason)}: the lines that start with a star, for every sentence that takes the word."""
    out = {}
    for line in open(os.path.join(HERE, "fit_grades.txt"), encoding="utf-8"):
        found = re.match(r"\* (\d+)(?: ([pfcru]))?: (.*)", line)
        if found: out.update((key(w), (int(found[1]), found[2])) for w in found[3].split())
    return out


def grades(name):
    """{sentence: {key: (word, score, reason)}} in the order of the file, best words first."""
    out = {i: {} for i in POS}
    for line in open(os.path.join(HERE, name), encoding="utf-8"):
        found = re.match(r"(\d+) (\d+)(?: ([pfcru]))?: (.*)", line)
        if found:
            i, score, why, words = found.groups()
            for w in words.split():
                out[int(i)].setdefault(key(w), (w, int(score), why))
    return out


def accepted():
    """{sentence: {key: (word, is it a natural fit)}}"""
    seeds = {int(k): v.split() for k, v in json.load(open(os.path.join(HERE, "sense_seeds.json"))).items()}
    scored = {i: {} for i in POS}
    for line in open(os.path.join(HERE, "sense_scores.tsv"), encoding="utf-8"):
        i, w, d = line.rstrip("\n").split("\t")
        scored[int(i)][w] = float(d)
    blocked = {key(w) for w in json.load(open(os.path.join(HERE, "extra_words.json"))).get("block", [])}
    ruled, out, same = sorted_words(seeds), {}, spellings()
    for i, pos in POS.items():
        hi, lo = CUT_BY_ID.get(i, CUT[pos])
        drop = {key(w) for w in DROP | set(DROP_BY_ID.get(i, "").split())} | blocked
        words, here = {}, ruled.get(i, {})
        for k, (w, verdict) in here.items():
            if verdict != "no" and k not in drop:
                words[k] = (w, verdict == "yes")
        for w, d in scored[i].items():
            if key(w) not in drop and key(w) not in here and d >= lo:
                words[key(w)] = (w, d >= hi)
        for k, (w, natural) in list(words.items()):
            for other in same.get(plain(k), ()):
                if other not in words and other not in drop and here.get(other, "  ")[1] != "no":
                    words[other] = (other, natural)
        out[i] = words
    return out, same


def main():
    words, same = accepted()
    byhand, learned, limit, lines, report = grades("fit_grades.txt"), grades("fit_learned.txt"), ceilings(), [], []
    for i in POS:
        here, hand, groups, why = words[i], byhand[i], {}, {}
        for k in here:
            if k in limit:
                score = hand[k][1] if k in hand else learned[i][k][1] if k in learned[i] else 62
                hand[k] = (here[k][0], min(limit[k][0], score), limit[k][1])
        for k, (w, score, reason) in list(hand.items()):         # the other spellings of a graded word
            for other in same.get(plain(k), ()):
                if other != k and other in here:
                    hand.setdefault(other, (other, score, reason))
        for k, (w, score, reason) in hand.items():
            if k in here or score >= 40:
                groups.setdefault(score, []).append(w)
                if reason: why.setdefault(reason, []).append(w)
        for k, (w, natural) in sorted(here.items()):
            if k not in hand:
                also = [learned[i][o][1] for o in same.get(plain(k), ()) if o in learned[i] and o not in hand]
                score = max(also) if also else 62 if natural else 42        # colourless as much as colorless
                groups.setdefault(score, []).append(w)
        rows = [f'{n}: "{" ".join(groups[n])}"' for n in sorted(groups, reverse=True)]
        reasons = ", ".join(f'{r}: "{" ".join(ws)}"' for r, ws in why.items())
        lines.append(f'{i}: {{ why: {{ {reasons} }},\n  ' + ",\n  ".join(rows) + " }")
        report.append(f"{i}:{sum(map(len, groups.values()))}")
    with open(os.path.join(HERE, "../data/fits.js"), "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/build_fits.py. How well each word fits each sentence, from 0 to 100, best words first.\n"
                "   why  p too general, f formal, u rarely used, c needs \"a\" or \"an\", r repeats the sentence */\nwindow.WS_FITS = {\n")
        f.write(",\n".join(lines) + "\n};\n")
    print(" ".join(report), "| total", sum(int(r.split(":")[1]) for r in report))


main()
