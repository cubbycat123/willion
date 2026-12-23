#!/usr/bin/env python3
"""Decide which words each blank takes, in which category, and what they mean. Writes data/fits.js and data/meanings.js.

  python3 tools/build_words.py            (needs nothing but Python and the files in this folder)

words/verbs.txt, adjectives.txt, adverbs.txt and nouns.txt are written by hand and have a section for every sentence:

  [102]                    the id of the sentence in js/sentences.js. Any other name is a group of words that sentences can use
  take: says-that          start with the words of a group, in the categories they have there
  perfect: bleak tedious   100 points. The first nine are shown as examples, so the best ones to learn come first
  strong, basic, niche, unfit: the other categories (Doesn't Fit is "unfit")
  fits: long gloomy @sad   words that fit, sorted by themselves: Basic if they are in basic_words.txt, Too Niche if they are in
                           rare_words.txt, else Strong. @sad stands for all the words of a group
  no: happy                never accepted. Only needed for words that a group would bring in, and for a reason (see below)
  better: gloomy>bleak     the Perfect word to suggest for another word. closest.txt has more of them, worked out from the meanings

Where a word is named twice, the sentence's own lines count more than its groups, and a category counts more than "fits".
A word that is in no list is refused, and the player can try another one.

A letter or a word after the category gives the reason, and the judge has a line for each:
  basic p    too general                    no next     can't stand before the next word ("describes that")
  niche f    formal                         no who      needs a person after it ("tells us")
  unfit c    needs "a" or "an"              no person   only people do this, and here a thing does it
  unfit a    can't have "a" or "an"         no to       needs a small word, given after a hyphen ("laugh-at")
  unfit r    repeats the sentence

words/families.txt lists words that belong together (irony ironic ironically), so that the judge can offer the right form of a word.

words/meanings.txt explains the words in simple English: "word: meaning", "adj word: meaning" for one part of speech (also verb,
adv and noun), "102,301 word: meaning" for the sense it has in those sentences. The meaning of a verb starts with "shows", "makes"
and so on. Other verbs in it have a star: "breaks or damages*". Every form of a verb gets the same meaning, and so does the plural
of a noun.

Verbs are in their plain form everywhere. Spellings like "realise" and "colour" are added by themselves.
"""
import json, os, re, sys
from collections import defaultdict

from spellings import dictionary, plain

HERE = os.path.dirname(os.path.abspath(__file__))
read = lambda name: open(os.path.join(HERE, name), encoding="utf-8").read()
key = lambda w: re.sub("[^a-z]", "", w.lower())
SENTENCES = dict(re.findall(r'\{ id: (\d+), pos: "(\w+)"', read("../js/sentences.js")))
CROWD = {i: re.findall(r"([\w-]+)\W?: \d+", row) for i, row in re.findall(r"\{ id: (\d+), pos.*?crowd: \{ (.*?) \}", read("../js/sentences.js"), re.S)}
ORDER = ["perfect", "strong", "basic", "niche", "unfit"]
REFUSED = {"": "no", "next": "next", "who": "who", "person": "person", "to": "small"}
problems = []


def third(verb):
    """show -> shows, carry -> carries, express -> expresses"""
    if verb in ("be", "have"): return {"be": "is", "have": "has"}[verb]
    if re.search(r"(s|x|z|ch|sh|o)$", verb): return verb + "es"
    return verb[:-1] + "ies" if re.search(r"[^aeiou]y$", verb) else verb + "s"


def first(verb):
    """The other way round, for the first word of a meaning"""
    if verb in ("is", "has", "does", "goes"): return {"is": "be", "has": "have", "does": "do", "goes": "go"}[verb]
    if verb.endswith("ies") and len(verb) > 4: return verb[:-3] + "y"
    return verb[:-2] if re.search(r"(ss|x|zz|ch|sh|ho)es$", verb) else verb[:-1]


def sections():
    """{name: [(category, reason, [words])]} from the four files"""
    out, here = {}, None
    for name in ("verbs", "adjectives", "adverbs", "nouns"):
        for n, line in enumerate(read(f"words/{name}.txt").split("\n"), 1):
            title, row = re.match(r"\[([\w-]+)\]$", line), re.match(r"(\w+)(?: (\w+))?: (.+)", line)
            if title:
                if title[1] in out: problems.append(f"{name}.txt has two sections [{title[1]}]")
                here = out[title[1]] = []
            elif row and row[1] in ORDER + ["fits", "no", "take", "better"]: here.append((row[1], row[2] or "", row[3].split()))
            elif line and line[0] != "#": problems.append(f"{name}.txt line {n}: can't read {line[:60]!r}")
    return out


