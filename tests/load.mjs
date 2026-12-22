// Runs the browser scripts inside Node, so the judge can be tested without a browser.
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
export function load(files = ["js/config.js", "js/sentences.js", "data/lexicon.js", "data/fits.js", "data/meanings.js", "js/judge.js", "js/store.js"], globals = {}) {
  const w = { console, ...globals };
  w.window = w;
  const ctx = vm.createContext(w);
  for (const f of files) vm.runInContext(fs.readFileSync(root + f, "utf8"), ctx, { filename: f });
  return ctx;
}
export const read = (f) => fs.readFileSync(root + f, "utf8");
