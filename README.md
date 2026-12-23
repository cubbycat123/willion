# Wordsmith

Two ways to learn the English of essays, on one page.

**Words** is a daily game of academic words. Every game builds one analytical paragraph about a famous text: a thesis, a point, evidence and two sentences of analysis. Each sentence has a blank, and you have 20 seconds to fill it. Simple words count, but the game asks you to do better: "shows" gets 70 points, and "implies", a strong word that fits exactly, gets 100. After each round you see what your word means and why it got its category, with three perfect words on one tab and three basic ones on another. At the end you get the finished paragraph. There is one paragraph a day, plus endless practice.

**Essays** is an AI coach for your own writing. You write a thesis and then a PEA paragraph (Point, Evidence, Analysis), one part at a time, about a short text or your own topic. Claude checks every part, puts it in a category from Basic to Perfect, and tells you what to do next.

## Open it

Open `index.html` in a browser. There is nothing to install or build. The word game works at once. The writing coach needs a connection to Claude (see below). Without one it gives students a checklist instead.

To use it on your phone while you work on it, serve the folder and open your computer's address on the same Wi-Fi:

```bash
python3 -m http.server 8000
```

## Put it online

Upload `index.html`, `css/`, `js/`, `data/` and `fonts/` to any static host. The whole page is about 600 KB compressed.

## The look

One typeface, thin lines, and one shape: the round dot. `js/dots.js` draws the pictures made of dots: an even grid on the left, and rows that break out of it and run to the right. In Essays, such rows lead to the words Thesis, Point, Evidence and Analysis, and texts by Shakespeare have the whole picture.

That picture is also in the `art/` folder, 16:9, as an SVG in which every dot is a circle and as a PNG of 3840 × 2160. This draws both again. With a number, it draws another set of rows and saves them under their own name:

```bash
node tools/dots.mjs 12
```

## Settings

Everything is in `js/config.js`.

| Setting | What it does |
| --- | --- |
| `name` | The game's name, in the masthead, the browser tab and the share text |
| `playUrl` | The link at the end of the share text. Empty means the page's own address |
| `artifactUrl` | The same, for the copy on claude.ai |
| `firstDay` | The date of daily no. 1 |
| `roundSeconds` | The time for each blank |
| `judgeEndpoint` | Address of an AI judge. Empty means the built-in judge works alone |
| `judgeTimeoutMs` | How long to wait for the AI judge before the built-in ruling stands |
| `coachEndpoint` | Address of the writing coach. The included server fills this in |
| `coachTimeoutMs` | How long to wait for the writing coach |

## How the writing coach works

A student picks one of 15 short texts, from Macbeth to Alice in Wonderland, or brings their own text, question or topic. A paragraph that is already written can be pasted in, and the coach sorts it into its parts.

Each part has four checks:

| Part | What the coach looks for |
| --- | --- |
| Thesis | Names the text and the writer, makes a claim, says how the writer shows it, says why it matters |
| Point | Gives one reason, helps to prove the thesis, is an idea and not the plot, uses exact words |
| Evidence | Quotes the text, says who or when, fits into the student's sentence, proves the point |
| Analysis | Looks closely at a word, explains how it proves the point, goes further than the story, goes back to the thesis |

An essay about a topic, such as "Should phones be banned at school?", has no writer to name, so some of its checks are different.

The checks decide the category: Perfect (100), Strong (85), Basic (70), Too Fancy (60, for long words that hide a simple idea) or Doesn't Fit (60). Perfect needs all four. The coach also offers stronger words and an improved version, but it doesn't do the thinking: where an idea is missing, it leaves a blank.

The page checks some things itself, before Claude is asked. A quotation that isn't in the text gets a warning, and an improved version with an invented quotation is never shown.

### Where Claude comes from