def sort_out(rows, groups, title):
    """{key: (word, category, reason)} for one section. Order: groups that are taken, @groups, "fits", then the categories"""
    level, used = [{}, {}, {}, {}], set()
    for category, reason, words in rows:
        for w in words:
            if category == "take" or w[0] == "@":
                name = w.lstrip("@")
                used.add(name)
                if name not in groups: problems.append(f"[{title}] there is no group {name}"); continue
                inside = sort_out(groups[name], groups, name)[0]
                if category == "take": level[0].update(inside)
                else: level[1].update({k: (x, category, reason) for k, (x, _, _) in inside.items()})
            elif category != "better":
                small = ""
                if reason == "to": w, small = w.rsplit("-", 1)
                at, k = level[2 if category == "fits" else 3], key(w)
                if k in at and at[k][1:] != (category, reason): problems.append(f"[{title}] {w} is both {at[k][1]} and {category}")
                at[k] = (w, category, small or reason)
                if reason == "to": at[k] = (w, "small", small)
    found = {}
    for at in level: found.update({k: v for k, v in at.items()})
    order = {k: n for n, k in enumerate(k for at in reversed(level) for k in at)}
    return dict(sorted(found.items(), key=lambda x: order[x[0]])), used


def simple_and_rare():
    out = {}
    for name in ("basic", "rare"):
        out[name] = defaultdict(set)
        for line in read(name + "_words.txt").split("\n"):
            found = re.match(r"(verb|adj|adv|noun): (.*)", line)
            if found: out[name][found[1]].update(map(key, found[2].split()))
    return out["basic"], out["rare"]


def meanings():
    out = {}
    for line in read("words/meanings.txt").split("\n"):
        found = re.match(r"(?:([\d,]+|verb|adj|adv|noun) )?([a-z-]+): (.*)", line)
        if found:
            for where in (found[1] or "*").split(","):
                if out.setdefault((where, plain(key(found[2]))), found[3].strip()) != found[3].strip(): problems.append(f"meanings.txt: two meanings for {where} {found[2]}")
        elif line and line[0] != "#": problems.append(f"meanings.txt: can't read {line!r}")
    return out


