/* What the word judge and the essay coach share: the model, the client and the check at startup. */
import Anthropic from "@anthropic-ai/sdk";

// A smaller model answers faster and costs less. Set JUDGE_MODEL to use one; the README lists the choices.
export const MODEL = process.env.JUDGE_MODEL || "claude-opus-5-6";

// If the model declines a request, a substitute model answers instead. Haiku has no substitute: there the page carries on without an answer.
export const SUBSTITUTE = MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

let client;
export const api = () => (client ||= new Anthropic({ maxRetries: 1, timeout: 9000 }));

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
