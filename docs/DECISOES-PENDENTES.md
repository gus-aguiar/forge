# Decisões pendentes (para o Gustavo)

Itens que o agente não decide sozinho (produto, gosto, dinheiro, contas, terceiros). Cada um tem uma recomendação; nada aqui bloqueia o trabalho.

| # | Data | Decisão | Recomendação do agente | Status |
|---|---|---|---|---|
| 1 | 2026-11-30 | O `STRATEGY.md` (rascunho de 26/11) diz: cliente libGDX, "sem netplay", "nenhum merge automático". As decisões de hoje foram: web mobile-first em React, salas 2 jogadores por link, e o CLAUDE.md global libera merge/deploy pelos agentes. | Aprovar a revisão proposta em `STRATEGY.md` (seção "Revisão 2026-11-30"): web como alvo principal; salas por link sem conta como única exceção online; merge automático com CI verde em `gus/main`. A Regra de Ouro (motor intocável) continua. | aberta |
| 2 | 2026-11-30 | Recrutar funcionários no canvas (Ferreiro/QA) exige o terminal do orquestrador em modo Maestro. | Ligar o Maestro no terminal `orq-forge-clone` se quiser equipe em paralelo nas próximas noites. | aberta |
| 3 | 2026-11-30 | O fallback noVNC (forge.72-60-148-65.sslip.io) ainda roda (~1,2 GB de RAM) e é uma sessão Swing compartilhada. | Desligar quando o cliente web cobrir o que você usa no desktop; libera RAM na VPS. | aberta |
| 4 | 2026-11-30 | Imagens de cartas vêm do CDN do Scryfall direto no navegador do jogador (como o Forge faz). | Manter; se a vitrine for divulgar amplamente, avaliar um proxy com cache no servidor para não depender do navegador falar com terceiros. | aberta |
| 5 | 2026-11-30 | Monitor de uptime (vitrine-kit) para `play.` | Cadastrar no monitor da vitrine (exige a conta do serviço de uptime). | aberta |
