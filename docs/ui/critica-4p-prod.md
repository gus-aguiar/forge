# Crítica: Commander 4p em prod (390 px)

Data: 2026-12-01 · Partida real em https://play.72-60-148-65.sslip.io: Commander com 4 jogadores (eu + 3 IAs), 12 turnos via Playwright 390×844. Protótipo: [/lab/4p](https://play.72-60-148-65.sslip.io/lab/4p).

| Prod: meu turno | Prod: alvo em outra mesa | Proposta (/lab/4p) |
|---|---|---|
| ![](screens/prod-4p-meu-turno.png) | ![](screens/prod-4p-alvo-em-outra-mesa.png) | ![](screens/lab-4p-mirando.png) |

## O que vimos
1. **Alvo invisível em outra mesa (crítico).** Gryff's Boon pediu "Escolha uma criatura alvo", mas minha mesa não tinha criatura nenhuma. O alvo estava na mesa da Forge AI 1, sem nenhum aviso na barra de oponentes nem nos pontos. Fiquei 18 ciclos travado, com "Cancelar" como único botão visível.
2. **Três botões ambíguos**: "Passar turno", "OK" e ⏭. "OK" na verdade passa a prioridade e não diz isso; "Passar turno" e ⏭ parecem a mesma coisa.
3. **Sem feed no Commander.** `<Feed>` só é renderizado no ramo 1×1 (`Game.tsx`, ramo `multi ? … : <>…<Feed/>`). As 3 IAs agem e nada explica o que aconteceu.
4. **Texto do motor vazando**: "Forge AI 1 is going first. Torre, you are going 4th." e "Gryff's Boon (28) - Gryff's Boon Escolha…".
5. **Piloto automático opaco**: o chip "AP" não diz se o jogo está passando, até onde vai nem por que parou. As paradas ficam numa tabela 9×2 escondida no menu.
6. **Campo ocupa ~45% da tela e fica vazio** no começo, enquanto a mão é espremida. Os pontos de paginação são anônimos (não dizem de quem é cada mesa).
7. **Faixa de oponentes**: o nome do comandante sai truncado ("Chromium, the M…") e não mostra a mão. O ponto de prioridade é pequeno demais para enxergar com o polegar em cima.

## Melhorias priorizadas
| P | Melhoria | Resolve | Esforço |
|---|---|---|---|
| 1 | Selo 🎯N por oponente + minimapa nomeado; pular direto para a mesa com alvo quando houver só uma | 1, 6 | P |
| 2 | Botão primário único contextual + "segure: passar até…" (fim do turno, meu turno, próxima parada) | 2, 5 | M |
| 3 | `<Feed>` também no multi, como faixa de 1 linha sob os oponentes, com "Parei porque…" | 3, 5 | P |
| 4 | Parada forçada quando um oponente mira você ou suas coisas (servidor: checar alvos do topo da pilha) | 5 | M |
| 5 | Escada de fases tocável para ligar e desligar paradas (marca vermelha) | 5 | P |
| 6 | Traduzir "is going first/Nth" e limpar o prefixo "Carta (id) - Carta" dos prompts | 4 | P |
| 7 | Faixa de oponentes: vida grande + ✋mão + ⚔cd, anel de turno e ponto de prioridade pulsante; comandante só no toque | 7 | P |
| 8 | Campo com altura pelo conteúdo e mão maior; pavio de 20 s no "Aguardando" em mesas humanas | 6 | M |
