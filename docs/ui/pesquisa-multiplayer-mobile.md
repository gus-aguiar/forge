# Pesquisa: auto-pass com paradas e mesa de 4 no celular

Data: 2026-12-01 · Autor: especialista UI/UX (Torre) · Só padrões; nada de arte nem marca.

| Produto | Padrões concretos | Fonte |
|---|---|---|
| MTG Arena | Para só quando há jogada legal. Enter passa até o oponente agir; Shift+Enter passa o turno todo. Clicar numa fase cria uma parada que vale até em "passar turno" (stop + passar = "passar até X"). Ctrl/Ctrl+Shift dão controle total, e os jogadores reclamam que ele desliga sozinho. | [Draftsim](https://draftsim.com/mtg-arena-keyboard-shortcuts/) · [feedback WotC](https://feedback.wizards.com/forums/918667-mtg-arena-bugs-product-suggestions/suggestions/40011379-full-control-mode-deactivates-itself) |
| Hearthstone | Turno de 75 s. A "corda" (pavio) aparece nos últimos ~20 s e queima até o botão. "End Turn" fica verde quando não há mais ação. | [Wiki](https://hearthstone.fandom.com/wiki/Turn) · [fórum mobile](https://us.forums.blizzard.com/en/hearthstone/t/complaints-from-a-mobile-player/117641) |
| Marvel Snap | Turnos simultâneos e um único "End Turn": não existe prioridade para passar. | [Game Developer](https://www.gamedeveloper.com/game-platforms/designers-don-t-sleep-on-marvel-snap-s-simultaneous-turns) |
| Legends of Runeterra | Um botão contextual que muda de texto (Passar → Atacar → OK) e de cor por estado: pode agir, só pode passar ou é a vez do oponente. Autopass opcional. | [Suporte Riot](https://support-legendsofruneterra.riotgames.com/hc/articles/360035562034) · [Mastering LoR](https://masteringruneterra.com/mastering-lor-passing/) |
| Cockatrice / Forge | Cockatrice é todo manual, sem paradas. O Forge tem "passar até o próximo turno" com atalho. | [iMTG](https://imtgapp.com/forum/index.php?msg=328220) · [Slightly Magic](https://www.slightlymagic.net/forum/viewtopic.php?p=45855) |
| SpellTable | Vida e dano de comandante editados no card de cada jogador. Visão Focus: um jogador em destaque e carta em gaveta lateral. | [WPN](https://wpn.wizards.com/en/news/remote-magic-made-easy-spelltable-beta) · [FAQ](https://spelltable.wizards.com/faq) |
| Contadores Commander (Moxtopper, Pod Pips, Lifetap) | Dano de comandante por fonte (com partners). Deslizar o card do jogador abre a matriz de dano. O dano desconta da vida automaticamente; um bug que zerava esse valor mostra que esse caminho precisa de teste. | [Moxtopper](https://apps.apple.com/us/app/moxtopper/id1492579694) · [Pod Pips](https://play.google.com/store/apps/details?id=com.podpips.app) |

Não verificado em fonte: Untap.in, a barra de fases do Cockatrice, o layout de Battlegrounds no celular e os layouts radiais de 4 jogadores.

## Padrões a adotar (por impacto)
1. **Passe inteligente por padrão, com parada forçada** quando um oponente mira você, suas permanentes ou seu comandante, e com o motivo escrito ("Parei porque mirou você").
2. **Escada de fases tocável**: tocar numa fase liga ou desliga a parada, sem abrir uma tabela de checkboxes.
3. **Um botão primário contextual** (Deixar resolver / Ir para o combate / Aguardando Fulano em cinza) no lugar de três botões.
4. **Segurar o botão abre "Passar até…"** (fim do turno, meu turno, próxima parada). O estado fica escrito ao lado ("Auto: meu próximo turno"), e o controle total só desliga quando o jogador manda.
5. **Faixa de oponentes** com vida, mão, dano de comandante, quem tem o turno e quem tem a prioridade. Tocar abre a mesa daquele jogador (Focus).
6. **Alvos entre mesas**: um selo 🎯N na faixa e no minimapa diz onde estão os alvos válidos.
7. **Feed de eventos também no Commander**: a última ação de cada oponente em português.
8. **Pavio** no botão de espera (últimos ~20 s), para segurar o ritmo de uma mesa de 4 humanos.
