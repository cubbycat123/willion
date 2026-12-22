/* Serves the game, and gives it an LLM judge when Anthropic credentials are available.
     npm install && npm start
   Without credentials it still serves the game, which then uses its built-in judge. */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { MODEL, judge, ready } from "./judge.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const PER_MINUTE = Number(process.env.JUDGE_PER_MINUTE || 30);      // rulings per visitor
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
const PUBLIC = /^\/(index\.html|(css|js|data|fonts)\/[\w.-]+)$/;     // nothing else in this folder is served
const gzip = promisify(zlib.gzip);

const box = vm.createContext({ window: {} });
vm.runInContext(await fs.readFile(path.join(ROOT, "js/sentences.js"), "utf8"), box);
const SENTENCES = new Map(box.window.WS_SENTENCES.map((s) => [s.id, s]));

let judgeOn = false;

/* ---------- static files ---------- */
const files = new Map();
async function serveFile(req, res, name) {
  if (!PUBLIC.test(name)) return send(res, 404, "Not found");
  const file = path.join(ROOT, name), stat = await fs.stat(file).catch(() => null);
  if (!stat || !stat.isFile()) return send(res, 404, "Not found");
  const stamp = `${stat.mtimeMs}-${judgeOn}`;
  let f = files.get(name);
  if (!f || f.stamp !== stamp) {
    let body = await fs.readFile(file);
    if (name === "/js/config.js" && judgeOn) body = Buffer.concat([body, Buffer.from('\nwindow.WS_CONFIG.judgeEndpoint = "/api/judge";\n')]);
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

/* ---------- POST /api/judge  { id, word, given? }  ->  { valid, score, reaction } ---------- */
const rulings = new Map(), visits = new Map();
function tooMany(req) {
  const who = (process.env.TRUST_PROXY && String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()) || req.socket.remoteAddress;
  const minute = Math.floor(Date.now() / 60000), v = visits.get(who);
  if (visits.size > 5000) visits.clear();
  if (!v || v.minute !== minute) { visits.set(who, { minute, n: 1 }); return false; }
  return ++v.n > PER_MINUTE;
}
async function readJson(req) {
  let text = "";
  for await (const part of req) { text += part; if (text.length > 2000) return null; }
  try { return JSON.parse(text); } catch { return null; }
}
async function rule(req, res) {
  if (!judgeOn) return send(res, 503, { error: "no judge" });
  const ask = await readJson(req), s = ask && SENTENCES.get(Number(ask.id));
  const word = ask && typeof ask.word === "string" ? ask.word.toLowerCase().trim() : "";
  // Only our own sentences and a single plain word ever reach the model.
  if (!s || !/^[a-z][a-z'-]{0,29}$/.test(word)) return send(res, 400, { error: "need a sentence id and one word" });
  const given = Number.isInteger(ask.given) && ask.given >= 0 && ask.given <= 100 ? ask.given : undefined;
  const key = `${s.id} ${word} ${given ?? ""}`;
  if (!rulings.has(key)) {
    if (tooMany(req)) return send(res, 429, { error: "slow down" });
    if (rulings.size > 5000) rulings.delete(rulings.keys().next().value);
    rulings.set(key, judge(s.text, s.pos, word, given).catch((e) => { console.error(`judge: ${e.name}: ${e.message}`); return null; }));
  }
  const ruling = await rulings.get(key);
  if (!ruling) { rulings.delete(key); return send(res, 503, { error: "the judge is out" }); }
  send(res, 200, ruling);
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://local");
    if (pathname === "/api/judge") return req.method === "POST" ? await rule(req, res) : send(res, 405, { error: "POST only" });
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    await serveFile(req, res, pathname === "/" ? "/index.html" : pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, "Something broke"); else res.end();
  }
});

const check = await ready();
judgeOn = check.ok;
server.listen(PORT, () => {
  console.log(`Wordsmith: http://localhost:${server.address().port}`);
  console.log(judgeOn ? `LLM judge: on (${MODEL})` : `LLM judge: off, because ${check.why}. The built-in judge is handling things.`);
});