def main():
    house = json.loads(read("extra_words.json"))
    never = {key(w) for w in house["block"] + house["misspelled"]}
    same, frequency = defaultdict(list), {}
    for w, a_name, zipf in dictionary():
        frequency[w] = zipf
        if not a_name: same[plain(w)].append(w)
    everything, (simple, rare), explained = sections(), simple_and_rare(), meanings()
    groups = {k: v for k, v in everything.items() if not k.isdigit()}
    closest = defaultdict(dict)
    if os.path.exists(os.path.join(HERE, "words/closest.txt")):
        for line in read("words/closest.txt").split("\n"):
            found = re.match(r"(\d+) ([\w-]+): (.*)", line)
            if found: closest[found[1]].update((key(w), found[2]) for w in found[3].split())
    entries, shown, used, seen, dump = [], defaultdict(dict), set(), set(), {}
    for i, pos in SENTENCES.items():
        if i not in everything: problems.append(f"[{i}] is missing"); continue
        words, taken = sort_out(everything[i], groups, i)
        used |= taken
        kind, form = "verb" if pos == "base" else pos, third if pos == "verb" else lambda w: w
        spelled = lambda k: same.get(plain(k), [k])
        named = {k for k, x in words.items() if x[1] == "basic"}
        for k, (w, category, reason) in words.items():       # a word is simple if any spelling of it is, and rare if all of them are
            if category == "fits": words[k] = (w, "basic" if any(key(o) in simple[kind] for o in spelled(k)) else "niche" if all(key(o) in rare[kind] for o in spelled(k)) else "strong", reason)
        lists, why, refused, home = {c: [] for c in ORDER}, defaultdict(list), defaultdict(list), {}
        for k, (w, category, reason) in words.items():
            w = form(w)
            if key(w) in never: problems.append(f"[{i}] {w} is on the list of blocked words"); continue
            if category in lists:
                lists[category].append(w); home[key(w)] = category
                if reason: why[reason].append(w)
            else:
                refused[category if category == "small" else REFUSED[reason]].append(w + (":" + reason if category == "small" else ""))
        turned_down = {key(w.split(":")[0]) for ws in refused.values() for w in ws}
        for c in ORDER:                                      # the other spellings, after everything else
            for w in list(lists[c]):
                for other in same.get(plain(key(w)), ()):
                    if other not in home and other not in turned_down and other not in never:
                        lists[c].append(other); home[other] = c
                        for r in why: r and w in why[r] and why[r].append(other)
        # Examples come from the start of a list, so words with a reason go last. The most natural simple words are the ones that
        # players think of first, and then the ones in "fits"
        odd = {w for ws in why.values() for w in ws}
        for ws in lists.values(): ws.sort(key=odd.__contains__)
        crowd = [key(w) for w in CROWD[i]]
        lists["basic"].sort(key=lambda w: (w in odd, crowd.index(key(w)) if key(w) in crowd else 99, plain(first(key(w)) if pos == "verb" else key(w)) in named))
        # A stronger word that means nearly the same. A pair written by hand counts more than closest.txt
        pairs = {k: form(b) for k, b in closest[i].items()} if pos != "verb" else {key(third(k)): form(b) for k, b in closest[i].items()}
        for category, _, ws in everything[i]:
            if category == "better": pairs.update((key(form(a)), form(b)) for a, b in (p.split(">") for p in ws))
        stronger = defaultdict(list)
        for k, b in pairs.items():
            if home.get(key(b)) != "perfect": problems.append(f"[{i}] {k}>{b}: {b} is not Perfect")
            elif home.get(k) == "perfect" or k not in home: problems.append(f"[{i}] {k}>{b}: {k} needs no stronger word")
            else: stronger[b].append(k)
        rows = [f'{c}: "{" ".join(lists[c])}"' for c in ORDER]
        if stronger: rows.append(f'better: "{" ".join(b + "<" + ",".join(ks) for b, ks in stronger.items())}"')
        if why: rows.append("why: { " + ", ".join(f'{r}: "{" ".join(ws)}"' for r, ws in sorted(why.items())) + " }")
        rows += [f'{r}: "{" ".join(ws)}"' for r, ws in refused.items() if r != "no"]
        entries.append(f"{i}: {{\n  " + ",\n  ".join(rows) + " }")
        dump[i] = {"pos": pos, **lists, "refused": refused, "missing": [w for ws in lists.values() for w in ws if key(w) not in frequency]}
    # What the words mean. "Reveal" and "reveals" are always verbs, so one line explains them everywhere. "Reasons" can be a noun or a verb
    others = {w for d in dump.values() if d["pos"] not in ("verb", "base") for c in ORDER for w in d[c]}
    for i, d in dump.items():
        pos = d["pos"]
        kind = "verb" if pos == "base" else pos
        for w in (w for c in ORDER for w in d[c]):
            root = plain(first(key(w)) if pos == "verb" else key(w))
            one = plain(first(key(w))) if kind == "noun" and w.endswith("s") else root       # reasons -> reason
            found = next(((where, r) for r in (root, one) for where in (i, kind, "*") if (where, r) in explained), None)
            if not found: continue
            seen.add(found)
            text = explained[found]
            if kind == "verb":                               # "shows or tells*" -> "show or tell" after "to"
                text = re.sub(r"\*", "", re.sub(r"^\w+|\w+(?=\*)", lambda m: first(m[0]), text) if pos == "base" else text)
            everywhere = found[0] == "verb" and w not in others or found[0] == "*" and kind != "verb"
            shown["*" if everywhere else i][w] = text
    families = [line.split() for line in read("words/families.txt").split("\n") if line and line[0] != "#"]
    strangers = [w for ws in families for w in ws if key(w) not in frequency]
    if strangers: problems.append("families.txt: not in the dictionary: " + " ".join(strangers))
    unused = sorted(set(groups) - used - {"devices"})
    if unused: problems.append("groups that no sentence uses: " + " ".join(unused))
    with open(os.path.join(HERE, "../data/fits.js"), "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/build_words.py: the words each blank takes, by category, best words first.\n"
                "   better  bleak<gloomy,grim: the Perfect word to suggest for these\n"
                "   why     p too general, f formal, c needs \"a\" or \"an\", a can't have them, r repeats the sentence\n"
                "   Refused, each for its own reason: next can't stand before the next word, who needs a person after it,\n"
                "   person only people do this, small needs a small word (laughs:at) */\nwindow.WS_FITS = {\n" + ",\n".join(entries) + "\n};\n"
                "/* Words that belong together, the noun first */\nwindow.WS_FAMILIES = " + json.dumps("|".join(" ".join(ws) for ws in families)) + ";\n")
    with open(os.path.join(HERE, "../data/meanings.js"), "w", encoding="utf-8") as f:
        f.write("/* What the words mean, in simple English. Under a number: the sense in that sentence. Generated by tools/build_words.py */\nwindow.WS_MEANINGS = {\n")
        f.write(",\n".join(f'"{i}": ' + "{\n" + ",\n".join(f"{json.dumps(w)}: {json.dumps(t, ensure_ascii=False)}" for w, t in sorted(ws.items())) + "\n}" for i, ws in sorted(shown.items(), key=lambda x: int(x[0]) if x[0] != "*" else 0)))
        f.write("\n};\n")
    if "--check" in sys.argv: json.dump({"sentences": dump, "zipf": frequency, "shown": shown, "unused": [f"{a} {b}" for a, b in explained if (a, b) not in seen]}, open(sys.argv[sys.argv.index("--check") + 1], "w"))
    print("sentence: " + " ".join(ORDER))
    for i, d in dump.items(): print(f"{i:>8}: " + " ".join(f"{len(d[c]):{len(c)}}" for c in ORDER))
    print("   total: " + " ".join(f"{sum(len(d[c]) for d in dump.values()):{len(c)}}" for c in ORDER))
    if problems: print("\n".join(["", *problems])); sys.exit(1)


main()
