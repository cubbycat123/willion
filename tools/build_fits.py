#!/usr/bin/env python3
"""Decide which words are accepted in each sentence and which category each one belongs to, and write data/fits.js.

  python3 tools/build_fits.py            (needs nothing but Python and the files in this folder)

Which category a word is in:
categories.txt     sorted by hand for each sentence. The place to change a ruling, and to choose the Perfect words
basic_words.txt    simple words. One of these that fits is Basic
rare_words.txt     words few people use. One of these that would fit is Too Niche
better_words.txt   the Perfect word to suggest for a simpler one with nearly the same meaning
Any other word that fits is Strong, and a word that does not fit well is Doesn't Fit. Which score is good enough: see ENOUGH.

How well a word fits (0 to 100, players never see this number):
fit_grades.txt     graded by hand, with a reason for a low grade. Lines that start with a star set the most a word can get anywhere
fit_learned.txt    everything else: worked out from the hand-graded words closest in meaning, never above 79

Which words are accepted at all. Where these disagree, the first one named wins:
sense_by_hand.txt  words read one by one for each sentence: yes, maybe (a stretch) or no. The place to change a ruling
sense_seeds.json   the first words picked for each sentence
sense_adverbs.json adverbs sorted into kinds, each of which fits certain sentences
sense_learned.txt  rare words judged by a classifier that was trained on the rulings above
sense_scores.tsv   sentence id, word, score: how strongly a small language model preferred "yes, that works in this
                   sentence" over "no" (0 is a coin toss). Used only for words the other files leave out
A word that is graded 40 or more or has a category by hand is accepted even if these say no.
A word that fits as badly as NONSENSE or worse is refused, so the player can try another one.
A word that is accepted in one spelling is accepted in the others too, in the same category (favorite, favourite).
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

ORDER = ["perfect", "strong", "basic", "niche", "unfit"]
NONSENSE = 20          # "the raccoon sang out of the bin"
# The score from which a word counts as fitting. Verbs need more, except in "his way through", which takes nearly any verb
ENOUGH = lambda i, pos: 56 if pos == "past" and i != 16 else 46

key = lambda w: re.sub("[^a-z]", "", w.lower())
house = json.load(open(os.path.join(HERE, "extra_words.json"), encoding="utf-8"))
NEVER = {key(w) for w in house["block"] + house["misspelled"]}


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
        found = re.match(r"\* (\d+)(?: ([pfcruh]))?: (.*)", line)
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
    ruled, out, same = sorted_words(seeds), {}, spellings()
    for i, pos in POS.items():
        hi, lo = CUT_BY_ID.get(i, CUT[pos])
        drop = {key(w) for w in DROP | set(DROP_BY_ID.get(i, "").split())} | NEVER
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


def lists(name):
    """{part of speech: keys} from lines of `adj: words`"""
    out = defaultdict(set)
    for line in open(os.path.join(HERE, name), encoding="utf-8"):
        found = re.match(r"(past|adj|adv|noun): (.*)", line)
        if found: out[found[1]].update(map(key, found[2].split()))
    return out


def by_hand():
    """{sentence, or "*" for all of them: {key: (word, category)}} from categories.txt"""
    out = defaultdict(dict)
    for line in open(os.path.join(HERE, "categories.txt"), encoding="utf-8"):
        found = re.match(r"(\d+|\*) (\w+): (.*)", line)
        if not found: continue
        i, category, words = found.groups()
        i = i if i == "*" else int(i)
        assert category in ORDER + ["works"], line
        for w in words.split():
            assert out[i].setdefault(key(w), (w, category))[1] == category, f"{w} is in two categories in sentence {i}"
    return out


def better():
    """{sentence: [(simpler key, stronger word)]} from better_words.txt"""
    out = defaultdict(list)
    for line in open(os.path.join(HERE, "better_words.txt"), encoding="utf-8"):
        found = re.match(r"(\d+) (.*)", line)
        if found: out[int(found[1])] += [tuple(pair.split(">")) for pair in found[2].split()]
    return out


def sort_word(score, reason, simple, rare, enough):
    """The category of a word nobody has sorted by hand, or None if it makes no sense in the sentence."""
    if score <= NONSENSE: return None
    if reason in ("c", "r", "h"): return "unfit"
    if reason == "p": return "basic"
    if reason in ("f", "u"): return "niche" if score > 35 else "unfit"
    if rare: return "niche" if score >= 45 else "unfit"
    return "unfit" if score < enough else "basic" if simple else "strong"


def main():
    words, same = accepted()
    graded, learned, limit, sorted_by_hand = grades("fit_grades.txt"), grades("fit_learned.txt"), ceilings(), by_hand()
    simple, rare, stronger, lines, report = lists("basic_words.txt"), lists("rare_words.txt"), better(), [], []
    # Humourless is no rarer than humorless: a word is simple if any spelling of it is, and rare if all of them are
    any_simple = lambda k, pos: any(o in simple[pos] for o in same.get(plain(k), [k]))
    all_rare = lambda k, pos: all(o in rare[pos] for o in same.get(plain(k), [k]))
    for i, pos in POS.items():
        here, hand, chosen, fit = words[i], graded[i], sorted_by_hand[i], {}
        for k, (w, natural) in here.items():
            if k in limit and (limit[k][1] != "h" or pos == "adv"):
                score = hand[k][1] if k in hand else learned[i][k][1] if k in learned[i] else 62
                hand[k] = (w, min(limit[k][0], score), limit[k][1])
        for k, (w, score, reason) in list(hand.items()):         # the other spellings of a graded word
            for other in same.get(plain(k), ()):
                if other != k and other in here:
                    hand.setdefault(other, (other, score, reason))
        for k, (w, category) in list(chosen.items()):            # and of a word sorted by hand
            for other in same.get(plain(k), ()):
                chosen.setdefault(other, (other, category))
        for k, (w, score, reason) in hand.items():
            if (k in here or score >= 40) and k not in NEVER: fit[k] = (w, score, reason)
        for k, (w, natural) in here.items():
            if k not in fit:
                also = [learned[i][o][1] for o in same.get(plain(k), ()) if o in learned[i] and o not in hand]
                fit[k] = (w, max(also) if also else 62 if natural else 42, None)       # colourless as much as colorless
        for k, (w, ruling) in chosen.items():
            if ruling == "works": fit.setdefault(k, (w, ENOUGH(i, pos), None))
        groups, why = {c: [w for w, category in chosen.values() if category == c] for c in ORDER}, {}
        for k, (w, score, reason) in sorted(fit.items(), key=lambda x: -x[1][1]):
            ruling = chosen[k][1] if k in chosen else None
            if ruling == "works": category = "basic" if any_simple(k, pos) else "strong"
            else: category = ruling or sort_word(score, reason, any_simple(k, pos), all_rare(k, pos), ENOUGH(i, pos))
            if category and ruling in (None, "works"):
                if category != "unfit" and k in sorted_by_hand["*"]: category = sorted_by_hand["*"][k][1]
                groups[category].append(w)
            if category and reason and category != "perfect": why.setdefault(reason, []).append(w)
        for c in ("strong", "basic", "niche", "unfit"):          # best first. Perfect words keep the order of categories.txt
            groups[c].sort(key=lambda w: -fit.get(key(w), (w, 0))[1])
        for g in groups.values():                                # of two spellings, the American one first
            at = {key(w): n for n, w in enumerate(g)}
            for k, n in at.items():
                twin = at.get(plain(k), n)
                if twin > n: g[n], g[twin] = g[twin], g[n]
        for simpler, w in stronger[i]:
            assert w in groups["perfect"], f"better_words.txt: {w} is not a Perfect word in sentence {i}"
            if simpler in groups["perfect"] or not any(simpler in g for g in groups.values()): print(f"better_words.txt: {simpler} needs no stronger word in sentence {i}")
        rows = [f'{c}: "{" ".join(groups[c])}"' for c in ORDER] + [f'better: "{" ".join(">".join(pair) for pair in stronger[i])}"']
        reasons = ", ".join(f'{r}: "{" ".join(ws)}"' for r, ws in sorted(why.items()))
        lines.append(f"{i}: {{\n  " + ",\n  ".join(rows) + f",\n  why: {{ {reasons} }} }}")
        report.append((i, *(len(groups[c]) for c in ORDER)))
    with open(os.path.join(HERE, "../data/fits.js"), "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/build_fits.py: the words each sentence takes, by category, best words first.\n"
                "   why  p too general, f formal, u rarely used, c needs \"a\" or \"an\", r repeats the sentence, h doesn't say how */\nwindow.WS_FITS = {\n")
        f.write(",\n".join(lines) + "\n};\n")
    print("sentence: " + " ".join(ORDER))
    for i, *n in report: print(f"{i:8}: " + " ".join(f"{x:{len(c)}}" for x, c in zip(n, ORDER)))
    print("   total: " + " ".join(f"{sum(r[j + 1] for r in report):{len(c)}}" for j, c in enumerate(ORDER)))


main()
