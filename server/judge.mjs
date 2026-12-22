/* The LLM judge: one word, one sentence, one ruling. */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

// A smaller model answers faster and costs less. Set JUDGE_MODEL to use one; the README lists the choices.
export const MODEL = process.env.JUDGE_MODEL || "claude-opus-5-6";

// If the model declines a word, a substitute model answers instead. Haiku has no substitute: there the built-in ruling stands.
const SUBSTITUTE = MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

export const CATEGORIES = ["perfect", "strong", "basic", "niche", "unfit"];     // the ids in js/judge.js, best first

const Ruling = z.object({
  valid: z.boolean().describe("true if the word counts"),
  category: z.enum(CATEGORIES).describe("the category the word belongs in"),
  reaction: z.string().describe("the judge's one-line reaction, in simple English")
});

const SLOT = { past: "past-tense verb", adj: "adjective", adv: "adverb", noun: "noun" };

const RULES = `You are the judge in Wordsmith, a fill-in-the-blank word game for people learning English. A player has 20 seconds to put one word into the blank of a sentence. The game wants players to go beyond the first simple word they think of, and to learn strong, exact words that people really use. You decide whether the word counts, which category it belongs in, and you say one short thing about it.

The word counts when all three are true:
1. It is a real English word. Slang, dialect and either side of the Atlantic are all fine. Proper nouns, gibberish and misspellings are not.
2. In this sentence it does the job of the required part of speech, in the right form. A past-tense verb has to be in the past tense.
3. The finished sentence is grammatical and a reader could picture it.
If a reasonable player could defend the word, let it count.

The categories:
perfect: a strong, expressive word that fits this sentence exactly, like "melancholy" for a sad face or "drifted" for a ghost. A simple everyday word is never perfect, however well it fits
strong: a good, clear word that is one step from perfect
basic: a simple word that every beginner knows, like "sad", "walked" or "big". It works, but a stronger word would say more
niche: it fits, but it is so rare, old or formal that few people would know it or say it here
unfit: the grammar works, but the meaning is strange in this sentence. Also for words that don't count

The reaction is one sentence, or two very short ones, at most 90 characters together. The player's English is at level A2 to B1, so use short, everyday words. Be kind, and a little funny if it stays clear. For a perfect word, say why it is right. For a strong or basic word, accept it and offer a stronger one that means nearly the same, as in "OK, “sad” works. Can you do better? Try “melancholy”." For the other two categories, and for a word that doesn't count, give the reason and name a better word, as in "“Quickly” is an adverb. We need a past-tense verb, like “scrambled”." Never make fun of the player. Keep it suitable for all ages. No emoji.`;

let client;
const api = () => (client ||= new Anthropic({ maxRetries: 1, timeout: 9000 }));

/* Resolves to true if there are working credentials and the model exists. Costs nothing. */
export async function ready() {
  try {
    await api().models.retrieve(MODEL);
    return { ok: true };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, why: "the API key was not accepted" };
    if (e instanceof Anthropic.PermissionDeniedError) return { ok: false, why: `this key has no access to ${MODEL}` };
    if (e instanceof Anthropic.NotFoundError) return { ok: false, why: `there is no model called ${MODEL}` };
    if (e instanceof Anthropic.APIConnectionError) return { ok: false, why: "the API could not be reached" };
    return { ok: false, why: "no Anthropic credentials were found" };
  }
}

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
