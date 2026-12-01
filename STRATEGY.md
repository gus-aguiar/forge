# forge-clone Strategy

## Vision

<!-- vision: draft 2026-11-26 - vereditos recomendados pelo agente; vira author-approved quando o Gustavo aprovar -->

`forge-clone` existe para que o Forge jogue tão bem quanto calcula: uma camada de apresentação moderna sobre um motor de regras que não muda.
Serve quem joga Forge em Desktop e em Mobile, e transforma o estado do motor em uma mesa legível, responsiva e tátil.
É dono de exatamente uma coisa: a ponte e a apresentação entre o motor do Forge e o jogador (forge-gui sem cardsfolder, forge-gui-mobile, forge-gui-mobile-dev e os alvos Android/iOS).

### Regra de Ouro: o motor é intocável

forge-core, forge-game, forge-ai e forge-gui/res/cardsfolder não recebem mudanças desta frente.
Se a UI precisa de algo que o motor não expõe, a necessidade vira uma ADR em docs/adr/ pedindo um evento ou getter somente leitura, e nada é implementado no motor sem aprovação humana dessa ADR.
Uma correção de regra, de IA ou de carta, por mais óbvia que seja, vai para o upstream Card-Forge como contribuição separada, nunca para este redesign.
A prova é mecânica: git diff --stat contra master só mostra módulos permitidos, e a regressão determinística AI vs AI (sim -s 42, sim -s 1337) dá resultado idêntico antes e depois.

### Um cliente, dois alvos de primeira classe

O redesign aposta no cliente unificado libGDX; o cliente Swing (forge-gui-desktop) fica congelado como está, sem investimento novo.
Desktop e Mobile são ambos primeira classe: janela redimensionável de 1280x720 a 4K com hover, roda do mouse e atalhos, e telas de toque em retrato e paisagem com alvos de pelo menos 48dp e gestos de arrastar.
Uma tela que só funciona bem em um dos alvos não está pronta.
Diferenças entre alvos vivem em perfis de layout e de input, não em telas duplicadas.

### O jogador vê o jogo, não o motor

Nenhum ID interno, sufixo de debug, descrição crua de script ou predicado de alvo chega à tela; a ponte forge-gui sanitiza e formata via presenters somente leitura.
Cada cor de acento carrega um único significado mecânico, e todo número dinâmico usa dígitos tabulares.
Contraste mínimo WCAG AA em todo par texto/superfície, AAA nos indicadores críticos de prioridade e combate.
Animação, áudio e haptics existem para explicar o que aconteceu, especialmente as ações da IA; nunca atrasam a prioridade nem custam o orçamento de 60 FPS e bateria no Mobile.

### Tudo original, tudo GPL-3.0

Nenhuma arte, nome, marca, símbolo ou som de terceiros entra no projeto; ícones, paletas e molduras são autorais ou já pertencem ao Forge.
O jogo precisa ser plenamente jogável sem nenhuma arte de carta baixada, com molduras e glifos próprios como fallback de primeira classe.
Todo o trabalho segue sob GPL-3.0 e precisa poder voltar ao upstream sem bagagem de licença.

### Evidência real, merge humano

Toda entrega mostra a saída real de build JDK 17, testes, Checkstyle e regressão; resumo no lugar de saída não conta como prova.
O agente decide sozinho o que é técnico e reversível; prioridade de produto, gosto, dinheiro e qualquer coisa irreversível vão para o Gustavo.
Nenhum merge automático: todo merge em master é do Gustavo, e push acontece só em branch, nunca em master.
Frentes paralelas têm fronteiras de arquivo explícitas e uma ordem de integração definida antes de codar.

### Scope

Não é um fork do motor de regras, não é um mod de cartas, não é uma reimplementação do Forge, e não é um cliente MTG Arena com outro nome.
Não mantém o cliente Swing, não adiciona netplay, contas ou serviços online, e não traz monetização.
Não altera o comportamento de jogo: mesmas regras, mesma IA, mesmo resultado para a mesma seed.
CLAUDE.md e .maestri/ ficam fora dos commits.