| Where the page runs | How it reaches Claude |
| --- | --- |
| claude.ai, as an artifact | Directly, with the reader's own account. No key needed. The artifact has to declare the `sample` capability |
| The included server | With your Anthropic credentials (see [Connect it to Claude](#connect-it-to-claude-optional)) |
| Anywhere else | Not at all. Students tick the four checks themselves, and nothing gets points |

### Change the coach

- **Checks, sentence starters and strong words:** `PARTS` and `TOPIC` in `js/coach.js`.
- **How strict it is, and how it talks:** `prompt()` in the same file. The server uses that file too.
- **Texts:** copy a block in `js/texts.js`. Use texts that are in the public domain. A test checks that every quotation in your model paragraph is in the passage.

## How a word is judged

1. **Is it a word?** The dictionary holds about 119,000 words with their parts of speech. Misspelled words are corrected (see below). British and American spellings count the same.
2. **Is it the right part of speech, in the right form?** An adverb in a verb slot is refused, and so is "showed" where the sentence needs "shows".
3. **Does it make sense here?** Each sentence has its own list of words that can go in the blank (`data/fits.js`).
4. **Which category is it in?** The list says that too. There are five, and each is worth a fixed number of points. The examples are for "The poem's ___ tone suits its story of lost love."

| Category | Points | What it means | Example |
| --- | --- | --- | --- |
| Perfect | 100 | A strong word that fits exactly | melancholy |
| Strong | 85 | A good, clear word that is almost perfect | gloomy |
| Basic | 70 | A simple word. It works, but you can do better | sad |
| Too Niche | 60 | It fits, but very few people use it | lugubrious |
| Doesn't Fit | 60 | The grammar works, but the meaning is wrong | hungry |

If you run out of time, the round is worth 0.

A word that isn't on a sentence's list is refused, and the player can try another one.

The judge also explains mistakes that students often make in essays: the past tense for something that a writer or a book does, "describes that" and "tells that", "infer" and "imply", "bored" and "boring", "irony" and "ironically".

The crowd percentages are made up. They live in `js/sentences.js`.

## Misspelled words

Type a word that isn't in the dictionary, press Enter, and the judge plays the word you meant: "demonstates" counts as "demonstrates", and the reveal shows the correct spelling.

The judge suggests a word instead of playing it in three cases. Pressing Enter again takes the suggestion.

- It isn't sure what you meant, or the word looks made up on purpose ("loopily").
- You typed a real word that doesn't fit, but one slip away is a word that does ("illusion" and "allusion").
- You typed the right word in the wrong form ("irony" and "ironically", "showed" and "shows").

Gibberish and swear words are refused, never corrected. The two limits that decide how close is close enough are in `meant()` in `js/judge.js`.

## Connect it to Claude (optional)

The included server shows the same page and switches on the writing coach. In the word game it asks Claude for a second opinion on words the built-in judge refuses, and Claude writes the comment on each answer. The clock waits while it thinks. If no answer comes within 6 seconds, the built-in ruling stands.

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
| `JUDGE_MODEL` | `claude-opus-5-6` | The model for both the game and the coach. `claude-haiku-5-5` is faster and much cheaper. Opus 5.6 needs 30-day data retention on your account |
| `JUDGE_PER_MINUTE` | `30` | Most rulings one visitor can ask for in a minute |
| `COACH_PER_MINUTE` | `8` | Most parts of an essay one visitor can have checked in a minute |
| `TRUST_PROXY` | off | Set to `1` if the server sits behind a proxy, so visitors are told apart by `X-Forwarded-For` |

In the word game, Claude only ever sees one of the game's own sentences and a single typed word. The writing coach sends it the student's writing, the text and the question. The server keeps none of it.

**Using another service for the word game.** Point `judgeEndpoint` at any address that accepts this:

```json
{ "id": 101, "word": "evinces", "sentence": "In Macbeth, Shakespeare ______ that a crown won by murder brings no joy.", "pos": "verb" }
```

(`pos` is `verb` for the form with -s, `base` for a verb after "to", `adj`, `adv` or `noun`) and answers with this (only `valid` is required):

```json
{ "valid": true, "category": "strong", "reaction": "One line from the judge, in simple English." }
```

The category is `perfect`, `strong`, `basic`, `niche` or `unfit`. If the game has already accepted the word, the request also has `"given"` with its category. Then only the reaction is used.

## Add a paragraph

A game is one paragraph about one of the texts in `js/texts.js`, and both files have the same order. So the game and the essay of a day are about the same text. To add one:

1. Copy a block in `js/texts.js`, for the text itself, and one in `js/sentences.js`, for its five sentences. Give the sentences new numbers. The top of the file explains every field.
2. Give each sentence a section with its number in `tools/words/verbs.txt`, `adjectives.txt`, `adverbs.txt` or `nouns.txt`, and sort its words there, best ones first. It needs at least five Perfect and five Basic words, because the game shows three of each and leaves out the player's own.
3. Write what new words mean in `tools/words/meanings.txt`.
4. Rebuild with Python 3. There is nothing to install:

```bash
python3 tools/build_words.py
```

5. Add a line for each sentence to `tests/player_words.json` and to the examples in `tests/judge.test.mjs`, and run the tests.

Without the second step a sentence works too, but then any word with the right part of speech is accepted, and nothing can be Perfect.

Once a sentence has a list, words that aren't on it are refused, so be generous. The included sentences accept between 60 and 230 words each. Adding a paragraph changes which one falls on which day.

## Change a category, a meaning or a ruling

Each of these is a line in a text file. Rebuild afterwards with the command above.

| To change | Edit | Example |
| --- | --- | --- |
| Which category a word is in | the sentence's section in `tools/words/` | `perfect: bleak tedious dreary` |
| Which words are simple, or too rare, in every sentence | `tools/basic_words.txt`, `tools/rare_words.txt` | `adj: sad happy long` |
| Which stronger word the judge offers | a `better` line in the sentence's section | `better: gloomy>bleak` |
| Why a word lost points or is refused | a letter or a word after the category (`build_words.py` lists them) | `unfit r: empty vacant` |
| What a word means | `tools/words/meanings.txt` | `verb accuse: says that someone did something wrong` |
| What it means in one sentence only | the same file, with the sentence's number | `604 irony: when the result is the opposite of what someone wanted` |
| Which words belong together | `tools/words/families.txt` | `irony ironic ironically` |
| What the judge says about a certain word | `lines` in `js/sentences.js` | `shows: "OK, “shows” always works. …"` |

The first nine Perfect and Basic words of a sentence are the ones players are shown as examples, so put the most useful ones there.

A word the judge has never heard of isn't in the dictionary yet. Add it to `tools/extra_words.json` and rebuild the dictionary first (see below).

## Tests

```bash
npm install && npm test
```

They cover the judge, the paragraphs and their quotations, the categories and meanings, the daily deal, saved progress, the writing coach, the dot pictures and the server. The server tests use a stand-in for the Anthropic API, so they need no key and cost nothing.

## Rebuild the word data

`tools/build_words.py` makes `data/fits.js` and `data/meanings.js` from these files:

| File | What is in it |
| --- | --- |
| `words/verbs.txt`, `adjectives.txt`, `adverbs.txt`, `nouns.txt` | The words each blank takes, sentence by sentence, and why others are refused |
| `words/meanings.txt` | About 2,700 short meanings in simple English |
| `words/closest.txt` | Which Perfect word is closest in meaning to another word |
| `words/families.txt` | About 790 families of words, for players who type the right word in the wrong form |
| `basic_words.txt` | Simple words. One that fits is Basic, unless its sentence says something else |
| `rare_words.txt` | Words few people use. One that would fit is Too Niche |

You only need the rest to change the dictionary itself. Build the dictionary first and the lists second, because a word accepted in one spelling is accepted in all the spellings the dictionary has. `tools/spellings.py` decides which spellings are the same word.

`tools/build_lexicon.py` makes `data/lexicon.js`. It needs `pip install wordfreq lemminflect` and a folder with WordNet 3.1, the CMU Pronouncing Dictionary and the npm packages `wordlist-english`, `naughty-words` and `cuss`. The top of the file shows the layout. Swear words are left out; only their hashes ship, so the judge doesn't take them for typos.

Claude wrote the paragraphs and the meanings and sorted the words while building the game. Sources and licenses are in [CREDITS.md](CREDITS.md).
