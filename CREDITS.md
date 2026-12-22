# Credits

## In the game

| Source | Used for | License |
| --- | --- | --- |
| [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer | How often each word appears | Data CC BY-SA 4.0 |
| [WordNet 3.1](https://wordnet.princeton.edu/), Princeton University | Parts of speech | WordNet license |
| [SCOWL](http://wordlist.aspell.net/) by Kevin Atkinson, via [wordlist-english](https://github.com/jacksonrayhamilton/wordlist-english) | Which words are English | SCOWL license |
| [LemmInflect](https://github.com/bjascob/LemmInflect) by Brad Jascob, built on the NIH SPECIALIST Lexicon | Tenses, plurals and comparatives | MIT |
| [CMU Pronouncing Dictionary](http://www.speech.cs.cmu.edu/cgi-bin/cmudict) | "a" or "an" | BSD style |
| [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) and [cuss](https://github.com/words/cuss) | Keeping slurs and the crudest words out | CC BY 4.0, MIT |
| [Besley](https://github.com/indestructible-type/Besley) by Owen Earl | Headlines and scores | SIL Open Font License |
| [Libre Franklin](https://github.com/impallari/Libre-Franklin) by Impallari Type | Everything else | SIL Open Font License |

wordfreq draws on Wikipedia, OpenSubtitles, ParaCrawl, the Leeds Internet Corpus, [Google Books Ngrams](http://books.google.com/ngrams) and the freely available SUBTLEX word lists by Marc Brysbaert and colleagues.

## Texts in the writing coach

The 15 passages in `js/texts.js` were all published before 1930 and are in the public domain in the United States. Each one was compared word for word with its [Project Gutenberg](https://www.gutenberg.org) edition: William Shakespeare, Mary Shelley, Emily Dickinson (as printed in 1891), Robert Frost, Percy Bysshe Shelley, William Blake, Charles Dickens, Jane Austen, Charlotte Brontë, F. Scott Fitzgerald, Frederick Douglass, Lewis Carroll, Walt Whitman and Edgar Allan Poe. The introductions, questions, word meanings and model paragraphs were written for this page by Claude.

## Used to build the word lists

| Source | Used for | License |
| --- | --- | --- |
| [ConceptNet Numberbatch](https://github.com/commonsense/conceptnet-numberbatch) | Finding words similar to the hand-picked ones | CC BY-SA 4.0 |
| [CEFR-J Wordlist 1.5](https://github.com/openlanguageprofiles/olp-en-cefrj) by Yukio Tono | Which words are simple | Free to use when cited (see below) |
| [Octanove Vocabulary Profile C1/C2 1.0](https://github.com/openlanguageprofiles/olp-en-cefrj) by Octanove Labs | Which less common words advanced learners know | CC BY-SA 4.0 |
| [Qwen3-8B](https://huggingface.co/Qwen/Qwen3-8B) | Checking whether a word makes sense in a sentence | Apache 2.0 |
| [en_core_web_lg 3.8](https://spacy.io/models/en#en_core_web_lg) by Explosion | Word vectors, for sorting the rarer words and for scoring the words that nobody graded | MIT |

The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html on 1/20/2020.

Because they build on wordfreq, Numberbatch and the Octanove profile, `data/lexicon.js` and `data/fits.js` are under CC BY-SA 4.0. The full notices are in `data/NOTICES.txt` and the `fonts/` folder.

The meanings, the grades and the categories were written for this game by Claude.

The game is not connected with Krillion.