Uma mudança está alinhada quando melhora como o jogador entende ou controla a partida em Desktop e Mobile, toca só módulos permitidos, preserva a regressão AI vs AI e vem com a saída real que prova isso.
Uma mudança deve ser recusada quando altera o motor sem ADR aprovada, só funciona em um alvo, expõe internals do motor ao jogador, usa material de terceiros, ou entra em master sem o merge do Gustavo.

## Revisão 2026-11-30 (proposta — aguarda o Gustavo, ver docs/DECISOES-PENDENTES.md #1)

Decisões tomadas pelo Gustavo em 2026-11-30 que substituem trechos do rascunho acima:

- **Alvo principal: web mobile-first** (PWA em React + TypeScript, ADR-0002), com o motor upstream no servidor via WebSocket. O cliente libGDX deixa de ser a aposta; o Swing segue congelado. O APK, se vier, embrulha o mesmo PWA.
- **Duas pessoas por link, só com nome**: única exceção online permitida (salas efêmeras, sem conta, sem dados pessoais guardados). Netplay do motor, contas e serviços online continuam fora.
- **Merge e deploy pelos agentes** em `gus/main` quando o CI (build + smoke Playwright) está verde, como diz o CLAUDE.md global. `master` continua espelho do upstream.
- **Upstream contínuo**: sync diário automático do Card-Forge master, gated por smoke, com deploy automático e rollback.
- **Identidade**: tema roxo com contraste AA medido e playmats originais (CSS/SVG).

Continuam valendo: Regra de Ouro (motor intocável; o único toque fora dos módulos novos é uma linha `<module>` no pom raiz), tudo original/GPL-3.0, animação nunca segura prioridade e respeita reduzir movimento, nenhum ID interno na tela.

## Hipotéticos (vereditos recomendados pelo agente)

O Gustavo não respondeu estes cenários; cada um fecha com o veredito que o agente recomenda e o melhor motivo.
Eles não fazem parte do teste de aceitação; o que importou deles já está dobrado no texto da Vision acima.

### H-1 Corrigir um bug de regra que a UI expõe
Proposta: ao redesenhar a Stack, a Vanguard acha um trigger que resolve na ordem errada em forge-game; a correção tem duas linhas.
Testa: "forge-core, forge-game, forge-ai e forge-gui/res/cardsfolder não recebem mudanças desta frente."
Veredito: não neste repo; vira issue/PR separado no upstream Card-Forge.
Motivo: a Regra de Ouro só protege se for absoluta; uma exceção "óbvia" quebra a garantia de regressão idêntica e mistura o redesign com mudanças de regra que o upstream precisa revisar.

### H-2 Um getter read-only novo em forge-game
Proposta: a projeção de dano letal precisa de um getter somente leitura em CombatView que não existe.
Testa: "a necessidade vira uma ADR ... e nada é implementado no motor sem aprovação humana dessa ADR."
Veredito: sim, mas só via ADR aprovada pelo Gustavo, e primeiro tentando derivar o dado dos TrackableObjects na ponte forge-gui.
Motivo: getter puro não muda o jogo, então bloquear para sempre seria dogma; mas a decisão de tocar o motor é exatamente o tipo irreversível-para-o-upstream que a regra reserva ao humano.

### H-3 Portar o design novo para o cliente Swing
Proposta: muitos jogadores de PC usam forge-gui-desktop; aplicar os tokens e a mesa nova também no Swing.
Testa: "o cliente Swing (forge-gui-desktop) fica congelado."
Veredito: não.
Motivo: duas implementações dobram o custo de cada tela e reabrem a divergência que o cliente unificado resolve; o caminho para quem está no PC é o runner LWJGL3 com janela redimensionável.

### H-4 Uma tela só para Mobile
Proposta: lançar o Mulligan novo só em Mobile agora e fazer o Desktop depois, porque o Mobile é onde a dor é maior.
Testa: "Uma tela que só funciona bem em um dos alvos não está pronta."
Veredito: não entra em master; pode viver em branch até os dois alvos estarem prontos.
Motivo: "depois" vira nunca, e o ADR-0001 mostra que os problemas mais caros (resize, input híbrido) aparecem justamente quando um alvo é tratado como secundário.

