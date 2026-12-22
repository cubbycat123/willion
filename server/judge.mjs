/* The LLM judge: one word, one sentence, one ruling. */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

// A smaller model answers faster and costs less. Set JUDGE_MODEL to use one; the README lists the choices.
export const MODEL = process.env.JUDGE_MODEL || "claude-opus-5-6";

// If the model declines a word, a substitute model answers instead. Haiku has no substitute: there the built-in ruling stands.
const SUBSTITUTE = MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

const Ruling = z.object({
  valid: z.boolean().describe("true if the word counts"),
  reaction: z.string().describe("the judge's one-line reaction"),
  commonness: z.enum(["everyday", "familiar", "uncommon", "rare", "very rare"]).describe("how often this word turns up in modern English")
});

// Only used for words missing from the game's own frequency list (log10 uses per billion words)
const ZIPF = { everyday: 5, familiar: 4, uncommon: 3, rare: 2.2, "very rare": 1.4 };
const SLOT = { past: "past-tense verb", adj: "adjective", adv: "adverb", noun: "noun" };

const RULES = `You are the judge in Wordsmith, a fill-in-the-blank word game. A player has 20 seconds to put one word into the blank of a sentence. Rarer words score more. You decide whether the word counts, and you say one short thing about it.

The word counts when all three are true:
1. It is a real English word. Slang, dialect, archaic words, coinages in wide use and either side of the Atlantic are all fine. Proper nouns, gibberish and misspellings are not.
2. In this sentence it does the job of the required part of speech, in the right form. A past-tense verb has to be in the past tense.
3. The finished sentence is grammatical and a reader could picture it. Vivid, comic and far-fetched is welcome. Nonsense is not.
If a reasonable player could defend the word, let it count.

The reaction is one sentence, at most 80 characters, dry and witty, and about the word or the scene. Never insult the player. When you refuse a word, the joke has to make the reason clear, as in "Need a past-tense verb here, not an adverb!" Keep it suitable for all ages. No emoji.`;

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

/* Resolves to { valid, reaction, zipf }, or null when there is no usable answer. */
export async function judge(sentence, pos, word) {
  const res = await api().beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    ...SUBSTITUTE,
    output_config: { effort: "low", format: betaZodOutputFormat(Ruling) },
    system: RULES,
    messages: [{ role: "user", content: `Sentence: ${sentence}\nRequired: ${SLOT[pos]}\nThe player's word: ${word}` }]
  });
  if (res.stop_reason !== "end_turn" || !res.parsed_output) return null;
  const { valid, reaction, commonness } = res.parsed_output;
  return { valid, reaction: reaction.trim().slice(0, 140), zipf: ZIPF[commonness] };
}
