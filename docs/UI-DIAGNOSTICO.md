# Diagnóstico da UI do Forge e plano priorizado

Data: 2026-11-30 · Base: build `gus/main` 5c5a0578 (UI Swing do upstream, sem mudanças) rodando em Xvfb 1600×900 · Autor: orq-forge-clone

## Resumo

A UI desktop (Swing) é **um painel de controle do motor, não uma mesa de jogo**. Tudo está lá, mas o jogador precisa ler muito texto, achar botões pequenos e decifrar siglas.
No celular ela é inutilizável (alvos de 20 px, hover, janelas modais).
Por isso a decisão (ADR-0002) foi não reformar o Swing e construir um cliente web mobile-first sobre o mesmo motor. Este diagnóstico diz o que **não** repetir no cliente web e o que ainda falta nele.

## O que vimos (prints reais)

| # | Tela | Problema | Severidade |
|---|---|---|---|
| 1 | ![home](screens/desktop-swing-01-home.png) Início | Primeira coisa que aparece é um diálogo técnico sobre "card image index" e CDN, antes de qualquer jogo. Menu lateral com 15 itens no mesmo peso visual; "Constructed" já selecionado sem explicar o que é. | Alta |
| 2 | ![setup](screens/desktop-swing-02-setup.png) Preparar partida | O deck padrão vem **ilegal**: ao clicar Start aparece "Aaron: should have at least 60 cards" (Ignorar/Cancelar). Human/AI são radios minúsculos sem rótulo claro; lista de 505 decks sem recomendação para iniciantes. | Alta |
| 3 | ![match](screens/desktop-swing-03-match.png) Mesa | Mesa sem mão nem cartas: 6 painéis (Stack, Combat, Log, Card Detail, Card Picture, Dock) com o mesmo peso. Fases como siglas (UP, DR, M1, BC, DA, DB, FS, CD, EC, M2, ET, CL). Contadores com ícones sem rótulo. Prompt de "Play/Draw" escondido no canto inferior esquerdo. | Alta |
| 4 | ![hand](screens/desktop-swing-04-hand.png) Turno 1 | A mão ocupa uma faixa estreita; o centro (campo) é ~70% vazio; detalhe e imagem da carta ficam em painéis vazios à direita até passar o mouse. O que é jogável não é destacado. Botão "End Turn" com o mesmo peso de "OK". | Média |
| 5 | ![download](screens/desktop-swing-05-download.png) Download | O fluxo de imagens é um diálogo de manutenção (índice, CDN, limpar cache) exposto ao jogador comum. | Média |

Achados transversais:
- **Texto do motor vaza para o jogador** ("Priority: Gus Turn: 1 (Gus) Phase: Upkeep step Stack: Empty").
- **Sem hierarquia**: tudo tem o mesmo tamanho, cor e borda.
- **Sem feedback de causa e efeito**: a IA age e o estado muda sem animação nem explicação.
- **Desktop-only**: hover para ver carta, botões de 20 px, menus de contexto.

## O que o cliente web já resolve (no ar em https://play.72-60-148-65.sslip.io)

- Entrada em 2 toques (nome → jogar), sem diálogo técnico; imagens sob demanda e em cache.
- Decks prontos e legais; sem tela de configuração.
- Mesa vertical para celular: campo do oponente, faixa de fases traduzida, meu campo, mão em leque, uma barra de ação com o botão principal.
- Prompt do motor traduzido para frase curta ("Principal 1: jogue algo ou passe").
- Jogáveis acesos; alvos acesos; terrenos agrupados com contador.
- Arrastar para jogar com molas, tocar para escolher (acessível), pilha em destaque, vida animada.
- Tema roxo com contraste AA medido.

## Plano priorizado (próximas entregas do cliente web)

| P | Item | Por quê | Esforço |
|---|---|---|---|
| 1 | Tradução completa das mensagens do motor (prompts, labels de botões, nomes de fase) + EN como segundo idioma | Ainda vaza inglês em prompts de escolha ("Select any target", "Pay Mana Cost") | M |
| 2 | Combate legível: setas atacante→defensor, bloqueio por arrastar, atribuição de dano manual quando houver vários bloqueadores | Hoje o dano é distribuído automaticamente e o bloqueio é só por toque | M |
| 3 | Log de ações da IA em linguagem natural ("Forge AI conjurou Llanowar Elves") com destaque da carta | A IA age sem explicação | M |
| 4 | Layout desktop largo (≥ 1024 px): mão maior, detalhe de carta ao lado, hover | Hoje é a coluna mobile centralizada | M |
| 5 | Fim de jogo com revanche e placar da sala | Hoje volta ao início | P |
| 6 | Reconexão e salas que sobrevivem a restart (persistir código/assento; avisar quando a sala expira) | Restart do servidor encerra partidas | M |
| 7 | Escolha de deck (4–6 decks prontos curados) | Só 2 decks fixos | P |
| 8 | Ordem de gatilhos e escolhas complexas com UI própria | Hoje são respondidas automaticamente | G |

O Swing segue congelado (sem investimento), como no STRATEGY.