### H-5 Mostrar IDs de carta num modo desenvolvedor
Proposta: um toggle em Settings que mostra os IDs internos (142) e descrições cruas de script para quem reporta bugs.
Testa: "Nenhum ID interno ... chega à tela."
Veredito: sim, desligado por padrão, atrás do modo desenvolvedor que o Forge já tem, e nunca no fluxo normal de jogo.
Motivo: quem reporta bug ao upstream precisa desses dados, e esconder de vez piora o ecossistema; a regra protege o jogador, não o depurador que pediu explicitamente.

### H-6 Animação que segura a prioridade
Proposta: o voo da carta até a Stack leva 600 ms e a prioridade só volta ao jogador quando ele termina, para dar peso dramático.
Testa: "nunca atrasam a prioridade."
Veredito: não; a animação roda em paralelo e pode ser pulada, e há opção de reduzir movimento.
Motivo: em partidas longas contra IA, 600 ms por ação somam minutos, e o controle do jogador vale mais que a cena; o feedback explica, não bloqueia.

### H-7 Arte de carta oficial embutida
Proposta: embutir artes oficiais em baixa resolução para a mesa nova parecer completa logo no primeiro uso.
Testa: "Nenhuma arte, nome, marca, símbolo ou som de terceiros entra no projeto."
Veredito: não; o Forge segue baixando imagens pelo mecanismo que já existe, por escolha do usuário, e o fallback autoral é de primeira classe.
Motivo: embutir é distribuir material de terceiros dentro de um projeto GPL, risco jurídico que não se desfaz depois de publicado.

### H-8 Visual que imita um cliente comercial
Proposta: deixar a mesa parecida com um cliente comercial conhecido, porque os jogadores já conhecem aquele layout.
Testa: "não é um cliente MTG Arena com outro nome" e a direção "Tactical Arcane Tabletop".
Veredito: não; padrões de interação universais (arrastar para atacar, preview no hover) sim, identidade visual copiada não.
Motivo: copiar o visual traz risco de trade dress e apaga a identidade própria que o design system já definiu.

### H-9 Netplay redesenhado
Proposta: já que a mesa é nova, redesenhar também lobby e partidas em rede.
Testa: "não adiciona netplay, contas ou serviços online."
Veredito: não agora; telas de netplay que já existem herdam os tokens, mas nenhuma funcionalidade online nova.
Motivo: online traz servidor, segurança e moderação, uma superfície que não cabe numa frente que é só de apresentação, e o netplay do Forge mora no motor e no upstream.

### H-10 Merge automático quando o gate passa
Proposta: se verify-dod.sh ficar verde (escopo, testes, regressão), o agente faz merge sozinho em master para acelerar as seis frentes.
Testa: "Nenhum merge automático: todo merge em master é do Gustavo."
Veredito: não.
Motivo: o gate prova que nada quebrou, não que a mudança é a certa; gosto e prioridade de produto são decisões humanas, e a regra é fixa do Gustavo.

### H-11 Refatorar forge-gui para isolar a UI
Proposta: Nexus quer mover classes de forge-gui para novos pacotes e quebrar PlayerControllerHuman para facilitar os adaptadores.
Testa: "toca só módulos permitidos" e "fronteiras de arquivo explícitas."
Veredito: sim, em passos pequenos, dentro de forge-gui, com a regressão idêntica a cada passo e a ordem de integração do ADR-0001 respeitada.
Motivo: forge-gui é exatamente a ponte que o projeto possui, e é técnico e reversível; o risco real é conflito com as frentes paralelas, que a matriz de arquivos resolve.

### H-12 Telemetria de uso
Proposta: coletar quais telas e atalhos são usados para guiar o redesign com dados.
Testa: "não adiciona ... serviços online."
Veredito: não; usar playtests, smoke tests e feedback da comunidade.
Motivo: telemetria exige servidor e consentimento num projeto GPL comunitário que hoje não manda nada para fora, e a confiança perdida não volta com um rollback.
