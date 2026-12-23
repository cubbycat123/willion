/* Saved progress (localStorage, with an in-memory stand-in where that is blocked),
   and the daily deal: which paragraph belongs to which date. */
(function () {
  "use strict";
  const WS = (window.WS = window.WS || {});
  const KEY = "wordsmith.v3", OLD = ["wordsmith.v2", "wordsmith.v1"];      // these scored words differently, so their results don't compare
  const FRESH = { streak: 0, bestStreak: 0, lastDay: 0, best: 0, bestPractice: 0, games: 0, sound: true, days: {}, game: null, deck: [], section: "words", essays: [] };
  let data = null;

  function read() {
    if (data) return data;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY));
      if (!saved) saved = { sound: OLD.map((k) => JSON.parse(localStorage.getItem(k))).filter(Boolean).every((d) => d.sound !== false) };
    } catch (e) { /* private mode, blocked storage or damaged data */ }
    data = Object.assign({}, FRESH, saved && typeof saved === "object" ? saved : {});
    if (!data.days || typeof data.days !== "object") data.days = {};
    if (!Array.isArray(data.deck)) data.deck = [];
    if (!Array.isArray(data.essays)) data.essays = [];
    return data;
  }
  function save(change) {
    Object.assign(read(), change);
    const keep = Object.keys(data.days).map(Number).sort((a, b) => b - a).slice(0, 14);   // two weeks of results is plenty
    data.days = Object.fromEntries(keep.map((n) => [n, data.days[n]]));
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* carry on in memory */ }
    return data;
  }
  WS.store = { read, save, adopt(d) { if (d && typeof d === "object") save(d); } };

  /* ---------- dates: the player's own calendar day, safe across clock changes ---------- */
  const utc = (y, m, d) => Math.round(Date.UTC(y, m, d) / 864e5);
  WS.dayNumber = function (date) {
    const d = date || new Date(), [y, m, dd] = WS_CONFIG.firstDay.split("-").map(Number);
    return utc(d.getFullYear(), d.getMonth(), d.getDate()) - utc(y, m - 1, dd) + 1;
  };
  WS.msToMidnight = function () {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n;
  };

  /* ---------- the deal: a game is one paragraph, with its sentences in order ---------- */
  const ids = (p) => p.sentences.map((s) => s.id), names = WS_PARAGRAPHS.map((p) => p.of);
  // One paragraph a day, from the first to the last and then again. The Essays section goes through the same texts in the same order
  const ofDay = (n) => WS_PARAGRAPHS[(((n - 1) % names.length) + names.length) % names.length];
  WS.dailyIds = (n) => ids(ofDay(n));

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  /* Endless: work through a shuffled deck. Fresh cards go under the last few, so no paragraph comes back at once.
     Today's paragraph is left out, because it would give away the daily game. */
  WS.drawPractice = function () {
    const today = ofDay(WS.dayNumber()).of;
    let deck = read().deck.filter((of) => names.includes(of));
    if (deck.length < 4) deck = deck.concat(shuffle(names.filter((of) => !deck.includes(of))));
    const drawn = deck.find((of) => of !== today) || today;
    save({ deck: deck.filter((of) => of !== drawn) });
    return ids(WS_PARAGRAPHS.find((p) => p.of === drawn));
  };
})();
