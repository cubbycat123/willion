/* Serves the page, and gives it an LLM word judge and an essay coach when Anthropic credentials are available.
     npm install && npm start
   Without credentials it still serves the page. The game then uses its built-in judge, and the coach becomes a checklist. */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { MODEL, ready } from "./claude.mjs";
import { coach, jobFrom } from "./coach.mjs";
import { CATEGORIES, judge } from "./judge.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const PER_MINUTE = { judge: Number(process.env.JUDGE_PER_MINUTE || 30), coach: Number(process.env.COACH_PER_MINUTE || 8) };      // per visitor
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
const PUBLIC = /^\/(index\.html|(css|js|data|fonts)\/[\w.-]+)$/;     // nothing else in this folder is served
const gzip = promisify(zlib.gzip);

const box = vm.createContext({ window: {} });
vm.runInContext(await fs.readFile(path.join(ROOT, "js/sentences.js"), "utf8"), box);
const SENTENCES = new Map(box.window.WS_SENTENCES.map((s) => [s.id, s]));

let aiOn = false;

/* ---------- static files ---------- */
const files = new Map();
async function serveFile(req, res, name) {
  if (!PUBLIC.test(name)) return send(res, 404, "Not found");
  const file = path.join(ROOT, name), stat = await fs.stat(file).catch(() => null);
  if (!stat || !stat.isFile()) return send(res, 404, "Not found");
  const stamp = `${stat.mtimeMs}-${aiOn}`;
  let f = files.get(name);
  if (!f || f.stamp !== stamp) {
    let body = await fs.readFile(file);
    if (name === "/js/config.js" && aiOn) body = Buffer.concat([body, Buffer.from('\nwindow.WS_CONFIG.judgeEndpoint = "/api/judge";\nwindow.WS_CONFIG.coachEndpoint = "/api/coach";\n')]);
    f = { stamp, body, zipped: name.endsWith(".woff2") ? null : await gzip(body), tag: `"${crypto.createHash("sha1").update(body).digest("base64url")}"` };
    files.set(name, f);
  }
  const head = { "Content-Type": TYPES[path.extname(name)] || "application/octet-stream", "Cache-Control": "no-cache", ETag: f.tag, Vary: "Accept-Encoding", "X-Content-Type-Options": "nosniff" };
  if (req.headers["if-none-match"] === f.tag) { res.writeHead(304, head); return res.end(); }
  const zip = f.zipped && /\bgzip\b/.test(req.headers["accept-encoding"] || "");
  if (zip) head["Content-Encoding"] = "gzip";
  res.writeHead(200, { ...head, "Content-Length": (zip ? f.zipped : f.body).length });
  res.end(req.method === "HEAD" ? undefined : zip ? f.zipped : f.body);
}
function send(res, code, body) {
  const json = typeof body !== "string";
  res.writeHead(code, { "Content-Type": json ? "application/json" : "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end(json ? JSON.stringify(body) : body);
}

/* ---------- what both routes need ---------- */
const visits = new Map();
function tooMany(req, kind) {
  const address = (process.env.TRUST_PROXY && String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()) || req.socket.remoteAddress;
  const who = `${kind} ${address}`;
  const minute = Math.floor(Date.now() / 60000), v = visits.get(who);
  if (visits.size > 5000) visits.clear();
  if (!v || v.minute !== minute) { visits.set(who, { minute, n: 1 }); return false; }
  return ++v.n > PER_MINUTE[kind];
}
async function readJson(req, max) {
  const parts = [];
  let size = 0;
  for await (const part of req) { size += part.length; if (size > max) return null; parts.push(part); }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return null; }
}

/* ---------- POST /api/judge  { id, word, given? }  ->  { valid, category, reaction } ---------- */
const rulings = new Map();
async function rule(req, res) {
  if (!aiOn) return send(res, 503, { error: "no judge" });
  const ask = await readJson(req, 2000), s = ask && SENTENCES.get(Number(ask.id));
  const word = ask && typeof ask.word === "string" ? ask.word.toLowerCase().trim() : "";
  // Only our own sentences and a single plain word ever reach the model.
  if (!s || !/^[a-z][a-z'-]{0,29}$/.test(word)) return send(res, 400, { error: "need a sentence id and one word" });
  const given = CATEGORIES.includes(ask.given) ? ask.given : undefined;
  const key = `${s.id} ${word} ${given ?? ""}`;
  if (!rulings.has(key)) {
    if (tooMany(req, "judge")) return send(res, 429, { error: "slow down" });
    if (rulings.size > 5000) rulings.delete(rulings.keys().next().value);
    rulings.set(key, judge(s.text, s.pos, word, given).catch((e) => { console.error(`judge: ${e.name}: ${e.message}`); return null; }));
  }
  const ruling = await rulings.get(key);
  if (!ruling) { rulings.delete(key); return send(res, 503, { error: "the judge is out" }); }
  send(res, 200, ruling);
}

/* ---------- POST /api/coach  { part, text, ... } or { sort: [sentences] }  ->  what js/coach.js asks for ---------- */
async function help(req, res) {
  if (!aiOn) return send(res, 503, { error: "no coach" });
  const job = jobFrom(await readJson(req, 60000));
  if (!job) return send(res, 400, { error: "need a part and its text" });
  if (tooMany(req, "coach")) return send(res, 429, { error: "slow down" });
  const gone = new AbortController();
  res.on("close", () => gone.abort());               // the student pressed Stop, so don't pay for the rest
  const r = await coach(job, gone.signal).catch((e) => { if (!gone.signal.aborted) console.error(`coach: ${e.name}: ${e.message}`); return {}; });
  if (gone.signal.aborted) return;
  if (r.refused) return send(res, 422, { error: "refused" });
  send(res, r.answer ? 200 : 503, r.answer || { error: "the coach is out" });
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://local");
    const route = { "/api/judge": rule, "/api/coach": help }[pathname];
    if (route) return req.method === "POST" ? await route(req, res) : send(res, 405, { error: "POST only" });
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    await serveFile(req, res, pathname === "/" ? "/index.html" : pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, "Something broke"); else res.end();
  }
});

const check = await ready();
aiOn = check.ok;
server.listen(PORT, () => {
  console.log(`Wordsmith: http://localhost:${server.address().port}`);
  console.log(aiOn ? `LLM judge: on (${MODEL})` : `LLM judge: off, because ${check.why}. The built-in judge is handling things.`);
  console.log(`Essay coach: ${aiOn ? "on" : "off, so students get a checklist"}`);
});
