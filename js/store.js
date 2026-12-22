/* Saved progress (localStorage, with an in-memory stand-in where that is blocked),
   and the daily deal: which five sentences belong to which date. */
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

  /* ---------- seeded shuffles ---------- */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* One cycle deals every sentence once, five a day, with the parts of speech spread out.
     No sentence shows up on two days running, even across the seam between cycles. */
  const cycles = [];
  function cycle(c) {
    const per = WS_CONFIG.roundsPerGame, ids = WS_SENTENCES.map((s) => s.id), days = Math.max(1, Math.floor(ids.length / per));
    for (let k = cycles.length; k <= c; k++) {
      const last = k ? cycles[k - 1][days - 1] : [];
      for (let salt = 0; ; salt++) {
        const r = rng(9176 + k * 7919 + salt * 104729);
        const byPos = {};
        shuffle(WS_SENTENCES, r).forEach((s) => (byPos[s.pos] = byPos[s.pos] || []).push(s.id));
        const line = shuffle(Object.values(byPos), r).flat().slice(0, days * per);
        const hands = Array.from({ length: days }, () => []);
        line.forEach((id, i) => hands[i % days].push(id));
        const dealt = shuffle(hands, r).map((h) => shuffle(h, r));
        if (salt > 60 || !dealt[0].some((id) => last.includes(id))) { cycles[k] = dealt; break; }
      }
    }
    return cycles[c];
  }
  WS.dailyIds = function (n) {
    const days = Math.max(1, Math.floor(WS_SENTENCES.length / WS_CONFIG.roundsPerGame));
    const i = n >= 1 ? n - 1 : days * 400 + n - 1;       // a device clock set before launch still gets a game
    return cycle(Math.floor(i / days))[((i % days) + days) % days];
  };

  /* Endless: work through a shuffled deck, reshuffling when it runs out */
  WS.drawPractice = function () {
    const per = WS_CONFIG.roundsPerGame, all = WS_SENTENCES.map((s) => s.id);
    let deck = read().deck.filter((id) => all.includes(id));
    const hand = deck.splice(0, per);
    if (hand.length < per) {
      const rest = shuffle(all.filter((id) => !hand.includes(id)), Math.random);
      hand.push(...rest.splice(0, per - hand.length));
      deck = rest;
    }
    save({ deck });
    return hand;
  };
})();
