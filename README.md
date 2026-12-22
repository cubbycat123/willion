# Wordsmith

A daily word game that helps you learn English. You get a sentence with one word missing and 20 seconds to fill the blank. The word that makes the most sense scores highest, so a simple word can score 100 and a rare one earns nothing extra. Five rounds a day, plus endless practice.

After each round you see why your word worked or didn't, what it means, and the words that fit best.

## Play it

Open `index.html` in a browser. There is nothing to install or build.

To play it on your phone while you work on it, serve the folder and open your computer's address on the same Wi-Fi:

```bash
python3 -m http.server 8000
```

## Put it online

Upload `index.html`, `css/`, `js/`, `data/` and `fonts/` to any static host. The whole game is about 690 KB compressed.

## Settings

Everything is in `js/config.js`.

| Setting | What it does |
| --- | --- |
| `name` | The game's name, in the masthead, the browser tab and the share text |
| `playUrl` | The link at the end of the share text. Empty means the page's own address |
| `artifactUrl` | The same, for the copy on claude.ai |
| `firstDay` | The date of daily no. 1 |
| `roundSeconds`, `roundsPerGame` | 20 and 5 |
| `judgeEndpoint` | Address of an AI judge. Empty means the built-in judge works alone |
| `judgeTimeoutMs` | How long to wait for the AI judge before the built-in ruling stands |

## How a word is judged

1. **Is it a word?** The dictionary holds about 118,000 words with their parts of speech. Misspelled words are corrected (see below). British and American spellings count the same.
2. **Is it the right part of speech?** An adverb in a verb slot is refused, and so is a verb in the wrong tense.
3. **Does it make sense here?** Each sentence has its own list of words that fit it (`data/fits.js`).
4. **How well does it fit?** Every word on the list has a score from 0 to 100. The best words are the ones a fluent speaker would use.

| Score | Level | What it means |
| --- | --- | --- |
| 0 to 20 | Barely Fits | The grammar works, but the meaning is strange |
| 21 to 45 | Sounds Odd | People would understand it, but nobody would say it |
| 46 to 70 | Makes Sense | Correct, but too general, too formal or not quite right |
| 71 to 89 | Sounds Natural | A fluent speaker could say it |
| 90 to 100 | Perfect Fit | Just what a fluent speaker would say |

The judge also explains mistakes that learners often make: "runned" and "ran", "bored" and "boring", "angry" and "angrily", "fast" and "quickly".

The crowd percentages are made up. They live in `js/sentences.js`.

## Misspelled words

Type a word that isn't in the dictionary, press Enter, and the judge plays the word you meant: "scrambeld" counts as "scrambled", and the reveal shows the correct spelling.

The judge suggests a word instead of playing it in three cases. Pressing Enter again takes the suggestion.

- It isn't sure what you meant, or the word looks made up on purpose ("loopily").
- You typed a real word that doesn't fit, but one slip away is a word that does ("wondered" and "wandered").
- You typed the right word in the wrong form ("angry" and "angrily", "run" and "ran").

Gibberish and swear words are refused, never corrected. The two limits that decide how close is close enough are in `meant()` in `js/judge.js`.

## Add an AI judge (optional)

The included server plays the same game and asks Claude for a second opinion on words the built-in judge refuses. It also writes the comment on each answer. The clock waits while it thinks. If no answer comes within 6 seconds, the built-in ruling stands.

```bash
npm install
```

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

```bash
npm start
```

| Variable | Default | What it does |
| --- | --- | --- |
| `PORT` | `3000` | |
| `JUDGE_MODEL` | `claude-opus-5-6` | `claude-haiku-5-5` is faster and much cheaper. Opus 5.6 needs 30-day data retention on your account |
| `JUDGE_PER_MINUTE` | `30` | Most rulings one visitor can ask for in a minute |
| `TRUST_PROXY` | off | Set to `1` if the server sits behind a proxy, so visitors are told apart by `X-Forwarded-For` |

