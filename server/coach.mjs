/* The essay coach: one part of a paragraph, four checks, one category.
   The rules and the question come from js/coach.js, the same file the page uses, so the coach is equally strict everywhere. */
import fs from "node:fs/promises";
import vm from "node:vm";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MODEL, SUBSTITUTE, api } from "./claude.mjs";

const box = vm.createContext({ window: {} });
vm.runInContext(await fs.readFile(new URL("../js/coach.js", import.meta.url), "utf8"), box);
const { LEVELS, ORDER, partOf, prompt, sortPrompt } = box.window.WS.coach;

const LEVEL_IDS = [...LEVELS].map((l) => l.id).reverse(), KINDS = [...ORDER];

/* Takes only the fields we know from a request, each with a limit. Returns null if something is missing or too long.
   The visitor never sends the question itself, only the writing it is about. */
const LIMITS = { title: 200, author: 160, work: 400, question: 600, scene: 600, passage: 6000 };
const text = (v, max) => typeof v === "string" && v.length <= max;
export function jobFrom(ask) {
  if (!ask || typeof ask !== "object") return null;
  if (ask.sort !== undefined) return Array.isArray(ask.sort) && ask.sort.length && ask.sort.length <= 40 && ask.sort.every((s) => text(s, 5000)) ? { sort: ask.sort } : null;
  const job = { part: ask.part, text: ask.text, short: ask.short === true, before: {}, used: [] };
  if (!KINDS.includes(job.part) || !text(job.text, 1800) || !job.text.trim()) return null;
  for (const [k, max] of Object.entries(LIMITS)) {
    job[k] = ask[k] ?? "";
    if (!text(job[k], max)) return null;
  }
  for (const k of KINDS) {
    const v = ask.before?.[k];
    if (v === undefined) continue;
    if (!text(v, 1800)) return null;
    job.before[k] = v;
  }
  if (ask.used !== undefined) {
    if (!Array.isArray(ask.used) || ask.used.length > 12 || !ask.used.every((s) => text(s, 1800))) return null;
    job.used = ask.used;
  }
  return job;
}

const Judgment = (job) => z.object({
  checks: z.array(z.object({ id: z.enum([...partOf(job.part, job).checks].map((c) => c.id)), met: z.boolean(), note: z.string() })),
  category: z.enum(LEVEL_IDS),
  line: z.string(),
  next: z.string(),
  swaps: z.array(z.object({ from: z.string(), to: z.string(), why: z.string() })),
  better: z.string()
});
const Labels = (list) => z.object(Object.fromEntries(list.map((_, i) => [String(i + 1), z.enum(KINDS)])));

/* Resolves to { answer }, to { refused: true }, or to {} when there is no usable answer. */
export async function coach(job, signal) {
  const sorting = !!job.sort, { rules, task } = sorting ? { task: sortPrompt(job.sort) } : prompt(job);
  const res = await api().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    ...SUBSTITUTE,
    output_config: { effort: sorting ? "low" : "medium", format: betaZodOutputFormat(sorting ? Labels(job.sort) : Judgment(job)) },
    ...(rules && { system: rules }),
    messages: [{ role: "user", content: task }]
  }, { timeout: 55000, signal });
  if (res.stop_reason === "refusal") return { refused: true };
  return res.stop_reason === "end_turn" && res.parsed_output ? { answer: res.parsed_output } : {};
}
