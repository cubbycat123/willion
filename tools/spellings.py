"""One key for every spelling of a word: colour and color, realised and realized, travelled and traveled.
Used by build_lexicon.py (both spellings score alike) and build_words.py (a sentence that takes one takes the other)."""
import json, os, re

RULES = [(re.compile(a), b) for a, b in [
    (r"([aeiou][^aeiou]+i?)our", r"\1or"),                                        # colour, glamourous
    (r"([aeiouy].*[iy])s(e[drs]?|ers|ing|ingly|ations?|abl[ey]|an[ct]?e?|edly)$", r"\1z\2"),    # realised, paralysing
    (r"([aeiou].*[^aeiou][aeio])ll(ed|ing|ers?|ors?|ous|ously|ists?)$", r"\1l\2"),              # travelled, marvellous
    (r"(ski|wi|fulfi)l(ful|ment)", r"\1ll\2"),                                    # skilful, wilful
    (r"ae", "e"), (r"^oe|(?<=^f)oe(?=t)|(?<=rrh)oe|(?<=man)oe", "e"),             # mediaeval, foetid, manoeuvred
    (r"(?<!^out)(?<!^eag)(?<!^timb)(?<=[bcdghkptv])re$", "er"), (r"(def|off|pret)ence", r"\1ense"),  # sombre, defenceless
    (r"ogue$", "og"), (r"(?<!^hol)(?<!^stor)(?<!^ver)(?<=...)ey$", "y"),          # dialogue, smokey, but not storey
    (r"(?<=..)(ea|i)bl([ey])$", r"abl\2"), (r"gement", "gment"), (r"^ageing$", "aging"),        # likeable, judgemental
    (r"mould", "mold"), (r"plough", "plow"), (r"scept", "skept"), (r"sulph", "sulf"), (r"draught", "draft"),
    (r"^cos(y|ily|iness)$", r"coz\1"), (r"^grey", "gray"), (r"chequer", "checker"),
    (r"(focus|bias)s", r"\1"), (r"(gossip|worship|kidnap)p", r"\1"), (r"^(dr|sl|spr|sh)ily$", r"\1yly"),
]]


def plain(word):
    for pattern, new in RULES:
        word = pattern.sub(new, word)
    return word


def dictionary():
    """Every word in data/lexicon.js as (word, is it a name, frequency on the Zipf scale)."""
    text = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../data/lexicon.js"), encoding="utf-8").read()
    lexicon, last, i = json.loads(text[text.index("{"):text.rindex("}") + 1]), "", 0
    blob, a_name = lexicon["blob"], lexicon["tagChars"][lexicon["combos"].index(2048)]
    while i < len(blob):                   # each entry: new letters, how many to keep from the last word, part of speech, frequency
        j = i
        while blob[j] > "`": j += 1
        last = last[:ord(blob[j]) - 65] + blob[i:j]
        yield last, blob[j + 1] == a_name, 0.9 + lexicon["zipfChars"].index(blob[j + 2]) / 10
        i = j + 3
