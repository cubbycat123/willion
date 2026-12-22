/* The optional LLM judge. Off unless judgeEndpoint is set in config.js.
   It works like an appeals court: words the built-in judge knows are accepted on the spot,
   and words it refuses are sent here with the clock paused.
   Any error or timeout means the built-in ruling stands, so the game never waits on a network. */
(function () {
  "use strict";
  const WS = (window.WS = window.WS || {}), C = window.WS_CONFIG;

  WS.appeal = {
    get on() { return !!C.judgeEndpoint; },
    /* Resolves to { valid, category, reaction } or null. `given` is the category, if the word already has one. */
    async ask(word, s, given) {
      if (!C.judgeEndpoint) return null;
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), C.judgeTimeoutMs);
      try {
        const res = await fetch(C.judgeEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: s.id, word, sentence: s.text, pos: s.pos, given }),
          signal: stop.signal
        });
        if (!res.ok) return null;
        const a = await res.json();
        if (!a || typeof a.valid !== "boolean") return null;
        return { valid: a.valid, reaction: typeof a.reaction === "string" ? a.reaction.slice(0, 160) : "", category: WS.TIERS.some((t) => t.id === a.category) ? a.category : undefined };
      } catch (e) {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }
  };
})();
