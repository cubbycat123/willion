/* The game: four screens (title, round, reveal, summary) and the state that moves between them.
   The title has two sections, Words and Essays. The essay coach behind the second one lives in essay.js. */
(function () {
  "use strict";
  const WS = window.WS, C = window.WS_CONFIG, J = WS.judge, D = WS.store;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const SENTENCE = Object.fromEntries(window.WS_SENTENCES.map((s) => [s.id, s]));
  const BLANK = "______", LEAD = 550;     // ms before the clock starts, so the sentence can land first
  const twoLines = (name) => [name.split(" ").slice(0, -1).join(" "), name.split(" ").pop()];
  const LEVEL = ["Out of Time"].concat(WS.TIERS.map((t) => t.name)).map(twoLines);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const touch = matchMedia("(pointer: coarse)");
  const framed = self !== top;            // embedded in another page, as on claude.ai
  const wide = matchMedia("(min-width: 900px), (min-width: 560px) and (max-height: 480px)");    // two columns, as in style.css

  let screen = "";
  let game = null;       // { mode, day, ids, rounds, used, end } for the game being played
  let round = null;      // the live round: { s, ctx, end, paused, over }
  let climb = null;      // the live reveal

  /* ---------- small helpers ---------- */
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const svg = (id, cls) => `<svg${cls ? ` class="${cls}"` : ""} aria-hidden="true"><use href="#${id}"/></svg>`;
  const tile = (t) => { const n = el("span", "tile t" + t); n.innerHTML = svg("t" + t); return n; };
  const totalOf = (rounds) => rounds.reduce((sum, r) => sum + r.score, 0);
  const rankOf = (rounds) => WS.rankOf(totalOf(rounds) / rounds.length);
  // A game is one paragraph about one text. In the list of texts it may have a shorter name
  const nameOf = (id) => { const t = (window.WS_TEXTS || []).find((x) => x.id === SENTENCE[id].of); return t ? J.cap(t.brief || t.title) : ""; };
  // The results of a day, unless they are from an older version of the game with other sentences
  const resultsOf = (day) => { const d = D.read().days[day]; return d && Array.isArray(d.rounds) && d.rounds.length && d.rounds.every((r) => SENTENCE[r.id]) ? d : null; };
  const persist = () => { if (game && game.mode === "daily") D.save({ game }); };

  function show(name) {
    screen = name;
    root.dataset.screen = name;
    document.querySelectorAll(".screen").forEach((m) => (m.hidden = m.id !== name));
    scrollTo(0, 0);
  }
  // The two halves of a sentence, with "a" turned into "an" where the word needs it.
  function halves(s, word) {
    let [a, b] = s.text.split(BLANK);
    if (word && / a $/.test(a)) a = a.slice(0, -2) + WS.article(word) + " ";
    return [J.nice(a), J.nice(b)];
  }
  function finished(node, r) {
    const [a, b] = halves(SENTENCE[r.id], r.ok ? r.word : "");
    node.textContent = "";
    const gap = r.ok ? el("b", "", r.word) : el("span", "gap");
    if (!r.ok) gap.innerHTML = "&nbsp;";
    node.append(a, gap, b);
  }
  // A dictionary line: the word, then what it means
  function gloss(node, id, word) {
    node.textContent = "";
    node.append(el("b", "", word), " " + WS.meaning(id, word));
    return node;
  }
  // Largest font size at which `node` still fits the width of its parent.
  function fitWidth(node, room) {
    node.style.fontSize = "";
    const range = document.createRange();
    range.selectNodeContents(node);
    const need = range.getBoundingClientRect().width;
    if (need > room) node.style.fontSize = Math.floor((parseFloat(getComputedStyle(node).fontSize) * room) / need * 10) / 10 + "px";
  }
  // Behind a Perfect word: lines of dots in every direction, turning slowly
  const RAYS = `<svg class="rays" viewBox="-100 -100 200 200" aria-hidden="true"><path d="${Array.from({ length: 36 }, (_, i) => { const x = Math.cos((i * Math.PI) / 18), y = Math.sin((i * Math.PI) / 18); return `M${(x * 14).toFixed(2)} ${(y * 14).toFixed(2)}L${(x * 100).toFixed(2)} ${(y * 100).toFixed(2)}`; }).join("")}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-dasharray=".001 3.6"/></svg>`;
  function bookHtml(t, extra) {
    const [first, last] = LEVEL[t];
    return `<div class="book t${t}">${extra || ""}${svg("d" + t, "mark")}<p class="lock${first ? " two" : ""}">${first ? `<span>${first}</span>` : ""}<b>${last}</b>${t ? `<small>${WS.TIERS[t - 1].points} points</small>` : ""}</p></div>`;
  }

  /* ---------- how much screen the keyboard leaves us ---------- */
  let tallest = 0, lastW = 0;
  function view() {
    const vv = window.visualViewport, usable = vv && Math.abs(vv.scale - 1) < 0.05;
    const h = usable ? vv.height : innerHeight, top = usable ? vv.offsetTop : 0;
    if (innerWidth !== lastW) { lastW = innerWidth; tallest = 0; }
    tallest = Math.max(tallest, h, innerHeight);
    return { h, top, keyboard: h < tallest - 120 };
  }
  function onResize() {
    const v = view();
    root.style.setProperty("--vh", v.h + "px");
    root.style.setProperty("--vt", v.top + "px");
    if (screen === "title") [$("poster"), $("posterEssay")].forEach((n) => n.hidden || n.style.setProperty("--ph", n.clientHeight + "px"));
    WS.essay.resize(screen);
    if (screen === "round") fitRound();
    if (screen === "reveal" && climb) layoutReveal();
  }
  addEventListener("resize", onResize);
  if (window.visualViewport) { visualViewport.addEventListener("resize", onResize); visualViewport.addEventListener("scroll", onResize); }

  /* ---------- title ---------- */
  // One word per category, lowest first
  const DEMO = ["melts", "betokens", "shows", "suggests", "symbolizes"];
  let demoTimer = 0;
  function demo(i) {
    clearTimeout(demoTimer);
    const p = $("poster");
    if (!p.dataset.ready) {
      p.dataset.ready = "1";
      $("posterStack").innerHTML = DEMO.map((_, k) => bookHtml(k + 1)).join("");
    }
    const put = (k) => {
      p.className = "poster t" + (k + 1);
      $("posterStack").style.setProperty("--n", k);
    };
    if (calm.matches) { put(4); $("demoWord").textContent = DEMO[4]; return; }
    const word = DEMO[i], out = $("demoWord");
    let n = 0;
    const type = () => {
      if (screen !== "title" || section !== "words") return;
      out.textContent = word.slice(0, ++n);
      if (n < word.length) demoTimer = setTimeout(type, 62);
      else { put(i); demoTimer = setTimeout(() => demo((i + 1) % DEMO.length), i === DEMO.length - 1 ? 3600 : 2300); }
    };
    out.textContent = "";
    demoTimer = setTimeout(type, i ? 60 : 420);
  }

  const SECTIONS = ["words", "essays"];
  let section = "words";
  function title(to) {
    stopAll();
    if (SECTIONS.includes(to)) section = to;
    show("title");
    const essays = section === "essays";
    $("poster").hidden = $("frontWords").hidden = essays;
    $("posterEssay").hidden = $("frontEssays").hidden = !essays;
    [["navWords", !essays], ["navEssays", essays]].forEach(([id, on]) => (on ? $(id).setAttribute("aria-current", "page") : $(id).removeAttribute("aria-current")));
    if (essays ? location.hash !== "#essays" : location.hash === "#essays") try { history.replaceState(null, "", "#" + section); } catch (e) { /* the address is only a convenience */ }
    if (D.read().section !== section) D.save({ section });
    refreshTitle();
    onResize();
    if (essays) { WS.essay.front(); WS.essay.poster(!calm.matches); } else demo(0);
  }
  // The address decides, so each section can be bookmarked and sent. Without a name it means the words.
  addEventListener("hashchange", () => {
    const to = location.hash.slice(1) || "words";
    if (SECTIONS.includes(to) && (screen !== "title" || to !== section)) title(to);
  });
  function openDaily() {
    const g = D.read().game;
    return g && g.mode === "daily" && g.day === WS.dayNumber() && Array.isArray(g.ids) && Array.isArray(g.rounds) && g.ids.every((id) => SENTENCE[id]) ? g : null;
  }
  function refreshTitle() {
    const d = D.read(), n = WS.dayNumber(), done = resultsOf(n), open = openDaily();
    $("dateline").textContent = `No. ${n} · ` + new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    const b = $("playDaily");
    b.textContent = done ? "See Today’s Results" : open ? "Resume Daily" : "Play Daily";
    if (!done) b.append(" ", el("span", "", open ? `(Round ${Math.min(open.rounds.length + 1, open.ids.length)} of ${open.ids.length})` : `(${WS.dailyIds(n).length} Rounds)`));
    b.classList.toggle("ghost", !!done);
    $("playEndless").classList.toggle("ghost", !done);
    $("tonight").hidden = !done;
    if (done) $("tonight").textContent = `Next daily in ${countdown()}`;
    $("stats").hidden = !d.games;
    $("stStreak").textContent = d.lastDay >= n - 1 ? d.streak : 0;
    $("stBest").textContent = d.best;
    $("stPractice").textContent = d.bestPractice;
  }
  function countdown() {
    const m = Math.max(1, Math.ceil(WS.msToMidnight() / 6e4));
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  }
  setInterval(() => {
    if (document.hidden) return;
    if (screen === "title") refreshTitle();
    if (screen === "summary" && shown) notes();
  }, 20000);

  function startDaily() {
    const n = WS.dayNumber(), done = resultsOf(n), open = openDaily();
    if (done) return summary({ mode: "daily", day: n, rounds: done.rounds, record: done.record }, false);
    if (!open) return begin({ mode: "daily", day: n, ids: WS.dailyIds(n) });
    game = open;
    if (game.end && Date.now() >= game.end) {
      round = { s: SENTENCE[game.ids[game.rounds.length]], ctx: freshCtx(), over: false };
      return finish({ ok: false, word: "", score: 0, tier: 0, reaction: "You left during the round, and the clock kept running." });
    }
    play(game.end);
  }
  const startPractice = () => begin({ mode: "practice", day: 0, ids: WS.drawPractice() });
  function begin(g) {
    game = Object.assign({ rounds: [], used: [], end: 0 }, g);
    play();
  }

  /* ---------- round ---------- */
  const input = $("word"), say = $("say"), bar = $("bar");
  let raf = 0;

  function freshCtx() {
    const used = new Set(game.used || []);
    return { tried: new Set(), used, sync() { game.used = Array.from(used).slice(-40); } };
  }

  function play(until) {
    stopAll();
    const s = SENTENCE[game.ids[game.rounds.length]], no = game.rounds.length + 1;
    round = { s, ctx: freshCtx(), end: until || Date.now() + LEAD + C.roundSeconds * 1000, paused: 0, over: false, sec: -1 };
    game.end = round.end;
    persist();

    $("textName").textContent = nameOf(s.id);
    $("part").textContent = s.part;
    $("roundNo").textContent = `Round ${no} of ${game.ids.length}`;
    $("pips").textContent = "";
    game.ids.forEach((_, i) => $("pips").append(el("i", i < game.rounds.length ? "t" + game.rounds[i].tier : i === game.rounds.length ? "now" : "")));
    $("pos").textContent = WS.POS[s.pos].label;
    $("posHelp").textContent = WS.POS[s.pos].help;
    $("before").textContent = "";
    game.rounds.forEach((r) => { const n = el("span"); finished(n, r); $("before").append(n, " "); });
    $("sentence").innerHTML = '<span id="sA"></span><span class="blank"><b id="sWord"></b></span><span id="sB"></span>';
    $("wordLabel").textContent = "Your word. " + halves(s).join("blank");
    input.value = "";
    input.readOnly = false;
    $("clockNote").textContent = "";
    tell(s.ask);
    mirror();
    show("round");
    $("round").classList.remove("waiting");
    $("round").classList.toggle("fresh", !until);
    input.focus({ preventScroll: true });       // must happen inside the tap that got us here, or phones keep the keyboard shut
    onResize();
    WS.sound.start();
    tick();
  }

  // The typed word also appears in the sentence itself.
  function mirror() {
    const w = input.value.trim(), out = $("sWord"), [a, b] = halves(round.s, w);
    out.textContent = w;
    $("sA").textContent = a;
    $("sB").textContent = b;
    out.style.fontSize = w.length > 15 ? Math.max(0.5, 15 / w.length) + "em" : "";
    $("wipe").hidden = !w;
  }

  /* Height the round can count on. Phones report their keyboard only to a page of its own. Inside a frame we go by
     the focus instead: while the word box has it, keep to the part of the screen that no phone's keyboard covers. */
  function roomLeft(v) {
    if (v.keyboard || !touch.matches) return v.h;
    if (framed) return document.activeElement === input ? Math.max(Math.min(245, v.h * 0.53), v.h * 0.475) : v.h;
    return Math.min(v.h, Math.max(330, v.h * 0.55));      // about what will be left once it slides up
  }
  // Biggest type that keeps the clock, sentence, message and input all above the keyboard. Returns 0 if even the smallest doesn't.
  function fitRound() {
    const box = $("round"), line = $("sentence"), room = roomLeft(view());
    box.classList.toggle("tight", room < 380);
    box.classList.toggle("tiny", room < 250);
    const free = room - $("answer").offsetTop;
    const reserve = $("sWord").textContent;
    if (reserve.length < 9) $("sWord").textContent = "mmmmmmm";     // measure as if a word were there, so typing doesn't change the size
    const fit = () => {
      let lo = 17, hi = wide.matches ? 62 : innerWidth >= 600 ? 50 : 38, best = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        line.style.fontSize = mid + "px";
        if ($("answer").offsetHeight <= free && line.scrollWidth <= line.clientWidth + 1) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      return best;
    };
    // The paragraph so far only gets room that the sentence doesn't need
    const before = $("before");
    before.hidden = true;
    const best = fit();
    if (best && before.firstChild) {
      before.hidden = false;
      if (fit() < best) before.hidden = true;
    }
    line.style.fontSize = (best || 17) + "px";
    $("sWord").textContent = reserve;
    return best;
  }

  const STOPS = [[0, 227, 53, 43], [0.2, 227, 53, 43], [0.42, 255, 197, 38], [0.64, 34, 165, 101], [1, 34, 165, 101]];
  function colourAt(p) {
    let i = 1;
    while (i < STOPS.length - 1 && p > STOPS[i][0]) i++;
    const a = STOPS[i - 1], b = STOPS[i], k = (p - a[0]) / (b[0] - a[0]);
    return `rgb(${[1, 2, 3].map((c) => Math.round(a[c] + (b[c] - a[c]) * k)).join(",")})`;
  }
  function tick() {
    if (!round || round.over) return;
    if (!round.paused) {
      const left = round.end - Date.now(), p = Math.max(0, Math.min(1, left / (C.roundSeconds * 1000)));
      bar.style.transform = `scaleX(${p})`;
      bar.style.backgroundColor = colourAt(p);
      const sec = Math.max(0, Math.min(C.roundSeconds, Math.ceil(left / 1000)));
      if (sec !== round.sec) {
        const n = $("secs");
        n.textContent = sec;
        n.classList.toggle("low", sec <= 5);
        if (sec <= 5 && sec > 0 && round.sec > 0) {
          n.classList.remove("beat"); void n.offsetWidth; n.classList.add("beat");
          WS.sound.tick(sec === 1);
        }
        if (round.sec > 0 && (sec === 10 || sec === 5)) $("clockNote").textContent = sec + " seconds left";
        round.sec = sec;
      }
      if (left <= 0) return timeUp();
    }
    raf = requestAnimationFrame(tick);
  }

  function tell(text, kind, fix) {
    $("sayText").textContent = text;
    say.className = "say" + (kind ? " " + kind : "") + (fix ? " offer" : "");
    $("fix").hidden = !fix;
    $("fixWord").textContent = fix || "";
  }
  function refuse(r, line) {
    tell(line || r.message, "no", r.suggest);
    const row = document.querySelector(".entry");
    row.classList.remove("no"); void row.offsetWidth; row.classList.add("no");
    WS.sound.no();
    if (!r.keep || r.typed) { input.value = r.keep ? r.word : ""; mirror(); }      // near misses stay put so they can be edited
    round.offer = r.suggest ? { word: r.suggest, box: input.value, at: Date.now() } : null;
    if (fitRound() < 19 && r.suggest) {               // no room for the full message beside the suggestion, so say less
      $("sayText").textContent = r.reason === "typo" ? "Did you mean this?" : "Close. Try this.";
      fitRound();
    } else if (!fitRound()) {                         // the same without a suggestion: only the first sentence
      $("sayText").textContent = $("sayText").textContent.replace(/([.!?]”?) .*/, "$1");
      fitRound();
    }
    input.focus({ preventScroll: true });
  }

  // What Enter submits: the word in the box or, if nothing new has been typed since, the one the judge just suggested.
  const offered = () => !!round.offer && (!input.value.trim() || input.value === round.offer.box);
  const entry = () => (offered() ? round.offer.word : input.value.trim());

  function submit() {
    if (!round || round.over || round.paused) return;
    if (Date.now() >= round.end) return timeUp();
    if (offered() && Date.now() - round.offer.at < 300) return;      // a double tap on Enter is not a yes
    const typed = entry(), r = J.rule(typed, round.s, round.ctx);
    round.ctx.sync();
    if (worthAsking(r)) return appeal(typed, r, false);
    if (r.ok) finish(r); else refuse(r);
  }
  function timeUp() {
    const typed = entry();
    if (!typed) return outOfTime("");
    round.ctx.late = true;
    round.ctx.tried.clear();
    const r = J.rule(typed, round.s, round.ctx);
    if (worthAsking(r)) return appeal(typed, r, true);
    if (r.ok) finish(r); else outOfTime(typed, r);
  }
  // There is no second Enter now, so a word the clock cut short ("symboliz", "show") is finished for the player.
  function outOfTime(typed, r) {
    const word = typed.toLowerCase();
    if (r && r.suggest && (["typo", "tense"].includes(r.reason) || r.suggest.startsWith(word))) return finish(J.rule(r.suggest, round.s, round.ctx, word));
    finish({ ok: false, word, score: 0, tier: 0, reaction: J.blank(round.s, round.ctx.used, word) });
  }

  /* The LLM judge, if there is one, hears every refusal. The clock waits for it. */
  const worthAsking = (r) => WS.appeal.on && !r.ok && ["unknown", "typo", "sense", "pos", "tense", "name"].includes(r.reason);
  async function appeal(typed, r, late) {
    const mine = round;
    round.paused = Date.now();
    $("round").classList.add("waiting");
    input.readOnly = true;
    tell("The judge is thinking it over.");
    const a = await WS.appeal.ask(r.key, round.s);
    if (round !== mine || mine.over) return;
    mine.end += Date.now() - mine.paused;
    mine.paused = 0;
    game.end = mine.end;
    persist();
    $("round").classList.remove("waiting");
    input.readOnly = false;
    if (a && a.valid) return finish(J.overrule(r.word, mine.s, a, mine.ctx, r.typed));
    if (late) return outOfTime(typed, r);
    refuse(r, a && a.reaction ? J.nice(a.reaction) : r.message);
  }

  function finish(r) {
    round.over = true;
    cancelAnimationFrame(raf);
    round.ctx.sync();
    const rec = { id: round.s.id, ok: !!r.ok, word: r.word, score: r.score, tier: r.tier, line: r.reaction, note: r.note || "" };
    game.rounds.push(rec);
    game.end = 0;
    if (game.rounds.length >= game.ids.length) complete(); else persist();
    input.blur();
    reveal(rec, r);
  }

  /* ---------- reveal ---------- */
  function reveal(rec, ruling) {
    const s = SENTENCE[rec.id], scene = $("scene"), card = $("card"), low = rec.tier === 2 ? 2 : 1;
    // The way up. Too Niche and Doesn't Fit are the same level, so a word only ever passes one of them.
    const path = [0].concat([low, 3, 4, 5].slice(0, Math.max(rec.tier && 1, rec.tier - 1)));
    $("stack").innerHTML = path.map((t) => bookHtml(t, t === 5 ? RAYS : "")).join("");
    $("rail").innerHTML = [5, 4, 3, low].map((t) => `<i><span class="tile t${t}">${svg("t" + t)}</span></i>`).join("") + '<b id="needle"></b>';
    show("reveal");
    card.classList.remove("up");
    scene.className = "scene t0";

    const word = $("rWord");
    word.textContent = rec.word;
    word.classList.toggle("out", !rec.ok && !!rec.word);
    $("tagWord").textContent = rec.word;
    $("rLine").textContent = rec.line;
    finished($("rSentence"), rec);
    $("rNote").textContent = rec.note;
    $("rNote").hidden = !rec.note;
    const top = WS.crowdOf(s)[0];
    $("rCommon").textContent = `${top.word} — ${top.pct}%`;
    // What there is to learn: the player's word, the strong words that fit exactly and, on a tab of their own, the simple ones that work
    gloss($("rMine"), s.id, rec.word).hidden = !rec.ok || !WS.meaning(s.id, rec.word);
    TABS.forEach((c) => {
      $("list-" + c).textContent = "";
      WS.words(s, c, 3, rec.word).forEach((w) => $("list-" + c).append(gloss(el("p"), s.id, w)));
    });
    openTab("perfect");
    document.querySelector(".tabs").hidden = !$("list-perfect").firstChild;      // a new sentence whose words nobody has sorted yet
    const after = SENTENCE[game.ids[game.rounds.length]];
    $("next").textContent = after ? `Next: ${after.part === s.part ? "More " : ""}${after.part}` : "See Results";
    $("leave").hidden = game.rounds.length >= game.ids.length;
    $("leave").textContent = game.mode === "daily" ? "Finish Later" : "End Practice";
    $("rSay").textContent = "";

    climb = { rec, game, path, landed: false, t0: performance.now(), length: rec.tier ? 850 + 640 * (path.length - 1) : 500, tier: 0, beep: 0 };
    layoutReveal();
    const mine = climb;
    // With an LLM judge on hand, a made-to-measure line can arrive while the levels go by.
    if (rec.ok && ruling && WS.appeal.on && !ruling.appealed) {
      WS.appeal.ask(J.keyOf(rec.word), s, WS.TIERS[rec.tier - 1].id).then((a) => {
        if (!a || !a.valid || !a.reaction || climb !== mine || mine.landed) return;
        rec.line = J.nice(a.reaction);
        $("rLine").textContent = rec.line;
        persist();
      });
    }
    if (calm.matches) return land();
    raf = requestAnimationFrame(step);
  }

  const TABS = ["perfect", "basic"];
  function openTab(name, focus) {
    TABS.forEach((c) => {
      const on = c === name, b = $("tab-" + c);
      b.setAttribute("aria-selected", on);
      b.tabIndex = on ? 0 : -1;
      $("list-" + c).classList.toggle("off", !on);
      if (on && focus) b.focus({ preventScroll: true });
    });
  }

  /* The levels are taller than the screen, so the camera has a real distance to travel.
     Each time a gap between two levels passes the middle of the view, the word crosses into the next one. */
  function layoutReveal() {
    const scene = $("scene"), H = scene.clientHeight, side = wide.matches, card = $("card"), inner = card.querySelector(".inner"), up = climb.path.length - 1;
    // On a small screen, leave out what matters least so that the card never needs scrolling
    const row = (i) => TABS.map((c) => $("list-" + c).children[i]).filter(Boolean);
    const spare = [row(2), [$("rMine")], [$("rCommon").parentNode], row(1), [$("rSentence")]];
    const low = (n) => n.getBoundingClientRect().bottom, over = () => Math.max(...[...inner.children].map(low)) + inner.scrollTop - low(inner);
    const crowded = () => (side ? over() > 0.1 : card.offsetHeight > Math.max(H * 0.66, H - 215));
    spare.flat().forEach((n) => n.classList.remove("spare"));
    for (const group of spare) if (crowded()) group.forEach((n) => n.classList.add("spare"));
    const V = side ? H : H - card.offsetHeight, under = side ? 0 : 34;
    const B = Math.round(Math.max(V + under, H * (side ? 1 : 0.7))), G = Math.round(H + under - (up ? V * 0.1 : 0));
    scene.style.setProperty("--view", V + "px");
    scene.style.setProperty("--under", under + "px");
    scene.style.setProperty("--book", B + "px");
    scene.style.setProperty("--ground", G + "px");
    // The first label sits just above the card, like the names of the levels do.
    $("stack").firstChild.style.setProperty("--under", H - V + "px");
    const end = up ? G + (up - 1) * B - (H - V - under) : 0, marks = [[0, 0]];
    for (let k = 1; k < up; k++) marks.push([G + k * B - (H - V * 0.5), k]);
    if (up) marks.push([end, up - 0.5]);
    Object.assign(climb, { V, end, marks });
    // Set each level's name and the word as large as the space allows.
    const room = scene.clientWidth - parseFloat(getComputedStyle(scene).getPropertyValue("--rail"));
    document.querySelectorAll("#stack .lock").forEach((n) => {
      n.style.removeProperty("--fs");
      const size = parseFloat(getComputedStyle(n).fontSize);
      n.style.setProperty("--fs", Math.floor((size * (room - (side ? 72 : 42))) / n.offsetWidth) + "px");
    });
    fitWidth($("rWord"), room - (side ? 130 : 88));
    $("tagWord").style.fontSize = "";
    fitWidth($("tagWord"), room - 70);
    if (climb.landed) place(end, marks[marks.length - 1][1]);
  }
  // `h` is how high the word has got, counted in levels: 1.5 is halfway up the second one.
  function place(y, h) {
    $("stack").style.transform = `translate3d(0,${y}px,0)`;
    const rail = $("rail"), at = rail.offsetHeight * (1 - h / 4), half = $("tag").offsetHeight / 2;
    $("needle").style.transform = `translateY(${at}px)`;
    $("tag").style.transform = `translateY(${Math.max(half + 6, Math.min(climb.V - half - 6, rail.offsetTop + at))}px)`;
    const level = Math.min(climb.path.length - 1, Math.max(1, Math.ceil(h))), t = climb.path[level];
    if (t !== climb.tier) {
      if (level > 1 && !climb.landed) WS.sound.floor(t);
      climb.tier = t;
      $("scene").className = "scene t" + t + (climb.landed ? " landed" : "");
      document.querySelectorAll("#rail i").forEach((i, k) => i.classList.toggle("lit", 4 - k <= level));
    }
  }
  function step(now) {
    if (!climb || climb.landed) return;
    const x = Math.min(1, Math.max(0, (now - climb.t0) / climb.length));
    if (x >= 1) return land();
    // quick off the mark, then slower and slower, so the last tier line is a nail-biter
    const e = 1 - Math.pow(1 - Math.pow(x, 1.25), 2.6);
    const y = climb.end * e;
    let h = 0;
    for (let i = 1; i < climb.marks.length; i++) {
      const [y0, h0] = climb.marks[i - 1], [y1, h1] = climb.marks[i];
      if (y <= y1 || i === climb.marks.length - 1) { h = h0 + ((h1 - h0) * (y - y0)) / Math.max(1, y1 - y0); break; }
    }
    if (h >= climb.beep + 0.12) { climb.beep = h; WS.sound.climb(h / 4); }
    place(y, h);
    raf = requestAnimationFrame(step);
  }

  function land() {
    if (!climb || climb.landed) return;
    const { rec } = climb, t = rec.tier, mine = climb;
    cancelAnimationFrame(raf);
    climb.landed = true;
    climb.tier = -1;
    place(climb.end, climb.marks[climb.marks.length - 1][1]);
    $("stack").lastChild.classList.add("home");
    $("card").classList.add("up");
    $("rSay").textContent = rec.ok ? `${rec.word}: ${WS.TIERS[t - 1].name}, ${rec.score} points.` : "No points this round.";
    WS.sound.land(t);
    if (t > 0) WS.sound.stamp();
    if (t === 5) {
      WS.confetti(rec.word, $("scene"));
      if (navigator.vibrate && !calm.matches) try { navigator.vibrate([30, 40, 30, 40, 120]); } catch (e) { /* not allowed here */ }
    }
    // Keyboard players get the button; on a phone, focus goes to the ruling so screen readers pick up there.
    setTimeout(() => { if (climb === mine && screen === "reveal") $(touch.matches ? "rLine" : "next").focus({ preventScroll: true }); }, calm.matches ? 0 : 480);
  }
  function next() {
    if (!climb || !climb.landed) return;
    WS.confetti.stop();
    if (game.rounds.length < game.ids.length) play();
    else summary(game, true);
  }

  /* ---------- end of the game ---------- */
  function complete() {
    const d = D.read(), sum = totalOf(game.rounds), daily = game.mode === "daily", key = daily ? "best" : "bestPractice";
    game.record = d[key] > 0 && sum > d[key];
    const change = { games: d.games + 1, [key]: Math.max(d[key], sum) };
    if (daily) {
      change.streak = d.lastDay === game.day - 1 ? d.streak + 1 : d.lastDay === game.day ? d.streak : 1;
      change.bestStreak = Math.max(d.bestStreak, change.streak);
      change.lastDay = game.day;
      change.days = Object.assign({}, d.days, { [game.day]: { rounds: game.rounds, record: game.record } });
      change.game = null;
    }
    D.save(change);
  }

  const VERDICT = {
    1: "A good start. Read the words below, then try another paragraph.",
    2: "You are learning. Pick one word below, and use it in your next essay.",
    3: "Your writing is clear. Now trade simple words for stronger ones.",
    4: "Strong, clear writing. A few words could be even more exact.",
    5: "Strong words in the right places. The judge has a new favorite."
  };
  let shown = null;
  function summary(g, fresh) {
    stopAll();
    shown = g;
    const sum = totalOf(g.rounds), rank = rankOf(g.rounds), daily = g.mode === "daily", name = nameOf(g.rounds[0].id);
    show("summary");
    $("verdict").className = "verdict t" + rank.n;
    $("sMark").setAttribute("href", "#d" + rank.n);
    $("sKind").textContent = `${daily ? `Daily no. ${g.day}` : "Endless practice"} · ${name}`;
    $("sRank").innerHTML = "";
    $("sRank").append(el("span", "", twoLines(rank.name)[0] + " "), el("b", "", twoLines(rank.name)[1]));
    $("sQuip").textContent = VERDICT[rank.n];
    // The whole paragraph with the player's words in it, and then what each word was worth
    $("sPara").textContent = "";
    $("recap").textContent = "";
    g.rounds.forEach((r) => {
      const n = el("span", "t" + r.tier), li = el("li"), head = el("p", "got"), p = el("p");
      finished(n, r);
      $("sPara").append(n, " ");
      head.append(el("b", r.ok ? "" : "none", r.ok ? r.word : "No word"), el("span", "n", r.score));
      p.append(`${SENTENCE[r.id].part} · ${r.tier ? WS.TIERS[r.tier - 1].name : "Out of Time"}`);
      // One word to remember from each sentence: the player's own if it was Perfect, otherwise the one the judge offered
      const mine = r.tier === 5, word = mine ? r.word : WS.words(SENTENCE[r.id], "perfect", 1, r.word)[0], means = word && WS.meaning(r.id, word);
      const learn = el("p", "learn", mine ? J.cap(means) : "");
      if (word && !mine) learn.append("Next time: ", el("b", "", word), means ? ` (${means})` : "");
      li.append(tile(r.tier), head, p, learn);
      $("recap").append(li);
    });
    notes();
    // Daily leads with sharing. Practice leads with another five.
    const share = $("share"), again = $("again");
    again.textContent = daily ? "Endless Practice" : "Keep Going";
    share.classList.toggle("ghost", !daily);
    again.classList.toggle("ghost", daily);
    if (daily) again.before(share); else share.before(again);
    $("sWrite").dataset.text = SENTENCE[g.rounds[0].id].of;
    $("copyBox").hidden = true;
    $("sMax").textContent = `out of ${g.rounds.length * 100}`;
    countUp($("sTotal"), sum, fresh);
    if (fresh) setTimeout(() => screen === "summary" && (daily ? share : again).focus({ preventScroll: true }), 60);
  }
  function notes() {
    const d = D.read(), out = $("sNotes"), add = (label, value) => { const s = el("span", "", label + " "); s.append(el("b", "", value)); out.append(s); };
    out.textContent = "";
    if (shown.record) add("New high score:", totalOf(shown.rounds));
    if (shown.mode === "daily") {
      add("Day streak:", d.lastDay >= WS.dayNumber() - 1 ? d.streak : 0);
      if (!shown.record) add("High score:", d.best);
      add("Next daily in", countdown());
    } else if (!shown.record) add("Practice best:", d.bestPractice);
  }
  function countUp(node, to, animate) {
    if (!animate || calm.matches || !to) { node.textContent = to; return; }
    const t0 = performance.now(), run = (now) => {
      const x = Math.min(1, (now - t0) / 700);
      node.textContent = Math.round(to * (1 - Math.pow(1 - x, 3)));
      if (x < 1 && screen === "summary") requestAnimationFrame(run); else node.textContent = to;
    };
    run(t0);
  }

  /* ---------- sharing: levels and score only, never the words ---------- */
  function shareText(g) {
    return [
      `${C.name} ${g.mode === "daily" ? "#" + g.day : "practice"}  ${totalOf(g.rounds)}/${g.rounds.length * 100}`,
      g.rounds.map((r) => (r.tier ? WS.TIERS[r.tier - 1].emoji : "⬜")).join(" "),
      `Writing level: ${rankOf(g.rounds).name}`,
      address()
    ].filter(Boolean).join("\n");
  }
  function address() {                    // where to play, for the last line of a scorecard
    const onClaude = !!window.claude || /claude/.test(location.hostname);
    return C.playUrl || (onClaude && C.artifactUrl) || (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : "");
  }
  async function copy(text, button, box) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = oldCopy(text); }
    if (ok) { toast("Copied!", button); WS.sound.copy(); return; }
    box.hidden = false; box.value = text; box.focus(); box.select();       // copying blocked: show the text so it can be copied by hand
    toast("Select the text to copy it", box);
  }
  function oldCopy(text) {
    const t = el("textarea"), back = document.activeElement;
    t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
    document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { /* fall through to the text box */ }
    t.remove();
    if (back) back.focus({ preventScroll: true });
    return ok;
  }
  let toastTimer = 0;
  function toast(text, by) {              // pops up just above whatever was tapped
    const t = $("toast"), r = by.getBoundingClientRect();
    t.textContent = text; t.classList.add("on");
    t.style.left = r.left + r.width / 2 + "px";
    t.style.top = Math.max(12, Math.min(innerHeight - 70, r.top - t.offsetHeight - 10)) + "px";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("on"), 1900);
  }

  /* ---------- sound switch, help, buttons and keys ---------- */
  function setSound(on, save) {
    WS.sound.set(on);
    if (save) D.save({ sound: on });
    document.querySelectorAll('[data-act="sound"]').forEach((b) => {
      b.setAttribute("aria-pressed", on);
      b.title = on ? "Sound on" : "Sound off";
      b.querySelector("use").setAttribute("href", on ? "#i-on" : "#i-off");
    });
  }
  // The five categories in How to play, best first
  WS.TIERS.slice().reverse().forEach((t) => {
    const li = el("li"), head = el("p", "got");
    head.append(el("b", "", t.name), el("span", "n", t.points + " points"));
    li.append(tile(t.n), head, el("p", "", t.note));
    $("scale").append(li);
  });
  if (WS.appeal.on) $("judgeNote").textContent = "When the built-in judge refuses a word, an AI judge checks it.";

  function stopAll() {
    cancelAnimationFrame(raf);
    clearTimeout(demoTimer);
    WS.confetti.stop();
    WS.essay.rest();
    if (round) round.over = true;
    climb = null;
    shown = null;
  }

  const ACT = {
    sound() { const on = !D.read().sound; setSound(on, true); if (on) WS.sound.floor(4); if (screen === "round") input.focus({ preventScroll: true }); },
    help() { openDialog(section === "essays" ? "coachHelp" : "help"); },
    coachHelp() { openDialog("coachHelp"); },
    closeHelp() { document.querySelectorAll("dialog[open]").forEach((d) => (d.close ? d.close() : d.removeAttribute("open"))); },
    quit() { title(); },
    essays() { title("essays"); }
  };
  const openDialog = (id) => ($(id).showModal ? $(id).showModal() : $(id).setAttribute("open", ""));
  document.addEventListener("click", (e) => {
    WS.sound.wake();
    const b = e.target.closest("[data-act]");
    if (b) return ACT[b.dataset.act]();
    if (screen === "round" && !e.target.closest("button, input")) input.focus({ preventScroll: true });
    if (screen === "reveal" && climb && !climb.landed) land();
  });
  $("playDaily").onclick = startDaily;
  $("playEndless").onclick = startPractice;
  $("next").onclick = (e) => { e.stopPropagation(); WS.sound.wake(); next(); };
  $("share").onclick = () => copy(shareText(shown), $("share"), $("copyBox"));
  $("again").onclick = startPractice;
  $("home").onclick = () => title();
  $("sWrite").onclick = () => { stopAll(); section = "essays"; WS.essay.open($("sWrite").dataset.text); };
  ["help", "coachHelp"].forEach((id) => $(id).addEventListener("click", (e) => { if (e.target === $(id)) ACT.closeHelp(); }));

  $("answer").addEventListener("submit", (e) => { e.preventDefault(); WS.sound.wake(); submit(); });
  input.addEventListener("input", () => {
    if (!round || round.over) return;
    mirror();
    if (input.value.length > 9) fitRound();
    if (input.value.length > 2) say.classList.remove("no");
    say.classList.toggle("offer", offered());
  });
  if (framed) ["focus", "blur"].forEach((t) => input.addEventListener(t, () => { if (screen === "round" && round && !round.over) fitRound(); }));
  $("wipe").onclick = () => { input.value = ""; mirror(); input.focus({ preventScroll: true }); };
  $("fix").onclick = () => { round.offer = null; input.value = $("fixWord").textContent; mirror(); submit(); };
  // Tapping these must not close the keyboard.
  ["submit", "wipe", "fix"].forEach((id) => $(id).addEventListener("mousedown", (e) => e.preventDefault()));
  TABS.forEach((c, i) => {
    $("tab-" + c).onclick = (e) => { e.stopPropagation(); openTab(c); };
    $("tab-" + c).onkeydown = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); openTab(TABS[1 - i], true); } };
  });

  document.addEventListener("keydown", (e) => {
    if ($("help").open) return;
    if (e.repeat && (e.key === "Enter" || (e.key === " " && screen !== "round"))) return e.preventDefault();
    if (screen === "reveal" && climb && !climb.landed && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); land(); }
    // Typing always goes to the box, even if something else has focus.
    if (screen === "round" && document.activeElement !== input && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) input.focus({ preventScroll: true });
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && screen === "title") refreshTitle(); });

  // Name and round length come from config.js. The masthead always fills its column, whatever the name.
  function applySettings() {
    document.querySelectorAll("[data-seconds]").forEach((n) => (n.textContent = C.roundSeconds));
    const h1 = document.querySelector("h1");
    if (h1.textContent === C.name) return;
    document.title = h1.textContent = C.name;
    const fit = () => {
      const r = document.createRange();
      r.selectNodeContents(h1);
      h1.style.setProperty("--ems", (r.getBoundingClientRect().width / parseFloat(getComputedStyle(h1).fontSize)) * 1.01 || 4.8);
    };
    fit();
    if (document.fonts) document.fonts.ready.then(fit);
  }

  /* ---------- go ---------- */
  function boot(saved) {
    D.adopt(saved && saved.wordsmith);
    setSound(D.read().sound !== false);
    applySettings();
    WS.essay.start({ el, svg, tile, show, toast, copy, title, address, calm, touch, wide, twoLines, get screen() { return screen; } });
    onResize();
    const open = openDaily(), to = location.hash.slice(1);
    section = SECTIONS.includes(to) ? to : D.read().section === "essays" ? "essays" : "words";
    if (open && open.end && Date.now() < open.end) { game = open; play(open.end); }   // reloaded mid-round: the clock kept running
    else if (!(saved && WS.essay.resume(saved.essay))) title();
    setTimeout(() => J.load(), 250);      // unpack the dictionary while the player reads the title
  }
  WS.app = { shareText, view, get state() { return { screen, game, round, climb, shown }; } };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ wordsmith: D.read(), essay: WS.essay.where() }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
})();
