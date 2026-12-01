# ADR-0002 — Forge Web, mobile first (PWA) com motor upstream intocado

Status: aceito (2026-11-30) · Dono: Gustavo · Substitui o noVNC como alvo (noVNC fica como fallback)

## Contexto
A UI Swing não serve para celular; noVNC só serve de fallback. O alvo é **o navegador, mobile first, PWA instalável**.
O APK fica para depois, como um wrapper (TWA/Capacitor) do mesmo PWA. O motor tem de **acompanhar o Card-Forge/forge master** (cartas e regras novas) sem fork divergente.

## Opções
| | (a) PWA TS + motor Java no servidor (WebSocket) | (b) Motor no navegador (TeaVM/CheerpJ/GWT) | (c) Reescrever motor em TS |
|---|---|---|---|
| Fidelidade de regras | 100%: é o motor upstream | Alta em tese; reflection, threads e IO quebram no TeaVM/GWT; CheerpJ roda o jar mas pesa ~100 MB+ e é lento no celular | Baixa: ~30k cartas de script e anos de regras |
| Acompanhar upstream | Trivial: dependência Maven do upstream | Cada upgrade pode quebrar a transpilação | Impossível na prática |
| Mobile (download, CPU, bateria) | Cliente leve (<300 KB) | Pesado | Leve |
| Offline | Não (exige servidor) | Sim | Sim |
| Multiplayer por link | Natural (servidor é a autoridade) | Exige relay à parte | Exige servidor |
| Custo | Médio | Alto e arriscado | Proibitivo |

**Decisão: (a).** Offline fica fora do escopo; se virar requisito, reavaliar CheerpJ só para o modo vs-IA.

## Desenho
```
[PWA TS (React+TypeScript+Vite), mobile first]  ⇄ WSS JSON ⇄  [forge-web (módulo novo, Java 17)]
                                                     ├─ WebGuiGame extends AbstractGuiGame  (contrato IGuiGame do upstream)
                                                     ├─ DTOs JSON de GameView/CardView/PlayerView (somente leitura)
                                                     ├─ Salas: /r/<código> e nome do jogador (sem conta), 1x1 humano/humano ou humano/IA
                                                     └─ depende de forge-gui + forge-ai + forge-game (upstream, sem patch)
```
- **Zero patch no core.** Tudo novo fica em `forge-web/` (servidor) e `forge-web-client/` (PWA). O único toque fora deles é uma linha `<module>` no pom raiz; se quebrar no merge, o CI usa um pom agregador próprio.
- O cliente nunca roda regra: recebe um snapshot ou delta de estado e as **opções legais** (o que é clicável) e devolve escolhas. Toda a validação fica no servidor.
- UX (referência de padrões, sem copiar arte nem marca): mão em leque na base, com o toque ampliando a carta e arrastar para jogar; campo em faixas (terrenos e não-terrenos) compactado por empilhamento de cópias; pilha como gaveta lateral; botão de prioridade único e grande, polegar à direita (Passar/OK/Atacar); atacantes e bloqueadores por toque com confirmação. As referências de tela pequena são Arena e Untap.
- PWA: manifest, service worker (shell e imagens em cache), `display: standalone`. Nada específico de navegador que impeça o TWA/Capacitor depois.
- Imagens: proxy e cache no servidor (o CDN/Scryfall que o Forge já usa), servidas com cache longo.

## Acompanhar upstream (GitHub Action `upstream-sync.yml`, diária)
1. Faz fetch de `Card-Forge/forge@master` e merge em `gus/main` numa branch `sync/AAAA-MM-DD`.
2. Roda os testes com escopo `forge-game`/`forge-ai` (subset rápido), os testes do `forge-web` e o **smoke do slice** (Playwright: abre a sala, joga terreno e passa o turno contra a IA).
3. Verde: fast-forward em `gus/main`, build das imagens (web e fallback noVNC), push no GHCR e deploy na VPS por SSH, com healthcheck e rollback automático para a tag anterior.
4. Vermelho (conflito ou teste): abre um PR `sync/…` com o log e uma issue, **e não deploya**.

## Vertical slice 1 (aceite)
Partida 1x1 no celular (390×844) com 2 decks prontos fixos: mão, campo, pilha, prioridade, jogar terreno ou mágica, atacar e bloquear, vida, contra a IA ou contra outro humano por link `/r/<código>` só com nome.
