#!/usr/bin/env python3
"""Write data/meanings.js from meanings.txt: what the words mean, in simple English.

  python3 tools/build_meanings.py        (after build_fits.py)

meanings.txt has a line for each word: "word: meaning", or "1,6 word: meaning" for the sense it has in sentences 1 and 6.
Other spellings of a word (grey, gray) get the same meaning. All of it is written by hand: dictionaries list many senses,
and picking one automatically teaches the wrong thing too often. A word without a meaning is simply shown without one.
"""
import json, os, re

from spellings import plain

HERE = os.path.dirname(os.path.abspath(__file__))
read = lambda name: open(os.path.join(HERE, name), encoding="utf-8").read()
same = lambda word: plain(re.sub("[^a-z]", "", word.lower()))

byhand = {}
for line in read("meanings.txt").split("\n"):
    found = re.match(r"(?:([\d,]+) )?([a-z-]+): (.*)", line)
    if found:
        for i in (found[1] or "*").split(","): byhand[i, same(found[2])] = found[3].strip()
    elif line and line[0] != "#": raise SystemExit(f"meanings.txt: can't read {line!r}")

out, i, used = {"*": {}}, 0, set()
for line in read("../data/fits.js").split("\n"):
    found = re.match(r'(\d+): \{|  (?:perfect|strong|basic|niche|unfit): "([^"]*)"', line)
    if found and found[1]: i = found[1]
    elif found:
        for word in found[2].split():
            for where in (i, "*"):
                if (where, same(word)) in byhand:
                    out.setdefault(where, {})[word] = byhand[where, same(word)]
                    used.add((where, same(word)))
                    break

with open(os.path.join(HERE, "../data/meanings.js"), "w", encoding="utf-8") as f:
    f.write("/* What the words mean, in simple English. Under a number: the sense in that sentence. Built by tools/build_meanings.py */\nwindow.WS_MEANINGS = {\n")
    f.write(",\n".join(f'"{i}": ' + "{\n" + ",\n".join(f"{json.dumps(w)}: {json.dumps(t, ensure_ascii=False)}" for w, t in sorted(words.items())) + "\n}" for i, words in sorted(out.items(), key=lambda x: int(x[0]) if x[0] != "*" else 0)))
    f.write("\n};\n")
print(sum(map(len, out.values())), "words with a meaning. Never accepted in a sentence:", " ".join(f"{i}/{w}" for i, w in byhand if (i, w) not in used) or "none")