Claude only ever sees one of the game's own sentences and a single typed word.

**Using another service.** Point `judgeEndpoint` at any address that accepts this:

```json
{ "id": 1, "word": "yoinked", "sentence": "The raccoon ______ out of the recycling bin at 2 a.m.", "pos": "past" }
```

and answers with this (only `valid` is required):

```json
{ "valid": true, "score": 74, "reaction": "One line from the judge, in simple English." }
```

If the game has already scored the word, the request also has `"given"` with that score. Then only the reaction is used.

## Add a sentence

Copy a block in `js/sentences.js` and give it a new `id`. It works straight away, accepting any word with the right part of speech, but every word gets a middling score until you grade some.

1. Grade the words you can think of in `tools/fit_grades.txt`, best ones first. Four or more should score 90 or higher, because the game shows those as "Words that fit best".
2. Write what those words mean in `tools/meanings.txt`.
3. Rebuild:

```bash
python3 tools/build_fits.py && python3 tools/build_meanings.py
```

Once a sentence has a list, words that aren't on it are refused, so be generous. The included sentences have between 500 and 5,700 each.

New sentences change which ones fall on which day.

## Change a score, a meaning or a ruling

Each of these is a line in a text file. Rebuild afterwards with the command above.

| To change | Edit | Example |
| --- | --- | --- |
| How well a word fits | `tools/fit_grades.txt` | `1 98: crawled scrambled jumped` |
| Why it lost points | the same line, with a letter (the top of the file lists them) | `2 56 f: ambulated perambulated` |
| What a word means | `tools/meanings.txt` | `crept: moved slowly and quietly, so nobody would notice` |
| What it means in one sentence only | the same file, with the sentence's number | `16 made: “made his way” means moved forward` |
| Whether a word is accepted | the end of `tools/sense_by_hand.txt` | `1 yes: orbited` or `1 no: orbited` |

A word the judge has never heard of isn't in the dictionary yet. Add it to `tools/extra_words.json` and rebuild the dictionary first (see below).

## Tests

```bash
npm install && npm test
```

They cover the judge, the scores and meanings, the daily deal, saved progress and the server. The server tests use a stand-in for the Anthropic API, so they need no key and cost nothing.

## Rebuild the word data

You only need this to change the dictionary itself. Build the dictionary first and the lists second, because a word accepted in one spelling is accepted in all the spellings the dictionary has. `tools/spellings.py` decides which spellings are the same word.

`tools/build_lexicon.py` makes `data/lexicon.js`. It needs `pip install wordfreq lemminflect` and a folder with WordNet 3.1, the CMU Pronouncing Dictionary and the npm packages `wordlist-english`, `naughty-words` and `cuss`. The top of the file shows the layout. Swear words are left out; only their hashes ship, so the judge doesn't take them for typos.

`tools/build_fits.py` makes `data/fits.js`. The scores come from two files next to it:

| File | What is in it |
| --- | --- |
| `fit_grades.txt` | About 10,600 grades that Claude gave while building the game. This is the one to edit |
| `fit_learned.txt` | Everything else, worked out from the graded words closest in meaning. Never above 79, so only a graded word can be a perfect fit |

Which words are accepted at all comes from five more. Where they disagree, the higher one wins:

| File | What is in it |
| --- | --- |
| `sense_by_hand.txt` | Rulings Claude made word by word. This is the one to edit |
| `sense_seeds.json` | The first words picked for each sentence |
| `sense_adverbs.json` | Adverbs sorted into kinds, and which sentences each kind suits |
| `sense_learned.txt` | Rarer words, judged by a classifier trained on the rulings above |
| `sense_scores.tsv` | Everything else: how strongly a small language model, Qwen3-8B, agreed that the finished sentence works |

`tools/build_meanings.py` makes `data/meanings.js` from `meanings.txt`, about 1,600 short meanings that Claude wrote in simple English.

Sources and licenses are in [CREDITS.md](CREDITS.md).
