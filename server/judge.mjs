/* The LLM judge: one word, one sentence, one ruling. */
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MODEL, SUBSTITUTE, api } from "./claude.mjs";

export const CATEGORIES = ["perfect", "strong", "basic", "niche", "unfit"];     // the ids in js/judge.js, best first

const Ruling = z.object({
  valid: z.boolean().describe("true if the word counts"),
  category: z.enum(CATEGORIES).describe("the category the word belongs in"),
  reaction: z.string().describe("the judge's one-line reaction, in simple English")
});

const SLOT = { verb: "present-tense verb that ends in -s", base: "verb in its plain form, because it follows \"to\"", adj: "adjective", adv: "adverb", noun: "noun" };

const RULES = `You are the judge in Wordsmith, a fill-in-the-blank word game that teaches students the English of analytical writing. Every sentence comes from a short paragraph about a classic text: its thesis, its point, its evidence or its analysis. A player has 20 seconds to put one word into the blank. The game wants players to go beyond the first simple word they think of, and to learn the strong, exact words that good essays use. You decide whether the word counts, which category it belongs in, and you say one short thing about it.

The word counts when all three are true:
1. It is a real English word. Either side of the Atlantic is fine. Proper nouns, gibberish and misspellings are not.
2. In this sentence it does the job of the required part of speech, in the right form. "Show" and "showed" don't count where the sentence needs "shows".
3. The finished sentence is grammatical, it makes sense, and it is a fair thing to say about the text.
If a reasonable student could defend the word, let it count.

The categories:
perfect: a strong word that fits this sentence exactly, like "implies" for an idea that a writer never says directly, or "melancholy" for the tone of a sad poem. A simple everyday word is never perfect, however well it fits
strong: a good, clear word that is one step from perfect
basic: a simple word that every beginner knows, like "shows", "says" or "sad". It works, but a stronger word would say more
niche: it fits, but it is so rare, old or formal that few teachers would use it here
unfit: the grammar works, but the meaning is strange in this sentence. Also for words that don't count

The reaction is one sentence, or two very short ones, at most 90 characters together. The player's English is at level A2 to B1, so use short, everyday words. Be kind, and a little funny if it stays clear. For a perfect word, say why it is right. For a strong or basic word, accept it and offer a stronger one that means nearly the same, as in "OK, “shows” works. “Reveals” means that it was hidden before." For the other two categories, and for a word that doesn't count, give the reason and name a better word, as in "“Quickly” is an adverb. We need a verb, like “implies”." Never make fun of the player. Keep it suitable for all ages. No emoji.`;

/* Resolves to { valid, category, reaction }, or null when there is no usable answer.
   `given` is the category of a word the game has accepted already. Then only the reaction is needed. */
export async function judge(sentence, pos, word, given) {
  const known = given === undefined ? "" : `\nThe game has accepted this word and put it in the category "${given}". Keep that category, and write a reaction that suits it.`;
  const res = await api().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    ...SUBSTITUTE,
    output_config: { effort: "low", format: betaZodOutputFormat(Ruling) },
    system: RULES,
    messages: [{ role: "user", content: `Sentence: ${sentence}\nRequired: ${SLOT[pos]}\nThe player's word: ${word}${known}` }]
  });
  if (res.stop_reason !== "end_turn" || !res.parsed_output) return null;
  const { valid, category, reaction } = res.parsed_output;
  return { valid, category, reaction: reaction.trim().slice(0, 140) };
}
