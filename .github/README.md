# Forge Web — play Forge's MTG rules engine on your phone

**Live demo:** https://play.72-60-148-65.sslip.io — type a name, then *play vs the AI* or *invite a friend by link*. No account.

<p align="center">
  <img src="../docs/screens/web-390-drag-to-play.gif" width="300" alt="Dragging a card from the hand onto the battlefield at 390px">
  <img src="../docs/screens/web-390-game-purple.png" width="300" alt="Game board at 390px, purple theme">
</p>

This is a fork of [Card-Forge/forge](https://github.com/Card-Forge/forge) (GPL-3.0). The upstream rules engine and AI run **unmodified** on the server; this fork adds a headless WebSocket bridge and a mobile-first web client. For the original desktop/mobile Forge, see the [upstream README](../README.md).

## What's in this fork

| Path | What |
|---|---|
| `forge-web/` | Java 17 headless server. `WebGuiGame` implements upstream's `IGuiGame` (via `AbstractGuiGame`): pushes per-seat JSON snapshots and turns blocking engine questions into WebSocket prompts. Rooms by 5-letter code, players join with only a name. |
| `forge-web-client/` | React + TypeScript + Vite PWA. Fan hand with drag-to-play (Motion springs, transform/opacity only), tap-to-choose for accessibility, stack spotlight, animated combat and life, purple theme (WCAG AA), original CSS/SVG playmats, `prefers-reduced-motion` respected. |
| `deploy/` | Docker image + deploy script (restricted, forced-command deploy user; health-gated with automatic rollback). |
| `.github/workflows/` | `web-ci` (PR: build + Playwright smoke; merge: deploy) and `upstream-sync` (daily merge of Card-Forge master → build → smoke → deploy, or PR + issue on failure). |
| `docs/adr/0002-…` | Architecture decision: why server-side engine + web client instead of porting the engine to the browser. |

**Golden rule:** `forge-core`, `forge-game`, `forge-ai` and the card scripts are never patched here — the only change outside the new modules is one `<module>` line in the root `pom.xml`. That's what lets the daily upstream sync stay automatic.

## Run locally

```bash
# server (needs JDK 17 + Maven); assets are read from forge-gui/res
mvn -pl forge-web -am -DskipTests package
cd forge-gui && java -jar ../forge-web/target/forge-web.jar   # http :8090, ws :8091

# client (Node 20+)
cd forge-web-client && npm ci && npm run build && npx vite preview --port 4173
# open http://localhost:4173  (vite proxies /api and /ws to the server)

# smoke test (Playwright, 390x844, plays vs AI and drags cards)
node smoke.mjs http://localhost:4173 --throttle 4
```

## Credits

Rules engine, AI and card scripts: the [Forge](https://github.com/Card-Forge/forge) contributors (GPL-3.0). Card images are fetched at runtime from Scryfall, as Forge itself does; none are bundled. Forge is not affiliated with Wizards of the Coast.
