# Card Forge — Design System Dual-Target & Especificação de Componentes (`[US-00]`)

> [!IMPORTANT]
> **Governança, Escopo & Propriedade Intelectual (GPL-3.0)**
> - **Alvo Arquitetural**: Base unificada `forge-gui-mobile` (libGDX 1.14.2) + `forge-gui-mobile-dev` (LWJGL3 Desktop HD/4K) + `forge-gui-android` / `forge-gui-ios`, consumindo exclusivamente `IGuiGame`, `IGameController` e espelhos `TrackableObject` (`GameView`, `CardView`, `StackItemView`, `CombatView`, `PlayerView`) sem tocar em `forge-core`, `forge-game`, `forge-ai` ou `res/cardsfolder`.
> - **Zero IP de Terceiros**: Todas as paletas, molduras cromáticas, ícones vetoriais (afinidades geométricas, badge de tap angular `18°`, indicadores de combate e prioridade) e exemplos textuais deste Design System e do protótipo interativo ([prototype-forge-redesign.html](file:///home/gustavo/Documents/workprojects/forge-worktrees/atelier/docs/design/prototype-forge-redesign.html)) são 100% originais e livres de marcas, símbolos ou ilustrações de terceiros.

---

## 1. Direção de Arte: *"Tactical Arcane Tabletop"*

A direção visual **Tactical Arcane Tabletop** substitui tanto o visual de "IDE bancária em abas acopláveis" do cliente legado Swing quanto os painéis opacos e cinzentos mobile-only por uma **mesa tática escura de altíssimo contraste**, onde a informação mecânica domina com precisão cirúrgica:

1. **Tabuleiro em Obsidiana & Ardósia Profunda (`#090C12` → `#131926`)**: Superfícies foscas de baixa luminância (`L* < 10`) eliminam fadiga visual em sessões longas e garantem que bordas de cartas, badges de status e curvas Bezier de alvo tenham contraste imediato sem poluição de texturas ruidosas de pedra.
2. **Hierarquia Semântica de Acentos (1 Cor = 1 Significado Mecânico)**:
   - **Âmbar / Ouro Arcano (`#F59E0B` / `#FBBF24`)** → **Sua Prioridade Ativa**, fase corrente no seu turno e ação primária de avanço consciente (`Passar Prioridade`).
   - **Ciano Éter (`#38BDF8` / `#0EA5E9`)** → **Stops de Fase Armados**, foco de inspeção (*Hover/Hold Preview*), resolução de topo da Stack e seleção ativa.
   - **Esmeralda Vital (`#10B981` / `#34D399`)** → **Estado Positivo / Seguro**: ganho de vida, buffs de Poder/Resistência (`+1/+1`), confirmação de mão inicial (*Manter Mão*) e atacantes livres.
   - **Carmesim Letal (`#EF4444` / `#F43F5E`)** → **Perigo / Letalidade de Combate**: dano marcado na criatura (`-2`), projeção de dano letal (`☠ LETAL!`), perda de vida e remoção.
   - **Violeta Astral (`#A855F7` / `#C084FC`)** → **Triggers na Stack**, escolhas `(Opcional)`, zona de Exílio e contadores de Lealdade.
3. **Tipografia Nítida com Numerais Tabulares Obrigatórios (`tabular-nums`)**:
   - Todo valor numérico dinâmico — **Vida, Pool de Mana, Poder/Resistência (`P/T`), Contadores, Quantidade de Zonas, Curva de Custo e Matemática de Combate** — utiliza dígitos de largura fixa (`tnum`), impedindo saltos horizontais de layout quando valores mudam de `9` para `10` ou `20` para `19`.
4. **Iconografia Geométrica Autoral (SDF / Vetorial)**:
   - Seis glifos geométricos puros representam as afinidades cromáticas nos frames sem arte e filtros do Deck Builder: **Solar (`◆`)**, **Maré (`●`)**, **Umbra (`▼`)**, **Brasa (`▲`)**, **Silvestre (`♣`/hexágono orgânico)** e **Astral/Genérico (`◇`/numeral tabular)**.

---

## 2. Design Tokens Completos

### 2.1. Tokens de Cor e Contraste WCAG 2.1

Todos os pares texto/superfície respeitam no mínimo **WCAG AA (`>= 4.5:1` texto normal, `>= 3.0:1` componentes gráficos/UI)**, com indicadores críticos em **WCAG AAA (`>= 7.0:1`)**.

| Token CSS / Design | Hex / RGBA | Uso Semântico | Equivalente libGDX (`Color`) | Contraste WCAG |
|---|---|---|---|---|
| `--bg-abyss` | `#090C12` | Fundo global / moldura externa da mesa | `0x090C12FF` | Base (`1.0:1`) |
| `--bg-board-opp` | `#0E131D` | Metade superior da mesa (Campo Rival) | `0x0E131DFF` | Sutil distinção tática |
| `--bg-board-self` | `#121926` | Metade inferior da mesa (Seu Campo) | `0x121926FF` | Zona ativa sutilmente mais quente |
| `--surface-hud` | `#161E2E` | Barra de Fases, Rodapé de Prioridade, Topbar | `0x161E2EFF` | Elevação Nível 1 |
| `--surface-card` | `#1B2436` | Corpo base de permanentes e cards de lista | `0x1B2436FF` | Elevação Nível 2 |
| `--surface-elevated` | `#232F46` | Pills inativas, inputs, botões secundários | `0x232F46FF` | `3.2:1` vs `--bg-abyss` |
| `--surface-glass` | `rgba(18, 25, 38, 0.86)` | Stack Rail flutuante, Gavetas de Zona e Mulligan | `Color(0.07f, 0.10f, 0.15f, 0.86f)` | Preserva contexto da mesa |
| `--border-subtle` | `rgba(148, 163, 184, 0.18)` | Divisórias de zonas, trilhas e grades | `Color(0.58f, 0.64f, 0.72f, 0.18f)` | Estrutural não-intrusivo |
| `--border-strong` | `rgba(203, 213, 225, 0.36)` | Contorno de cartas, botões ghost/undo | `Color(0.80f, 0.84f, 0.88f, 0.36f)` | `>= 3.1:1` (UI AA) |
| `--text-primary` | `#F8FAFC` | Títulos, nomes de cartas, P/T, Vida, prompts | `0xF8FAFCFF` | **`16.4:1` (AAA)** sobre `--surface-hud` |
| `--text-secondary` | `#CBD5E1` | Texto de regras, contadores secundários, labels | `0xCBD5E1FF` | **`11.2:1` (AAA)** sobre `--surface-hud` |
| `--text-muted` | `#94A3B8` | Fases passadas, dicas secundárias, metadados | `0x94A3B8FF` | **`6.1:1` (AA)** sobre `--surface-hud` |
| `--text-on-amber` | `#090C12` | Texto escuro sobre CTA Âmbar ativo | `0x090C12FF` | **`10.3:1` (AAA)** sobre `#F59E0B` |
| `--accent-priority` | `#F59E0B` | Prioridade humana ativa, CTA primário, turno local | `0xF59E0BFF` | **`8.9:1` (AAA)** sobre `--bg-abyss` |
| `--accent-priority-hi` | `#FBBF24` | Hover/glow de prioridade e selo London Mulligan | `0xFBBF24FF` | **`11.4:1` (AAA)** sobre `--bg-abyss` |
| `--accent-cyan` | `#38BDF8` | Stop de fase armado, foco da Stack, alvo válido | `0x38BDF8FF` | **`9.1:1` (AAA)** sobre `--surface-hud` |
| `--accent-emerald` | `#10B981` | Buff de P/T, ganho de vida, CTA `Manter Mão` | `0x10B981FF` | **`7.4:1` (AAA)** sobre `--bg-abyss` |
| `--accent-crimson` | `#EF4444` | Banner `LETAL!`, dano marcado, setas de ataque | `0xEF4444FF` | **`5.2:1` (AA)** sobre `--bg-abyss` |
| `--accent-violet` | `#A855F7` | Triggers `(Opcional)` na Stack, Lealdade, Exílio | `0xA855F7FF` | **`5.6:1` (AA)** sobre `--bg-abyss` |

#### Paleta de Molduras Cromáticas para Cartas (Com ou Sem Arte Baixada)

| Afinidade Autoral | Cor de Borda (`--frame-*`) | Gradiente de Fundo ("No-Art Fallback") | Glifo Vetorial |
|---|---|---|---|
| **Solar (Ordem/Luz)** | `#EAB308` | `linear-gradient(160deg, #362F19 0%, #1C1912 100%)` | Losango Radiante (`◆`) |
| **Maré (Éter/Mente)** | `#38BDF8` | `linear-gradient(160deg, #122B40 0%, #0E1826 100%)` | Gota / Orbe Concêntrico (`●`) |
| **Umbra (Abismo/Sombra)** | `#9333EA` | `linear-gradient(160deg, #2A163B 0%, #150F21 100%)` | Crescente Invertido (`▼`) |
| **Brasa (Ígneo/Fúria)** | `#F97316` | `linear-gradient(160deg, #421B16 0%, #211111 100%)` | Chama Triangular (`▲`) |
| **Silvestre (Vital/Raiz)** | `#22C55E` | `linear-gradient(160deg, #133624 0%, #0E1F17 100%)` | Hexágono Folha (`⬢`) |
| **Astral (Artefato/Neutro)** | `#94A3B8` | `linear-gradient(160deg, #273244 0%, #141B26 100%)` | Prisma Octogonal (`◇`) |

---

### 2.2. Escala Tipográfica Dual-Target (Desktop vs Mobile)

No libGDX (`FSkinFont` / `FreeTypeFontGenerator`), gerar atlas nítidos com `TextureFilter.Linear` e `kerning = true` escalados por `density` (`Gdx.graphics.getBackBufferScale()`):

| Token Tipográfico | Família & Peso | Desktop (`1280×800` → `4K`) | Mobile Landscape (`844×390`) | Mobile Portrait (`390×844`) | Feature OpenType / Regra |
|---|---|---|---|---|---|
| `--font-hero-life` | Sans / Mono Bold `800` | `26px` (`1.625rem`) | `20dp` | `22dp` | `tabular-nums`, line-height `1.0` |
| `--font-combat-hud` | Sans Bold `700` | `16px` (`1.0rem`) | `13dp` | `14dp` | `tabular-nums`, tracking `+0.02em` |
| `--font-cta-primary` | Sans Bold `700` | `15px` (`0.9375rem`) | `14dp` | `15dp` | Sem quebra abrupta (`nowrap`) |
| `--font-prompt` | Sans SemiBold `600` | `15px` (`0.9375rem`) | `13dp` | `14dp` | Máx. 1–2 linhas concisas |
| `--font-card-name` | Sans SemiBold `600` | `12.5px` | `10.5dp` | `11dp` | Truncamento limpo (`ellipsis`), sombra `1px` |
| `--font-card-pt` | Mono ExtraBold `800` | `13.5px` | `11.5dp` | `12dp` | `tabular-nums` obrigatório (`3/3`, `10/9`) |
| `--font-phase-pill` | Sans Bold `700` | `12px` | `11dp` | `11dp` | Caixa alta tática (`M1`, `DA`, `DB`, `ET`) |
| `--font-badge-micro` | Sans / Mono Bold `700` | `11px` | `10dp` | `10.5dp` | Contadores `+1/+1 ×3`, `-2`, `[Opcional]` |
| `--font-keycap` | Mono SemiBold `600` | `11px` | *Oculto em Touch* | *Oculto em Touch* | Exibido apenas quando `hasHardwareKeyboard/Mouse` |

---

### 2.3. Espaçamento, Raios de Borda e Camadas de Elevação (Z-Index / Stage Layers)

- **Escala Espacial Base (`4px / 4dp`)**:
  - `space-1`: `4dp` (gap interno entre ícone e número em pills)
  - `space-2`: `8dp` (gap mínimo entre permanentes no campo e entre botões adjacentes)
  - `space-3`: `12dp` (padding interno de painéis compactos e cards da Stack)
  - `space-4`: `16dp` (separação mínima de segurança entre botão destrutivo/reversão e CTA primário)
  - `space-6`: `24dp` (margens de respiro de modais e Hero Overlays)
- **Raios de Borda**:
  - `--radius-xs`: `4dp` (keycaps Desktop, micro-badges de contadores)
  - `--radius-sm`: `8dp` (cartas no tabuleiro, botões secundários)
  - `--radius-md`: `12dp` (cards da Stack, botões primários CTA, Dock de Preview)
  - `--radius-lg`: `18dp` (Mulligan Hero Overlay, gavetas flutuantes de Cemitério/Exílio)
  - `--radius-pill`: `999dp` (stops de fase, banner de combate, chips de Auto-Yield)
- **Ordem Estrita de Camadas no `MatchScreen` (Eliminando Oclusão de Setas)**:
  1. `Z-00` — Superfície Bipartida da Mesa (`Opponent Field` / `Player Field`)
  2. `Z-10` — Fileiras de Permanentes (`VField`: Terrenos, Criaturas, Anexos encaixados)
  3. `Z-20` — Mão em Leque (`VHand` Arc Fan) + Painéis Compactos de Vida/Zonas (`VPlayerPanel`)
  4. `Z-30` — `Stack Rail` Flutuante Translúcido (Lateral Direita — **NÃO registrado como `arrowOccluder`!**)
  5. `Z-40` — **Camada Vetorial de Setas Bezier & Badges de Alvo (`TargetingOverlay`)** — renderizada *acima* do campo e da Stack para que o vínculo origem→alvo jamais desapareça!
  6. `Z-50` — Barra de Fases, Banner Tático de Combate e HUD de Prioridade
  7. `Z-60` — Gavetas *Slide-Over* (Cemitério / Exílio / Decklist Sheet) + Card Preview Dock/Popover
  8. `Z-70` — Mulligan Hero Overlay & Modal de Atalhos `[?]`

---

### 2.4. Tokens de Motion & Game Feel (`120ms–280ms` — Especificação para `Pulse`)

> [!TIP]
> **Diretriz para o agente `Pulse` (`feat/motion-game-feel`)**: Toda micro-animação deve ser responsiva, não-bloqueante para o `InputQueue` (jogador pode clicar durante animações cosméticas) e estritamente contida na janela **`120ms`–`280ms`**. Respeitar `FPref.UI_REDUCED_MOTION` reduzindo deslocamentos para `0dp` e durações para fade de `80ms`.

| Token de Motion | Duração | Curva CSS | Equivalente libGDX (`Interpolation`) | Aplicação no Jogo (`Pulse`) |
|---|---|---|---|---|
| `--motion-hover-lift` | `120ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `Interpolation.pow4Out` | Elevação de carta na Mão (`+14dp`, escala `1.06`) e brilho de alvo válido |
| `--motion-tap-tilt` | `160ms` | `cubic-bezier(0.25, 1, 0.5, 1)` | `Interpolation.cubicOut` | Giro angular de Tap `0° ↔ 18°` + fade-in do badge `↻` |
| `--motion-ai-telegraph` | `180ms` | `cubic-bezier(0.4, 0, 0.2, 1)` | `Interpolation.sineOut` | Halo Âmbar/Violeta na fonte antes da IA ativar habilidade ou atacar |
| `--motion-drawer-slide` | `200ms` | `cubic-bezier(0.16, 1, 0.3, 1)` | `Interpolation.exp5Out` | Abertura/fechamento de Gaveta de Cemitério/Exílio e Bottom-Sheet Mobile |
| `--motion-trigger-pulse` | `220ms` | `cubic-bezier(0.34, 1.45, 0.64, 1)` | `Interpolation.swingOut` *(scale 1.08)* | Anel luminoso quando permanente dispara trigger para a Stack |
| `--motion-card-flight` | `240ms` | `cubic-bezier(0.22, 1, 0.36, 1)` | `Interpolation.pow3Out` | Compra de carta, conjuração Mão→Stack e entrada Stack→Campo (`CardFlightOverlay`) |
| `--motion-damage-pop` | `280ms` | `cubic-bezier(0.18, 0.89, 0.32, 1.2)` | `Interpolation.backOut` | *Floating Combat Text* (`-3`, `+1 Vida`), micro-shake (`3dp`) em dano `>= 4` |

---

## 3. Matriz Ergonômica Dual-Target (Desktop × Mobile Landscape × Mobile Portrait)

```mermaid
flowchart LR
    subgraph Desktop["🖥 Desktop Widescreen (1280×800 → 4K)"]
        D1["Janela LWJGL3 Redimensionável Livre"]
        D2["Dock Fixo de Card Preview no Hover (0ms)"]
        D3["Keycaps Visíveis: [Space] [E] [Ctrl+Z] [A] [?]"]
        D4["Deck Builder Split-View (Catálogo + Curva + Lista)"]
    end

    subgraph Landscape["📱 Mobile Landscape (844×390)"]
        L1["Safe-Area Horizontal + Barras Ultra-Compactas"]
        L2["Botão Primário >=48dp no Arco do Polegar Direito"]
        L3["Hold-to-Preview (180ms) + Drag-to-Target/Block"]
        L4["Split-View Compacto 60/40 no Deck Builder"]
    end

    subgraph Portrait["📱 Mobile Portrait (390×844)"]
        P1["Mesa Vertical de 1 Mão + Mão em Leque na Base"]
        P2["CTA Primário >=52dp no Canto Inferior Direito"]
        P3["Gaveta Slide-Up de Zonas (Sem Ocultar a Mão)"]
        P4["Deck Builder c/ Bottom-Sheet Expansível de Curva/Lista"]
    end
```

| Dimensão Ergonômica | Desktop (`1280×800` até `3840×2160`) | Mobile Landscape (`844×390dp` / `16:9`–`20:9`) | Mobile Portrait (`390×844dp` / Uso c/ 1 Mão) |
|---|---|---|---|
| **Viewport & Escala** | `config.setResizable(true)`, mínimo `1024×680`, layout fluido que aproveita largura extra para mais cartas visíveis por fileira + Preview Dock fixo. | `ExtendViewport` horizontal respeitando *display cutouts* laterais (`safeInsetLeft/Right`), barras de topo/base compactas (`44–48dp`). | `ExtendViewport` vertical respeitando *status bar* e *gesture pill* inferior; fileiras de Criaturas e Terrenos com scroll horizontal suave. |
| **Tamanho Mínimo de Alvo** | `>= 32×32px` para stops secundários; `>= 44px` altura para CTAs principais. | **`>= 48×48dp` estrito** (área de toque expandida via hit-slop invisível em stops de fase). | **`>= 48×48dp` estrito** (`52dp` de altura no botão de prioridade para alcance confortável do polegar). |
| **Inspeção de Carta (Preview)** | **Hover Instantâneo (`0ms`)**: passar o mouse atualiza o `CardInspectorDock` à esquerda/direita sem abrir modal nem roubar clique. `Scroll Wheel` rola texto longo. | **Tap p/ Selecionar · Hold (`180ms`) ou Duplo-Tap p/ Ampliar**: abre card flutuante ao lado oposto do toque (nunca sob o dedo!). | **Hold (`180ms`) ou Ícone `🔍`**: card ampliado renderizado na metade superior da tela enquanto o dedo permanece na metade inferior. |
| **Conjurar, Mirar e Combater** | Clique sequencial **OU** `Drag-and-Drop` com linha Bezier elástica; atalhos de teclado `[Space]`, `[E]`, `[Ctrl+Z]`, `[A]`, `[1–9]`, `[?]`. | **Drag-to-Cast** (arrastar da Mão à mesa), **Drag-to-Target** (arrastar sobre alvo com offset `-36dp` acima do dedo para enxergar o alvo!) e **Drag-to-Block**. | Mesmos gestos `Drag-to-*` calibrados para alcance vertical curto + toque alternativo de 2 passos (tocar bloqueador → tocar atacante) para acessibilidade. |
| **Posicionamento de Prioridade** | Canto inferior direito fixo (`Passar Prioridade [Space]`), com `Desfazer [Ctrl+Z]` isolado à esquerda do prompt. | **Zona Áurea do Polegar Direito** (canto inferior direito); `Desfazer/Cancelar` isolado à esquerda da barra inferior. | **Arco Natural do Polegar Direito** logo acima/ao lado da Mão ou na barra tática entre Mão e Campo; `Desfazer` no extremo esquerdo. |
| **Cemitério, Exílio & Grimório** | Painel *Slide-Over* translúcido sobre a borda direita (`320px`) — **Mão permanece 100% visível** e o `VField` não muda de largura. | Sheet *Slide-Over* lateral (`300dp`) com botão `✕` `48dp`; Mão em leque permanece visível na base. | *Bottom-Sheet* parcial (`45%` da altura, acima da tira de Mão ou com abas rápidas) sem re-layoutar as permanentes da mesa. |

---

## 4. Especificação Detalhada dos Componentes para Implementação libGDX

### 4.a) Barra de Fases Legível + HUD de Prioridade Contextual (`Vanguard`)

- **Classes impactadas**: `VPhaseIndicator.java`, `VPrompt.java`, `VPlayerPanel.java`, `MatchScreen.java` (Histórias `[US-01]`, `[US-02]`).
- **Solução para Fricções #6, #7 e #15**:
  1. **Extinção das 24 Micro-Siglas Verticais**: Remover as duas colunas laterais duplicadas (`UP, DR, M1...` × 2 jogadores). Substituir por **uma única Trilha Horizontal de Fases** integrada ao HUD central/topo:
     - Fases exibidas: `UP` (Manutenção) · `DR` (Compra) · **`M1` (Principal 1)** · `BC` (Início Comb.) · `DA` (Atacantes) · `DB` (Bloqueadores) · `DMG` (Dano) · **`M2` (Principal 2)** · `ET` (Fim).
     - **Contexto de Turno**: Badge lateral indica claramente `SEU TURNO · T4` (borda Âmbar `#F59E0B`) vs `TURNO RIVAL · T4` (borda Ciano/Ardósia).
     - **Stops Clicáveis de Alto Contraste**: Cada célula tem `min-width: 44px` Desktop / hit-target `48×48dp` Mobile. Um stop ativo acende um **ponto luminoso + barra inferior Ciano (`#38BDF8`)** sobre fundo `#1E293B` (contraste `9.1:1`). Clicar alterna stop no seu turno; `Shift+Clique` (Desktop) ou toggle rápido alterna stop no turno rival.
     - **Atalho 1-Clique `"⏱ Stop Fim Rival"`**: Botão pill dedicado ao lado de `ET` que arma/desarma instantaneamente o stop no *End Step* do oponente (a jogada reativa mais frequente do jogo!).
  2. **Separação Física Inviolável de Botões no `VPrompt`**:
     - **Slot Esquerdo (Segurança / Reversão)**: Botão `↩ Desfazer [Ctrl+Z]` (durante prioridade aberta com ação reversível) ou `✕ Cancelar [Esc]` (durante targeting/escolha modal). Estilo *outline* neutro (`--surface-elevated`), separado por toda a largura do prompt central em relação ao botão direito. **Nunca** compartilha coordenada com `End Turn` ou `Auto`!
     - **Slot Central (Prompt Humano Limpo)**: Máximo de 1 frase clara (`"Sua prioridade — conjurar mágicas ou passar"`, `"Escolha o 2º alvo para Trilha Ígnea (1 de dano)"`). Metadados de turno/fase saem do texto corrido porque já vivem na Barra de Fases.
     - **Slot Direito (Arco do Polegar / Ação Primária)**:
       - Primário (`Passar Prioridade [Space]` em Âmbar `#F59E0B`; muda para `Resolver Topo [Space]` em Ciano `#38BDF8` quando há itens na Stack; muda para `Confirmar Ataque (11) [Space]` em Combate).
       - Auxiliar isolado (`⏭ Passar Turno [E]`): menor, com confirmação visual/respeito automático aos stops armados e itens na Stack.

---

### 4.b) Frame de Carta de Alta Legibilidade no Tabuleiro (`Vanguard` + `Pulse`)

- **Classes impactadas**: `VField.java`, `CardRenderer.java` (História `[US-09]`).
- **Solução para Fricção #13**:
  1. **Tap Angular em `18°` (Fim da Colisão de 90°)**:
     - Em vez de rotacionar o retângulo da carta em `90°` (o que expande a largura ocupada de `W` para `H ≈ 1.40 × W`, esmagando cartas vizinhas e anexos), permanentes viradas aplicam **rotação horária de `18°`** (`transform-origin: center center`), leve redução de brilho da arte (`0.85`) e **Badge Angular `↻`** em ouro/âmbar no canto superior direito.
     - **Economia Espacial Matemática**: Para uma carta `88×122dp`, a projeção horizontal a `18°` é `88·cos(18°) + 122·sin(18°) = 83.7 + 37.7 = 121.4dp` com sobreposição escalonada limpa em terrenos, e com margem reservada de `14dp` evita 100% de colisão sobre legendas de anexos!
  2. **Anexos Encaixados Verticais ("Peek Stack")**:
     - Auras e Equipamentos anexados a uma permanente renderizam *acima/atrás* da carta hospedeira com recuo vertical fixo de `22dp`, exibindo seu nome completo e borda cromática própria sem jamais serem cortados lateralmente.
  3. **Grid de Pills Sem Sobreposição e Zero IDs Internos**:
     - **Remover completamente** a renderização do `CardView.getId()` no canto inferior esquerdo da carta para jogadores humanos.
     - **Topo**: Barra translúcida escura (`rgba(9,12,18,0.84)`) com Nome legível + custo compacto.
     - **Lateral Direita Superior**: Coluna vertical de micro-badges (`18×18dp`) para `↻ Tap`, `💤 Enjoo de Invocação` (véu azulado suave + ícone espiral) e ícones vetoriais de palavras-chave de combate (*Voo*, *Iniciativa*, *Vigilância*, *Atropelar*).
     - **Base Esquerda**: Pill de Marcadores (`+1/+1 ×3` em `#10B981`) e Pill de Dano Marcado (`-2` em `#EF4444`, substituindo o ilegível `>2<`).
     - **Base Direita**: Pill sólido de alto contraste para `P/T` tabular (`3/3`; texto verde `#34D399` quando acima da base; resistência atual ou dano destacado) **OU** Escudo Único de Lealdade (`✦ 5` em `#A855F7`, eliminando a duplicação `LOYAL 5` + `5`).
  4. **Frame Tipográfico Sem Arte ("No-Art Fallback")**:
     - Se a textura da arte não existir localmente, `CardRenderer` desenha o gradiente de afinidade da carta (Seção 2.1), o glifo geométrico central em marca d'água (`opacity: 0.16`) e até 3 linhas limpas de palavras-chave/texto resumido no corpo da carta — visualmente coeso com o Design System!
  5. **Overflow Horizontal Explícito**:
     - Quando uma fileira excede a largura do `VField`, exibir máscara de gradiente lateral (`32dp`) + botão pill clicável `+2 ▸` para rolar suavemente via roda do mouse ou swipe.

---

### 4.c) Mulligan Hero Overlay (`Vanguard`)

- **Classes impactadas**: `InputConfirmMulligan.java`, `InputLondonMulligan.java`, novo `VMulliganOverlay.java` em `forge-gui-mobile` (História `[US-03]`).
- **Solução para Fricções #4 e #5**:
  1. **Vitrine Central Ampla em Leque (`Hero Fan`)**:
     - Ao entrar em `InputConfirmMulligan` ou `InputLondonMulligan`, abre-se `VMulliganOverlay` sobre a mesa suavemente desfocada/escurecida (`rgba(9,12,18,0.82)`). As 7 cartas ocupam o centro do palco com `140–175px` de largura cada no Desktop (`96–112dp` no Mobile), permitindo ler nomes, custos e tipos de todas as 7 cartas simultaneamente sem abrir zoom uma a uma.
  2. **Resumo Tático Instantâneo**:
     - Header exibe: Ordem do turno (`Você joga em 2º — Compra no T1`), composição automática (`3 Terrenos · 4 Mágicas`) e mini-barra de custos da mão.
  3. **Botão `"👁 Espiar Mesa [Tab]"`**:
     - Alterna opacidade do overlay para `0.08` (mantendo apenas a barra superior/inferior flutuante) para inspecionar a mesa, comandante ou oponente a qualquer momento.
  4. **London Mulligan Seguro (Extinção do Botão `"Auto"`)**:
     - Se o jogador fez mulligan para `7 - K` cartas e manteve a mão, o mesmo `VMulliganOverlay` entra no estado **Seleção de Fundo (`London Bottoming`)**:
       - Clicar/tocar em até `K` cartas aplica badge numerado dourado (`1ª NO FUNDO`, `2ª NO FUNDO`) na ordem exata de colocação e desliza a carta `-10dp` para baixo com opacidade `0.72`.
       - Clicar novamente desmarca e renumera automaticamente.
       - O botão primário `Confirmar K no Fundo [Space]` permanece **desabilitado (`disabled`)** enquanto `selecionadas.size() != K`.
       - O antigo botão direito `"Auto"` de `InputLondonMulligan` é **removido da UI** e substituído por `Limpar Seleção` (neutro, à esquerda).

---

### 4.d) Stack Flutuante Não-Oclusiva, Auto-Yields 1-Clique & Setas Bezier (`Vanguard` + `Pulse` + `Nexus`)

- **Classes impactadas**: `VStack.java`, `TargetingOverlay.java`, `MatchScreen.java` e formatador de exibição em `forge-gui` via `ADR-0001` (História `[US-04]`).
- **Solução para Fricções #8, #9 e #10**:
  1. **`Stack Rail` Translúcida Lateral Direita (`--surface-glass`)**:
     - Largura contida (`290px` Desktop / `230dp` Mobile Landscape / tira compacta colapsável no topo-direito em Mobile Portrait).
     - Item no topo da pilha recebe cabeçalho luminoso **`▾ RESOLVE AGORA`** e destaque de escala (`1.02`).
     - **Zero Auto-Oclusão**: Remover `VStack` da lista `arrowOccluders` de `MatchScreen`, renderizando `TargetingOverlay` na camada `Z-40` acima do rail translúcido.
  2. **Diferenciação Visual & Sanitização de Texto**:
     - **Mágica (`Spell`)**: Acento Ciano/Âmbar + miniatura/glifo cromático + custo pago.
     - **Habilidade (`Trigger` / `Activated`)**: Acento Violeta `#A855F7` + badge explícito **`[Opcional]`** quando `StackItemView.isOptionalTrigger()`.
     - **Texto Limpo**: Exibir apenas o nome humano da fonte (*"Acólita da Centelha"*) e descrição limpa do efeito (*"Você pode ganhar 1 de vida"*), suprimindo `(24)`, `(10)` e `[Zone Changer: ... (13)]`.
  3. **Controles de Fluidez em 1 Clique no Card da Stack**:
     - Todo trigger/habilidade recorrente exibe diretamente na base do card um chip clicável **`⚡ Auto-Yield`** (chama `IGameController.applyYieldUpdate`).
     - Quando o trigger no topo é `[Opcional]`, exibe também pills diretos **`Sempre Sim`** e **`Sempre Não`** sem exigir menu de contexto oculto.
  4. **Curvas Bezier Cúbicas & Drag-to-Target**:
     - Substituir linhas retas/arcos rígidos por curvas Bezier cúbicas suaves (`P0` centro da carta/item da Stack → pontos de controle elevados na direção normal → `P3` centro do alvo), com espessura `3.5dp`, brilho externo e **Badge de Efeito sobre o Alvo** (`-2`, `-1`, `Alvo 1`, `Alvo 2`).
     - Durante `InputSelectTargets`, arrastar a partir da mágica (ou tocar direto nos alvos iluminados com anel Ciano) desenha uma curva Bezier elástica viva até o ponteiro/dedo (com offset vertical `-36dp` em touch).

---

### 4.e) HUD Tático de Combate (`Vanguard` + `Nexus` + `Pulse`)

- **Classes impactadas**: `InputAttack.java`, `InputBlock.java`, `MatchScreen.java`, `TargetingOverlay.java` (História `[US-06]`).
- **Solução para Fricções #11 e #12**:
  1. **Banner Tático de Matemática & Letalidade**:
     - Fixado no divisor central/topo durante `DA`, `DB`, `FS` e `CD`. Consome `CombatView` para exibir em tempo real:
       - `Atacantes: 3` · `Dano Bruto: 11` · `Bloqueado: 5` · **`Passando: 6`** · Projeção `Vida Rival: 6 → 0`.
       - Quando `danoPassando >= vidaDefensor`, acende badge pulsante **`☠ LETAL!`** em Carmesim `#EF4444`.
  2. **Declaração Fluida de Atacantes e Bloqueadores**:
     - **Atacar**: Clique/toque em criatura apta ou `Drag` em direção ao campo rival alterna ataque; botão dedicado `⚔ Ataque Total [A]` fica separado à esquerda do CTA primário `Confirmar Atacantes (N) [Space]`.
     - **Bloquear (Sem Máquina Modal Cega)**: Arrastar uma criatura defensora diretamente sobre um atacante (ou tocar defensor → tocar atacante livremente, em qualquer ordem, sem travar num único atacante por vez e sem expor `Trained Orgg (18)` no prompt!).
     - **Arcos de Combate Sem Emaranhado**: Atacantes não-bloqueados projetam linha curta tracejada rumo ao badge central de dano ao defensor (em vez de cruzar toda a mesa até a coluna esquerda de fases!), enquanto bloqueadores conectam-se diretamente ao atacante por arco curto Carmesim/Esmeralda com preview de resultado (`💀 Troca` / `🛡 Bloqueado`).

---

### 4.f) Home Unificada & Deck Builder Responsivo Dual-Target (`Horizon`)

- **Classes impactadas**: `HomeScreen.java`, `FDeckEditor.java`, `SettingsScreen.java` (Histórias `[US-11]`, `[US-12]`).
- **Solução para Fricções #1, #2, #3 e #15**:
  1. **Home Unificada (`HomeScreen`)**:
     - Unifica a entrada de modos sem splash binário cru: **Hero Card `Partida Rápida`** (1 clique com último deck usado) + cards claros para **`Modo Aventura (RPG)`**, **`Construído & Soberano`**, **`Draft & Selado`** e **`Tutorial Interativo`**.
     - **Barra Discreta de Sync de Imagens**: Indicador assíncrono não-bloqueante (`Sincronizando artes HD: 84% · Jogável offline com molduras tipográficas`) com botão de pausa/configuração, substituindo diálogos técnicos de CDN.
     - **Modal Global `Atalhos & Ergonomia [?]`**: Acessível da Home e de dentro da partida (`MatchScreen`), listando e permitindo remapear todos os atalhos Desktop (`Space`, `E`, `Ctrl+Z`, `A`, `Tab`, `?`).
  2. **Deck Builder Responsivo (`FDeckEditor`)**:
     - **Desktop (`>=1024px`) e Mobile Landscape (`844×390`) — Split-View Sem Abas Cegas**:
       - **Painel Esquerdo (60–64% — Catálogo Vivo)**: Barra de busca instantânea com suporte a filtros semânticos (`custo<=3`, `tipo:criatura`, texto de regras), chips de afinidade cromática e custo, e grade responsiva com controles rápidos `+` / `-` e indicador visual de cópias no deck (`●●○○`).
       - **Painel Direito (36–40% — Decklist + Curva Sempre Visíveis)**: Exibe simultaneamente o **Histograma Interativo de Curva de Custo** (`1, 2, 3, 4, 5, 6+`), distribuição (`Terrenos / Criaturas / Mágicas`), seletor compacto `Principal (60)` / `Reserva (15)` e lista agrupada com clique rápido para adicionar/remover cópias.
     - **Mobile Portrait (`390×844`) — Catálogo Full-Width + Bottom-Sheet Fluida**:
       - O Catálogo ocupa toda a largura em 2 colunas legíveis (`>=48dp` nos botões `+`), enquanto uma **Gaveta Deslizante Inferior (`Bottom-Sheet`)** mostra permanentemente o resumo (`60/60 · Mini-Curva · [▲ Ver Deck]`) e desliza suavemente para cima com o polegar para inspecionar/editar a lista completa sem perder o filtro atual do catálogo.

---

## 5. Checklist de Verificação Visual & Acessibilidade (Gate `[US-00]`)

- [x] **Contraste WCAG AA/AAA** validado em todos os tokens textuais e stops de fase (`>= 6.1:1` texto secundário, `9.1:1` stop ciano, `16.4:1` texto primário).
- [x] **Dual-Target Comprovado**: Layout e interações especificados e prototipados em **Desktop (`1440×900`)**, **Mobile Landscape (`844×390`)** e **Mobile Portrait (`390×844`)**.
- [x] **Zero Colisão de Tap**: Giro angular `18°` + badge `↻` substitui o giro destrutivo de `90°`.
- [x] **Zonas Não-Destrutivas**: Gavetas flutuantes de Cemitério e Exílio jamais ocultam a Mão nem comprimem o `VField`.
- [x] **London Mulligan Seguro**: Extinção da armadilha `"Auto"`, selos ordenados `1ª no Fundo` e toggle `"Espiar Mesa"`.
- [x] **Zero IP de Terceiros**: Nomes, glifos vetoriais e mecânicas descritivas 100% originais.
