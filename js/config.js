/* Settings you can change without touching the game code.
   When you run server/server.mjs it serves its own version of this file,
   with judgeEndpoint and coachEndpoint filled in if an API key is available. */
window.WS_CONFIG = {
  name: "Wordsmith",
  playUrl: "",              // link at the end of the share text; empty means this page's own address
  artifactUrl: "https://claude.ai/artifact/WmqCfVooepwyKazuMcYFi9",   // used on claude.ai, where the page can't see its own address
  firstDay: "2026-12-22",   // the date of daily puzzle no. 1
  roundSeconds: 20,
  roundsPerGame: 5,
  judgeEndpoint: "",        // optional LLM judge, for example "/api/judge"
  judgeTimeoutMs: 6000,     // after this the built-in judge decides
  coachEndpoint: "",        // optional essay coach, for example "/api/coach". Not needed on claude.ai, where the page asks Claude itself
  coachTimeoutMs: 60000     // reading a paragraph takes longer than judging a word
};
