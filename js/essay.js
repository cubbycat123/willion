/* The essay coach's screens: the text, the writing desk, the coach's answer and the finished paragraph.
   What the coach looks for, and how the page asks Claude, is in coach.js. */
(function () {
  "use strict";
  const WS = window.WS, C = window.WS_CONFIG, K = WS.coach, D = WS.store, TEXTS = window.WS_TEXTS || [];
  const { PARTS, ORDER, LEVELS, BLANK } = K;
  const $ = (id) => document.getElementById(id);
  const SHELF = 40, SHOWN = 4;     // how many pieces of writing are kept, and how many the title lists

  let app = null, el, svg, tile;    // lent by app.js
  let piece = null;                 // the writing on the desk
  let asking = null;                // a judgment on its way: { stop, at, job, seen, shown, result }
  let sorting = null;               // a paragraph the coach is sorting into its parts
  let warned = null;                // a text the student has been warned about and may now send anyway
  let timer = 0, waitTimer = 0, saveTimer = 0;

  /* ---------- a piece of writing ----------
     { id, text | work + question + lines, parts, at, done }. `text` is the id of a practice text.
     parts[0] is the thesis. Each paragraph after it adds a point, evidence and analysis: { kind, text, result, best }.
     A result remembers the words it was given for (`of`), so changed words count as not checked. */
  const blank = (kinds) => kinds.map((kind) => ({ kind, text: "", result: null }));
  const sourceOf = (p) => TEXTS.find((t) => t.id === p.text);
  const resultOf = (part) => (part.result && part.result.of === part.text.trim() ? part.result : null);
  const paragraphOf = (i) => (i ? Math.floor((i - 1) / 3) : 0);
  const today = () => TEXTS[(((WS.dayNumber() - 1) % TEXTS.length) + TEXTS.length) % TEXTS.length];
  // Today's text or, once that is finished, the next one the student hasn't written about
  function offer() {
    const done = new Set(shelf().filter((p) => p.done).map((p) => p.text)), from = TEXTS.indexOf(today());
    return TEXTS.map((_, i) => TEXTS[(from + i) % TEXTS.length]).find((t) => !done.has(t.id)) || today();
  }

  function about(p) {
    const t = sourceOf(p);
    if (t) return { t, title: t.title, author: t.author, short: !!t.short, work: `${t.title} by ${t.author} (${t.from})`, question: t.question, passage: t.text, scene: t.intro, verse: !!t.verse };
    const lines = (p.lines || "").trim(), rows = lines.split(/\n/).filter((r) => r.trim());
    return { ...K.names({ work: p.work }), work: p.work || "", question: p.question || "", passage: lines, scene: "", verse: rows.length > 2 && lines.length / rows.length < 60 };
  }
  function jobFor(i) {
    const a = about(piece), at = piece.parts[i], first = 1 + 3 * paragraphOf(i), before = {}, used = [];
    if (i) before.thesis = piece.parts[0].text.trim();
    for (let j = first; j < i; j++) before[piece.parts[j].kind] = piece.parts[j].text.trim();
    piece.parts.forEach((x, j) => { if (x.kind === "point" && j !== i && x.text.trim()) used.push(x.text.trim()); });
    return { part: at.kind, title: a.title, author: a.author, short: a.short, work: a.work, question: a.question, passage: a.passage, scene: a.scene, before, used: used.slice(-12), text: at.text.trim() };
  }

  const whole = (p) => p && typeof p === "object" && Array.isArray(p.parts) && p.parts.length >= 4 && p.parts.length % 3 === 1
    && p.parts.every((x, i) => x && x.kind === (i ? ORDER[1 + ((i - 1) % 3)] : "thesis") && typeof x.text === "string") && (sourceOf(p) || p.work || p.question);
  const shelf = () => D.read().essays.filter(whole);
  function keep() {
    clearTimeout(saveTimer);
    if (!piece) return;
    const rest = shelf().filter((p) => p.id !== piece.id);
    D.save({ essays: (piece.parts.some((x) => x.text.trim()) ? [piece] : []).concat(rest).slice(0, SHELF) });
  }
  function keepSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(keep, 400); }

  /* ---------- small helpers ---------- */
  // Text with its blanks drawn as lines. A blank stays on one line with the marks around it.
  function gaps(node, line) {
    node.textContent = "";
    line.split(/(\s+)/).forEach((word) => {
      if (!/_{2,}/.test(word)) return node.append(word);
      const hold = el("span", "hold");
      word.split(/_{2,}/).forEach((bit, i) => {
        if (i) { const g = el("i", "gap"); g.append(el("span", "sr", "blank")); hold.append(g); }
        hold.append(bit);
      });
      node.append(hold);
    });
    return node;
  }
  // The tile of a part: its category, a check mark if the student checked it alone, or nothing yet
  function badge(r) {
    const n = tile(r && r.level ? r.level : 0);
    if (!r) n.textContent = ""; else if (!r.level) n.innerHTML = svg("t-own");
    return n;
  }
  const button = (cls, text, run) => { const b = el("button", cls, text); b.type = "button"; b.onclick = run; return b; };
  const low = (t) => (/^[A-Z][a-z’]*[\s,]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  const nameOf = (i) => PARTS[piece.parts[i].kind].name + (paragraphOf(i) ? " " + (paragraphOf(i) + 1) : "");
  function book(n, name, small, art) {
    const [first, last] = name.includes(" ") ? app.twoLines(name) : ["", name];
    return `<div class="book t${n}">${svg(art || "d" + n, "mark")}<p class="lock">${first ? `<span>${first}</span>` : ""}<b>${last}</b><small>${small}</small></p></div>`;
  }

  /* ---------- the Essays section of the title ---------- */
  // Rows of dots leave the crowd, and at the end of four of them stand the parts of a paragraph.
  // The others run between the words: how far, for the rows above, between and below them (0: that row stays where it is)
  const LOOSE = [[0.34, 0, 0.62, 0.2, 0], [1, 0, 0.38, 0, 0.7, 0.24], [0.56, 0, 1, 0.42, 0, 0.3], [0.8, 0, 0.3, 0, 1, 0.5], [0.26, 0, 0.5, 0.9, 0]];
  function poster(move) {
    const box = $("posterEssay"), w = box.clientWidth, h = box.clientHeight;
    if (!w || !h || (WS.dots.same(box) && !move)) return;
    if (!box.querySelector(".bit")) ORDER.forEach((k) => { const p = el("p", "bit"); p.append(el("b", "", PARTS[k].name), el("span", "", PARTS[k].short)); box.append(p); });
    const bits = Array.from(box.querySelectorAll(".bit")), size = parseFloat(getComputedStyle(bits[0].firstChild).fontSize);
    const pitch = WS.dots.whole(Math.min(14, Math.max(7.5, h / 27))), cols = Math.ceil(w / pitch), rows = Math.floor(h / pitch + 0.2);
    const edge = Math.round(cols * 0.31), stand = Math.round(cols * 0.56), room = cols - edge;
    const at = bits.map((_, i) => Math.round(((i + 0.5) * rows) / 4 - 0.5)), above = Math.ceil((size * 0.5) / pitch), below = Math.ceil((bits[0].offsetHeight - size * 0.55) / pitch), runs = [], count = [0, 0, 0, 0, 0];
    for (let r = 0; r < rows; r++) {
      const i = at.indexOf(r), gap = at.filter((x) => x < r).length, near = at.some((x) => r >= x - above && r <= x + below);
      const far = near ? 0 : LOOSE[gap][count[gap]++ % LOOSE[gap].length];
      if (i >= 0) runs.push([r, 0, edge - 3], [r, edge, stand - 2]);
      else if (far) runs.push([r, 0, edge - 1 - (r % 3)], [r, edge + ((r * 2) % 3), Math.min(cols - 1, edge + Math.round(far * room))]);
      else runs.push([r, 0, edge - 1]);
    }
    bits.forEach((p, i) => {
      p.style.left = stand * pitch + "px";
      p.style.top = (at[i] + 0.5) * pitch + "px";
      p.classList.toggle("on", !move);
    });
    WS.dots.draw(box, { runs, pitch, edge, move, arrived: (r) => { const i = at.indexOf(r); if (i >= 0) bits[i].classList.add("on"); } });
  }
  let all = false;                  // the whole list, or only the newest
  function front() {
    const list = shelf(), open = list.find((p) => !p.done), t = offer();
    $("esPitch").textContent = K.on ? "The AI coach checks every part and helps you do better." : "Go one step at a time, with a checklist for every part.";
    $("esNote").textContent = K.route === "claude" ? "The coach is Claude, on your own account." : K.on ? "" : "There is no AI here, so you are the coach.";
    $("esNote").hidden = !$("esNote").textContent;
    $("chCoach").hidden = !K.on;
    $("chWho").textContent = K.on ? `The coach is Claude, an AI made by Anthropic. It can be wrong, so check your quotes in the book, and listen to your teacher first. Your writing is saved only in this browser. When you press Check It, Claude reads it.${K.route === "claude" ? " That counts toward your own Claude usage." : ""}`
      : "Here, no AI is connected. You check each part yourself, with a list of four questions. Your writing is saved only in this browser.";
    $("esKeep").hidden = !open;
    if (open) $("esKeepPart").textContent = `(${PARTS[open.parts[open.at].kind].name})`;
    $("esToday").textContent = t === today() ? "Today’s Text " : "New Text ";
    $("esToday").append(el("span", "", `(${t.brief || t.title})`));
    $("esToday").classList.toggle("ghost", !!open);
    $("shelf").hidden = !list.length;
    $("shelfList").textContent = "";
    $("shelfAll").hidden = all || list.length <= SHOWN + 1;
    $("shelfAll").textContent = `Show All ${list.length}`;
    list.slice(0, $("shelfAll").hidden ? SHELF : SHOWN).forEach((p) => {
      const b = button("", "", () => { piece = p; if (p.done) paper(false); else write(p.at); }), row = el("span", "tiles"), s = score(p), a = about(p);
      p.parts.slice(0, 4).forEach((x) => row.append(badge(resultOf(x))));
      row.setAttribute("aria-hidden", "true");
      b.append(row, el("b", "", a.title || a.question), el("span", "", !p.done ? `${PARTS[p.parts[p.at].kind].name} is next` : s.judged ? `${s.sum} out of ${s.max}` : `${s.met} of ${s.checks} checks`));
      const li = el("li"); li.append(b); $("shelfList").append(li);
    });
  }

  /* ---------- the text ---------- */
  function page(node, p, toQuote) {
    const a = about(p);
    node.textContent = "";
    const h = el("h3", "", a.title || a.question);
    h.tabIndex = -1;
    node.append(h);
    const by = [a.author, a.t && a.t.from].filter(Boolean).join(" · "), intro = a.scene || (a.t || !a.title ? "" : a.question);
    if (by) node.append(el("p", "by", by));
    if (intro) node.append(el("p", "intro", intro));
    if (a.passage) {
      const { box, words } = rows(a.passage, a.verse);
      if (toQuote) node.append(el("p", "how", "Tap the first and the last word you want to quote."));
      node.append(box);
      if (toQuote) node.append(picker(box, words));
    }
    if (a.t) {
      const dl = el("dl", "know");
      a.t.words.forEach(([w, means]) => { const d = el("div"); d.append(el("dt", "", w), el("dd", "", means)); dl.append(d); });
      node.append(dl);
    } else node.append(button("btn ghost", !a.title || a.passage ? "Change My Topic" : "Add Lines to Quote", () => own(p)));
  }
  // The lines, word by word. `glue` is what stands before a word when it is quoted together with the one before it.
  function rows(text, verse) {
    const box = el("div", "lines" + (verse ? " verse" : "")), words = [];
    let space = false, glue = "";
    text.split("\n").forEach((row) => {
      if (!row.trim()) { space = true; return; }
      const p = el("p", space ? "space" : ""), cut = row.trim() === "…";
      if (cut) { p.className = "cut"; p.textContent = "…"; glue = " … "; }
      else {
        if (words.length && !glue) glue = verse ? " / " : " ";
        row.split(/(\s+|—)/).forEach((bit) => {
          if (!/[\p{L}\p{N}]/u.test(bit)) { p.append(bit); glue += bit; return; }
          const w = el("span", "w", bit);
          words.push({ node: w, glue });
          glue = "";
          p.append(w);
        });
        glue = "";
      }
      box.append(p);
      space = false;
    });
    return { box, words };
  }
  /* Choosing a quotation: tap a word, then another, or drag across them with a mouse */
  function picker(box, words) {
    let a = -1, b = -1;
    const use = button("btn pick", "", () => { const q = said(); a = b = -1; paint(); insertQuote(q); });
    const said = () => (a < 0 ? "" : words.slice(a, b + 1).map((w, i) => (i ? w.glue : "") + w.node.textContent).join("").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/[“"]/g, "‘").replace(/”/g, "’"));
    function paint() {
      words.forEach((w, i) => w.node.classList.toggle("on", a >= 0 && i >= a && i <= b));
      const q = said();
      use.hidden = !q;
      use.textContent = q.length > 27 ? `Quote “${q.slice(0, 13).trim()} … ${q.slice(-11).trim()}”` : `Quote “${q}”`;
    }
    box.classList.add("pickable");
    box.addEventListener("click", (e) => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && box.contains(sel.anchorNode)) {
        const on = words.map((w, i) => (sel.containsNode(w.node, true) ? i : -1)).filter((i) => i >= 0);
        if (on.length) { [a, b] = [on[0], on[on.length - 1]]; sel.removeAllRanges(); return paint(); }
      }
      const i = words.findIndex((w) => w.node === e.target);
      if (i < 0) return;
      if (a < 0 || b > a) a = b = i; else if (i === a) a = b = -1; else [a, b] = i < a ? [i, a] : [a, i];
      paint();
    });
    paint();
    return use;
  }

  function read(t) {
    const open = shelf().find((p) => p.text === t.id && !p.done);
    if (open) { piece = open; return write(open.at); }
    piece = { id: String(Date.now()), text: t.id, parts: blank(ORDER), at: 0, done: false };
    $("rdKind").textContent = t === today() ? "Today’s text" : "Practice text";
    page($("rdPage"), piece);
    $("rdAsk").textContent = t.question;
    $("rdArt").hidden = t.author !== "William Shakespeare";
    app.show("read");
    art(!app.calm.matches);
    $("rdPage").firstChild.focus({ preventScroll: true });
  }
  function art(move) { if (!$("rdArt").hidden) WS.dots.shakespeare($("rdArt"), move); }

  /* ---------- the student's own topic ---------- */
  const FORM = ["ownWork", "ownAsk", "ownLines", "ownDraft"];
  let editing = null;
  function own(p) {
    quiet();
    editing = p || null;
    $("ownTitle").textContent = p ? "Your topic" : "What are you writing about?";
    $("ownWork").value = p ? p.work || "" : "";
    $("ownAsk").value = p ? p.question || "" : "";
    $("ownLines").value = p ? p.lines || "" : "";
    $("ownDraft").value = "";
    $("ownDraftBox").hidden = !!p || !K.on;
    $("ownStart").textContent = p ? "Save" : "Start Writing";
    $("ownSay").textContent = "";
    app.show("own");
    $(app.touch.matches ? "ownTitle" : "ownWork").focus({ preventScroll: true });
  }
  async function ownDone() {
    const work = $("ownWork").value.trim(), question = $("ownAsk").value.trim(), lines = $("ownLines").value.trim(), draft = $("ownDraftBox").hidden ? "" : $("ownDraft").value.trim(), go = $("ownStart");
    const no = (text, id) => {                // the message stands under the box it is about
      if (id) $(id).closest(".ask").after($("ownSay")); else go.before($("ownSay"));
      $("ownSay").textContent = text;
      $("ownSay").className = "say no";
      if (id) $(id).focus();
    };
    if (sorting) return;
    if (!question) return no("Write your question or topic first.", "ownAsk");
    if (editing) { Object.assign(editing, { work, question, lines }); piece = editing; keep(); return write(piece.at); }
    const p = { id: String(Date.now()), work, question, lines, parts: blank(ORDER), at: 0, done: false };
    if (draft) {
      const mine = (sorting = new AbortController());
      go.textContent = "Sorting Your Paragraph…";
      $("ownSay").textContent = "";
      const got = await K.sort(draft, { signal: mine.signal });
      if (sorting !== mine) return;
      sorting = null;
      go.textContent = "Start Writing";
      if (!got) return no(K.on ? "The coach didn’t answer. Try again, or empty the last box and start with your thesis." : "The coach isn’t available here, so it can’t sort your paragraph. Empty the last box and write one part at a time.");
      p.parts.forEach((x) => (x.text = got[x.kind]));
    }
    piece = p;
    keep();
    write(0);
  }

  /* ---------- the desk ---------- */
  const box = $("draft");
  const here = () => piece.parts[piece.at];
  const task = (kind) => K.partOf(kind, about(piece));      // what this part has to do in this piece
  let helpOn = "starters";

  function write(i, sorry) {
    piece.at = i;
    piece.done = false;
    quiet();
    const at = here(), p = task(at.kind), a = about(piece), r = at.result, name = p.name.toLowerCase();
    $("wName").textContent = a.title || "My own essay";
    pips($("wPips"));
    $("wPart").textContent = nameOf(i);
    $("wJob").textContent = p.job;
    $("wLabel").textContent = "Your " + name;

    // On a phone the text folds away, except when it is time to choose a quotation.
    const quoting = at.kind === "evidence" || at.kind === "analysis";
    page($("wPageIn"), piece, quoting && !!a.passage);
    $("wPageName").textContent = a.t || a.passage ? "Read the text" : "Your topic";
    unfold();

    // What the student already has
    const has = $("wSoFar"), add = (label, text, j) => {
      const d = el("div"), dt = el("dt", "", label), dd = el("dd", "", text);
      if (j !== undefined) { const b = button("edit", "Change", () => write(j)); b.setAttribute("aria-label", `Change your ${label.toLowerCase()}`); dd.append(" ", b); }
      d.append(dt, dd);
      has.append(d);
    };
    has.textContent = "";
    if (a.question && (at.kind === "thesis" || at.kind === "point")) add("Question", a.question);
    const first = 1 + 3 * paragraphOf(i);
    [0, first, first + 1].forEach((j) => { if (j < i && piece.parts[j].text.trim()) add(nameOf(j), piece.parts[j].text, j); });

    // The coach's last tip stays in sight while the student works on it.
    const hint = $("wHint");
    hint.textContent = "";
    hint.hidden = !(r && r.level && r.level < 5 && r.next);
    if (!hint.hidden) { const t = el("p"); t.append(el("b", "", LEVELS[r.level - 1].name + ". "), r.next); hint.append(tile(r.level), t); }

    box.value = at.text;
    box.placeholder = i ? `Write your ${name} here.` : "Write your thesis here, or start with one of the sentences below.";
    aid(at.text.trim() && helpOn === "starters" && r ? "words" : "starters");
    say(sorry || "", !!sorry);
    $("wSelf").hidden = !sorry;
    unsure($("wDelete"));
    app.show("write");
    typed();
    if (app.touch.matches) $("wPart").focus({ preventScroll: true });
    else { box.focus({ preventScroll: true }); box.setSelectionRange(box.value.length, box.value.length); }
  }
  function pips(node) {
    node.textContent = "";
    const first = 1 + 3 * paragraphOf(piece.at);
    [0, first, first + 1, first + 2].forEach((j) => { const r = resultOf(piece.parts[j]); node.append(el("i", r && r.level ? "t" + r.level : r ? "ticked" : j === piece.at ? "now" : "")); });
  }
  function unfold() { $("wPage").open = app.wide.matches || (here().kind === "evidence" && !!about(piece).passage); }
  function say(text, bad) { $("wSay").textContent = text; $("wSay").className = "say" + (bad ? " no" : ""); }

  // After every change: save it, make the box as tall as its text, and name what Enter will do
  function typed() {
    const at = here();
    if (at.text !== box.value) { at.text = box.value; keepSoon(); }
    box.style.height = "auto";
    box.style.height = box.scrollHeight + 4 + "px";
    $("wCheck").textContent = /_{2,}/.test(box.value) ? "Next Blank" : "Check It";
    $("wDelete").hidden = !piece.parts.some((x) => x.text.trim());
  }
  // Selects the next blank after the cursor, so typing fills it in
  function toBlank(from) {
    const all = Array.from(box.value.matchAll(/_{2,}/g)), next = all.find((m) => m.index >= from) || all[0];
    box.focus();
    if (next) box.setSelectionRange(next.index, next.index + next[0].length);
    return !!next;
  }
  function put(text, from, to, cursor) {
    box.value = box.value.slice(0, from) + text + box.value.slice(to);
    typed();
    box.focus();
    box.setSelectionRange(cursor, cursor);
  }
  function insertStarter(line) {
    const v = box.value.trim(), untouched = !v || K.starters(here().kind, about(piece)).some(([, s]) => s === v), from = untouched ? 0 : v.length + 1;
    box.value = untouched ? line : `${v} ${line}`;
    typed();
    toBlank(from);
  }
  function insertWord(word) {
    const from = box.selectionStart, to = box.selectionEnd, v = box.value;
    const text = (from && !/[\s“"(]/.test(v[from - 1]) ? " " : "") + word + (v[to] && /[\p{L}\p{N}_]/u.test(v[to]) ? " " : "");
    put(text, from, to, from + text.length);
  }
  function insertQuote(q) {
    const v = box.value, gap = /([“"])_{2,}([.,!?]?[”"])/.exec(v);
    if (gap) {
      const from = gap.index + 1, to = gap.index + gap[0].length - gap[2].length;
      put(q, from, to, from + q.length);
      if (/_{2,}/.test(box.value)) toBlank(0);
    } else {
      const from = box.selectionStart, to = box.selectionEnd, text = (from && !/[\s(]/.test(v[from - 1]) ? " " : "") + `“${q}”` + (v[to] && /[\p{L}\p{N}_]/u.test(v[to]) ? " " : "");
      put(text, from, to, from + text.length);
    }
    say("");
  }

  /* Help with this part: starters, strong words, or what the coach will look for */
  const AIDS = ["starters", "words", "checks"];
  function aid(which) {
    helpOn = which;
    AIDS.forEach((k) => { const t = $("aid-" + k); t.setAttribute("aria-selected", k === which); t.tabIndex = k === which ? 0 : -1; });
    const p = task(here().kind), out = $("aidBox"), ul = el("ul", which);
    out.setAttribute("aria-labelledby", "aid-" + which);
    out.textContent = "";
    if (which === "starters") K.starters(here().kind, about(piece)).forEach(([use, line]) => {
      const b = button("", "", () => insertStarter(line)), li = el("li");
      b.append(el("small", "", use), gaps(el("span"), line));
      li.append(b); ul.append(li);
    });
    if (which === "words") p.words.forEach(([w, means]) => {
      const b = button("", "", () => insertWord(w)), li = el("li");
      b.append(el("b", "", w), el("span", "", means));
      li.append(b); ul.append(li);
    });
    if (which === "checks") p.checks.forEach((c) => { const li = el("li"); li.append(el("b", "", c.label), el("span", "", c.tip)); ul.append(li); });
    out.append(ul);
  }

  /* ---------- checking ---------- */
  function submit() {
    if (/_{2,}/.test(box.value)) { toBlank(box.selectionEnd); return say("Type your own idea in the blank."); }
    typed();
    say("");
    $("wSelf").hidden = true;
    const at = here(), job = jobFor(piece.at), stop = K.check(job);
    if (stop && !(stop.soft && warned === job.text)) {
      warned = stop.soft ? job.text : null;
      say(stop.message + (stop.soft ? " To go on without a change, press Check It again." : ""), true);
      box.focus();
      if (stop.to) box.setSelectionRange(stop.from, stop.to);
      WS.sound.no();
      return;
    }
    keep();
    const old = resultOf(at);
    if (old && old.level) { openMark(job); return land(old, true); }        // nothing has changed, so neither has the answer
    if (K.on) judge(job); else selfCheck(job);
  }

  const SORRY = {
    rate_limited: "The coach is busy. Wait a minute, then press Check It again.",
    session_expired: "Sign in to Claude again, then press Check It.",
    refused: "The coach can’t judge this text. Change it, then try again."
  };
  async function judge(job) {
    const stop = new AbortController(), mine = (asking = { stop, at: piece.at, job, seen: [], shown: 0, result: null });
    openMark(job);
    try {
      const r = await K.ask(job, { signal: stop.signal, onChecks: (seen) => { if (asking === mine) { mine.seen = seen; drip(); } } });
      if (asking !== mine) return;
      mine.seen = r.checks;
      mine.result = r;
      drip();
    } catch (e) {
      if (asking !== mine) return;
      quiet();
      if (e.code === "cancelled") return write(mine.at);
      if (!K.on) return selfCheck(job, e.code === "not_granted" ? "The coach needs your permission to use Claude. Reload the page if you want to allow it. Until then, check your work with this list." : "The coach isn’t available here, so check your work with this list.");
      write(mine.at, e.reason === "usage_limit" ? "You have reached your Claude limit for now. Try again later." : SORRY[e.code] || "The coach didn’t answer. Your text is safe. Press Check It to try again.");
    }
  }
  // The checks land one after another, even if they all arrive at once.
  function drip() {
    if (timer || !asking) return;
    const m = asking, step = () => {
      timer = 0;
      if (asking !== m) return;
      const c = m.shown < 4 && m.seen[m.shown];
      if (c) {
        paintCheck(m.shown++, c);
        if (c.met) WS.sound.floor(m.shown + 1); else WS.sound.floor(1);
        timer = setTimeout(step, app.calm.matches ? 0 : m.shown === 4 ? 650 : 430);
      } else if (m.result) { asking = null; land(m.result); }
    };
    step();
  }
  function quiet() {                       // stops whatever the coach is doing
    if (asking) { const m = asking; asking = null; m.stop.abort(); }
    if (sorting) { sorting.abort(); sorting = null; }
    clearTimeout(timer); clearInterval(waitTimer);
    timer = 0;
  }

  function openMark(job) {
    const p = task(job.part), name = p.name.toLowerCase(), tips = p.checks.map((c) => c.tip), list = $("mChecks");
    warned = null;
    $("mStage").className = "stage t0";
    $("mStack").innerHTML = book(0, "Reading…", `The coach looks at your ${name}.`);
    $("mStack").style.setProperty("--n", 0);
    $("mCard").className = "ruling waiting";
    $("mSay").textContent = `The coach is reading your ${name}.`;
    $("mText").textContent = job.text;
    $("mWhy").hidden = true;
    list.textContent = "";
    p.checks.forEach((c) => { const li = el("li"), d = el("div"); li.append(el("span", "box"), d); d.append(el("b", "", c.label), el("p")); list.append(li); });
    let k = 0;
    const tip = () => { $("mLine").textContent = "Tip: " + low(tips[k++ % tips.length]); };
    tip();
    clearInterval(waitTimer);
    waitTimer = setInterval(tip, 7000);
    $("mLater").hidden = true;
    const again = $("mAgain"), go = $("mGo");
    again.textContent = "Stop"; again.className = "btn ghost"; again.onclick = () => { quiet(); write(piece.at); };
    go.hidden = true;
    app.show("mark");
    resize("mark");
  }
  function paintCheck(i, c) {
    const li = $("mChecks").children[i];
    li.className = c.met ? "yes" : "no";
    li.firstChild.innerHTML = svg(c.met ? "i-yes" : "i-x") + `<span class="sr">${c.met ? "Done: " : "Missing: "}</span>`;
    li.querySelector("p").textContent = c.note || "";
  }

  const nextOpen = () => piece.parts.findIndex((x) => !resultOf(x));
  /* The answer: the books slide up to the category, then the reasons follow */
  function land(r, again) {
    const i = piece.at, at = here(), l = LEVELS[r.level - 1], perfect = r.level === 5, job = jobFor(i);
    clearInterval(waitTimer);
    const old = at.best && at.best.result, up = !again && old ? r.points - old.points : 0;
    if (!again) at.result = { ...r, of: job.text };
    if (!at.best || r.points >= at.best.result.points) at.best = { text: job.text, result: at.result };
    keep();
    r.checks.forEach((c, k) => paintCheck(k, c));

    const path = r.level < 3 ? [r.level] : [3, 4, 5].filter((n) => n <= r.level), stack = $("mStack");
    stack.innerHTML = book(0, "Reading…", "") + path.map((n) => book(n, LEVELS[n - 1].name, `${LEVELS[n - 1].points} points${n === r.level && up > 0 ? `, up ${up}` : ""}`)).join("");
    void stack.offsetHeight;
    stack.style.setProperty("--n", path.length);
    $("mStage").className = `stage landed t${r.level}`;

    $("mCard").className = "ruling";
    $("mLine").textContent = r.line;
    $("mSay").textContent = `${nameOf(i)}: ${l.name}, ${r.points} points.`;
    let text = job.text;
    $("mText").textContent = text;
    $("mNextBox").hidden = !r.next;
    $("mNextHead").textContent = perfect ? "For your next part" : "Do this next";
    $("mNext").textContent = r.next;

    // Word swaps: one tap puts the stronger word in the text, another takes it out again
    const on = new Set(), list = $("mSwaps"), now = $("mNow");
    list.textContent = "";
    now.hidden = true;
    r.swaps.forEach((s) => {
      const b = button("swap", "", () => {
        if (on.has(s)) on.delete(s); else on.add(s);
        b.setAttribute("aria-pressed", on.has(s));
        text = Array.from(on).reduce(K.swap, job.text);
        marked(now, text, Array.from(on));
        now.hidden = !on.size;
      }), li = el("li");
      b.append(el("s", "", s.from));
      b.insertAdjacentHTML("beforeend", svg("i-to"));
      b.append(el("b", "", s.to));
      b.setAttribute("aria-pressed", "false");
      b.setAttribute("aria-label", `Use “${s.to}” in place of “${s.from}”`);
      li.append(b, el("span", "", s.why));
      list.append(li);
    });
    $("mSwapBox").hidden = !r.swaps.length;

    // An earlier version that did better is only one tap away.
    const lost = at.best.result.points > r.points;
    $("mBetterBox").hidden = !r.better && !lost;
    $("mBetterIn").hidden = true;
    $("mShow").hidden = false;
    if (lost) {
      const best = at.best;
      $("mShow").textContent = `Go back to your ${LEVELS[best.result.level - 1].name} version`;
      $("mShow").onclick = () => { at.text = best.text; at.result = best.result; openMark(jobFor(i)); land(best.result, true); };
    } else {
      $("mShow").textContent = "Show a stronger version";
      gaps($("mBetter"), r.better);
      $("mShow").onclick = () => { $("mBetterIn").hidden = false; $("mShow").hidden = true; };
      $("mUse").textContent = /_{2,}/.test(r.better) ? "Use It and Fill in the Blank" : "Use This Version";
      $("mUse").onclick = () => { at.text = r.better; write(i); if (!toBlank(0)) box.setSelectionRange(box.value.length, box.value.length); };
    }
    $("mLater").hidden = false;

    const take = () => { if (text !== job.text) { at.text = text; if (at.result) at.result = { ...at.result, of: text.trim() }; keep(); } };
    buttons(perfect, () => { if (text !== job.text) { at.text = text; keep(); } write(i); }, take);

    if (!again) {
      WS.sound.land(r.level);
      WS.sound.stamp();
      if (perfect) WS.confetti(PARTS[at.kind].name, $("mStage"));
    }
    setTimeout(() => { if (app.screen === "mark") $(app.touch.matches ? "mLine" : perfect ? "mGo" : "mAgain").focus({ preventScroll: true }); }, app.calm.matches ? 0 : 500);
  }
  // The text with its new words in bold
  function marked(node, text, swaps) {
    const spots = swaps.map((s) => K.find(text, s.to)).filter(Boolean).sort((a, b) => a[0] - b[0]);
    let from = 0;
    node.textContent = "";
    spots.forEach(([a, b]) => { if (a < from) return; node.append(text.slice(from, a), el("b", "", text.slice(a, b))); from = b; });
    node.append(text.slice(from));
  }
  function buttons(ready, change, before) {
    const again = $("mAgain"), go = $("mGo");
    const to = () => { const i = piece.at, n = nextOpen(); return n < 0 || (n === i && i === piece.parts.length - 1) ? -1 : n === i ? i + 1 : n; };
    again.textContent = ready ? "Change It" : "Try Again";
    again.className = "btn" + (ready ? " ghost" : "");
    again.onclick = change;
    go.hidden = false;
    go.textContent = to() < 0 ? "Finish" : "Next: " + PARTS[piece.parts[to()].kind].name;
    go.className = "btn" + (ready ? "" : " ghost");
    go.onclick = () => { if (before) before(); const n = to(); if (n < 0) paper(true); else write(n); };
    if (ready) again.before(go); else go.before(again);
  }

  /* Without an AI: the same four checks, ticked by the student. No points, because nobody has judged anything. */
  function selfCheck(job, why) {
    const i = piece.at, at = here(), p = task(at.kind), name = p.name.toLowerCase(), old = at.result && at.result.ticks, ticks = new Set(old || []);
    openMark(job);
    clearInterval(waitTimer);
    $("mStage").className = "stage self";
    $("mStack").innerHTML = book(0, "Your turn", `Check your ${name} yourself.`, "d-own");
    $("mCard").className = "ruling self";
    $("mSay").textContent = "";
    $("mWhy").textContent = why || "";
    $("mWhy").hidden = !why;
    $("mLine").textContent = `Read your ${name} again. What does it already do?`;
    const list = $("mChecks"), save = () => { at.result = { of: job.text, ticks: Array.from(ticks) }; keep(); };
    list.textContent = "";
    p.checks.forEach((c) => {
      const li = el("li"), b = button("", "", () => { if (ticks.has(c.id)) ticks.delete(c.id); else { ticks.add(c.id); WS.sound.floor(ticks.size + 1); } save(); paint(); }), d = el("span", "says"), mark = el("span", "box");
      const paint = () => { const on = ticks.has(c.id); li.className = on ? "yes" : ""; mark.innerHTML = on ? svg("i-yes") : ""; b.setAttribute("aria-pressed", on); };
      d.append(el("b", "", c.label), el("span", "", c.tip));
      b.append(mark, d); li.append(b); list.append(li);
      paint();
    });
    save();
    const weak = K.weak(job.text), out = $("mSwaps");
    out.textContent = "";
    weak.forEach((w) => { const li = el("li", "plain"); li.append(el("b", "", `“${w.from}”`), el("span", "", ` Could you do better? ${w.to.length > 1 ? "Try " + w.to.join(", ") + "." : "Try this: " + w.to[0] + "."}`)); out.append(li); });
    $("mSwapBox").hidden = !weak.length;
    $("mNextBox").hidden = $("mBetterBox").hidden = true;
    $("mLater").hidden = !weak.length;
    buttons(true, () => write(i));
    setTimeout(() => { if (app.screen === "mark") $("mLine").focus({ preventScroll: true }); }, 0);
  }

  /* Deleting takes two presses. */
  function unsure(b) { b.dataset.sure = ""; b.textContent = `Delete This ${piece.parts.length > 4 ? "Essay" : "Paragraph"}`; }
  function remove(b) {
    if (!b.dataset.sure) { b.dataset.sure = "yes"; b.textContent = "Press Again to Delete"; return; }
    D.save({ essays: D.read().essays.filter((p) => p.id !== piece.id) });
    piece = null;
    app.title("essays");
  }

  /* ---------- the finished paragraph ---------- */
  function score(p) {
    const rs = p.parts.map(resultOf), judged = rs.every((r) => r && r.level);
    return { judged, sum: rs.reduce((n, r) => n + ((r && r.points) || 0), 0), max: p.parts.length * 100, checks: p.parts.length * 4, met: rs.reduce((n, r) => n + (!r ? 0 : r.ticks ? r.ticks.length : r.checks.filter((c) => c.met).length), 0) };
  }
  const QUIP = {
    1: "A good start. Choose one part below and change it.",
    2: "You are on your way. Read the tips, then try one part again.",
    3: "Your ideas are clear. Now make them more exact.",
    4: "Strong, clear writing. One or two parts could go deeper.",
    5: "Every part does its job. The coach has nothing left to say, and that is rare."
  };
  function essay(p) {
    const t = p.parts.map((x) => x.text.trim()), out = [t[0]];
    for (let i = 1; i < t.length; i += 3) out.push(t.slice(i, i + 3).filter(Boolean).join(" "));
    return out.filter(Boolean).join("\n\n");
  }
  function paper(isNew) {
    const a = about(piece), s = score(piece), rank = K.rankOf(s.sum / piece.parts.length), n = s.judged ? rank.n : 0;
    piece.done = true;
    keep();
    $("pField").className = "verdict " + (n ? "t" + n : "self");
    $("pMark").setAttribute("href", n ? "#d" + n : "#d-own");
    $("pKind").textContent = a.title || a.question;
    $("pTotal").textContent = s.judged ? s.sum : s.met;
    $("pMax").textContent = s.judged ? `out of ${s.max}` : `of ${s.checks} checks`;
    const [first, last] = app.twoLines(s.judged ? rank.name : "Paragraph Finished");
    $("pRank").textContent = "";
    $("pRank").append(el("span", "", first + " "), el("b", "", last));
    $("pQuip").textContent = s.judged ? QUIP[n] : "Read it aloud once. Your ear finds mistakes that your eyes miss.";
    const list = $("pParts");
    list.textContent = "";
    piece.parts.forEach((x, i) => {
      const r = resultOf(x), li = el("li"), head = el("p", "got");
      head.append(el("b", "", nameOf(i)), el("span", "n", r && r.points ? r.points : r && r.ticks ? `${r.ticks.length} of 4` : "not checked"));
      li.append(badge(r), head, el("p", "text", x.text), button("edit", r && r.level === 5 ? "Change" : "Make it better", () => write(i)));
      list.append(li);
    });
    $("pShare").hidden = !s.judged;
    $("pBox").hidden = true;
    $("pModel").hidden = !a.t;
    $("pModel").open = false;
    if (a.t) example($("pExample"), a.t.example);
    unsure($("pDelete"));
    app.show("paper");
    if (isNew) { WS.sound.land(n || 3); setTimeout(() => { if (app.screen === "paper") $("pRank").focus({ preventScroll: true }); }, 60); }
  }
  function example(node, ex) {
    node.textContent = "";
    ORDER.forEach((k) => { const li = el("li"), head = el("p", "got"); head.append(el("b", "", PARTS[k].name)); li.append(head, el("p", "text", ex[k])); node.append(li); });
  }
  function shareText() {
    const s = score(piece), face = piece.parts.map((x) => LEVELS[resultOf(x).level - 1].emoji), link = app.address(), lines = [`${C.name} Essays  ${s.sum}/${s.max}`];
    for (let i = 1; i < face.length; i += 3) lines.push(`${i === 1 ? `Thesis ${face[0]}  ` : ""}PEA ${face.slice(i, i + 3).join("")}`);
    return lines.concat(`Writing level: ${K.rankOf(s.sum / piece.parts.length).name}`, link ? link.replace(/#.*$/, "") + "#essays" : "").filter(Boolean).join("\n");
  }

  /* ---------- wiring ---------- */
  function resize(screen) {
    if (screen === "title" && !$("posterEssay").hidden) poster(false);
    if (screen === "read") art(false);
    if (screen === "mark") $("mStage").style.setProperty("--ph", $("mStage").clientHeight + "px");
    if (screen === "write") { box.style.height = "auto"; box.style.height = box.scrollHeight + 4 + "px"; }
  }
  function rest() {                        // leaving our screens
    if (!app) return;
    quiet();
    const p = piece;
    if (p && p.parts.length > 4 && p.parts.slice(-3).every((x) => !x.text.trim())) { p.parts.length -= 3; p.at = p.parts.length - 1; }
    if (p) p.done = p.parts.every(resultOf);
    if (p && app.screen !== "read" && app.screen !== "own") keep();
    piece = null;
  }
  function start(kit) {
    app = kit;
    ({ el, svg, tile } = kit);
    K.connect(() => { if (app.screen === "title" && !$("frontEssays").hidden) front(); });

    $("esKeep").onclick = () => { piece = shelf().find((p) => !p.done); write(piece.at); };
    $("esToday").onclick = () => read(offer());
    $("shelfAll").onclick = () => { all = true; front(); $("shelfList").children[SHOWN].firstChild.focus({ preventScroll: true }); };
    $("esOwn").onclick = () => own();
    $("rdStart").onclick = () => write(0);
    $("rdOther").onclick = () => { read(TEXTS[(TEXTS.findIndex((t) => t.id === piece.text) + 1) % TEXTS.length]); };
    $("ownForm").onsubmit = (e) => { e.preventDefault(); ownDone(); };
    $("work").onsubmit = (e) => { e.preventDefault(); WS.sound.wake(); submit(); };
    box.addEventListener("input", () => { typed(); if (warned !== null) { warned = null; say(""); } });
    box.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!e.repeat) submit(); } });
    $("wSelf").onclick = () => { typed(); selfCheck(jobFor(piece.at)); };
    AIDS.forEach((k, i) => {
      $("aid-" + k).onclick = () => aid(k);
      $("aid-" + k).onkeydown = (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); const to = AIDS[(i + d + AIDS.length) % AIDS.length]; aid(to); $("aid-" + to).focus(); } };
    });
    // A tap on a word or starter must not close the keyboard.
    $("aidBox").addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
    app.wide.addEventListener("change", () => { if (app.screen === "write") unfold(); });

    $("pCopy").onclick = () => app.copy(essay(piece), $("pCopy"), $("pBox"));
    $("pShare").onclick = () => app.copy(shareText(), $("pShare"), $("pBox"));
    $("pMore").onclick = () => { const i = piece.parts.length; piece.parts.push(...blank(ORDER.slice(1))); write(i); };
    ["pDelete", "wDelete"].forEach((id) => ($(id).onclick = () => remove($(id))));

    // How the coach works
    const m = TEXTS[0];
    example($("chParts"), m.example);
    LEVELS.slice().reverse().forEach((l) => {
      const li = el("li"), head = el("p", "got");
      head.append(el("b", "", l.name), el("span", "n", l.points + " points"));
      li.append(tile(l.n), head, el("p", "", l.note));
      $("chScale").append(li);
    });
    addEventListener("pagehide", () => { if (piece && saveTimer) keep(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden && piece && saveTimer) keep(); });
  }

  WS.essay = {
    open(id) { read(TEXTS.find((t) => t.id === id) || today()); },
    start, front, poster, rest, resize, shareText, essayText: () => essay(piece),
    // A new version of the page reloads it. These two bring the student back to the same sentence.
    where() {
      const s = app && app.screen;
      if (s === "read") return { read: piece.text };
      if (s === "own") return { own: FORM.map((id) => $(id).value), edit: editing ? editing.id : "" };
      if (!piece || !["write", "mark", "paper"].includes(s)) return null;
      keep();
      return { id: piece.id, done: s === "paper" };
    },
    resume(at) {
      if (!at) return false;
      const t = TEXTS.find((x) => x.id === at.read), p = shelf().find((x) => x.id === (at.id || at.edit));
      if (at.read) { if (t) read(t); return !!t; }
      if (at.own) { own(p); FORM.forEach((id, i) => ($(id).value = at.own[i] || "")); return true; }
      if (!p) return false;
      piece = p;
      if (at.done) paper(false); else write(p.at);
      return true;
    },
    get state() { return { piece, asking, warned, route: K.route }; }
  };
})();
