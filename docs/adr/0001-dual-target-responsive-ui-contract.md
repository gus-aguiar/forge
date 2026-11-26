# ADR-0001: Contrato Arquitetural de UI Responsiva Dual-Target, Input Unificado e Sanitização na Ponte `forge-gui`

- **Status**: Proposto (Gate Técnico da Fase 1 — Sprint 1)
- **Data**: 2026-11-23
- **Autor**: `Nexus` (Arquiteto de Integração UI↔Motor — branch `feat/arch-ui-contracts`)
- **Público-Alvo**: `Antigravity` (Tech Lead), `Atelier` (UX), `Vanguard` (Board/Match UI), `Horizon` (Home/DeckBuilder/Settings), `Pulse` (Motion/Audio), `Sentinel` (QA/DoD)
- **Módulos Governados**: `forge-gui` (exceto `res/cardsfolder`), `forge-gui-mobile`, `forge-gui-mobile-dev`, `forge-gui-android`, `forge-gui-ios`
- **Módulos Intocáveis (Zero Mudanças)**: `forge-core`, `forge-game`, `forge-ai`, `forge-gui/res/cardsfolder`, `forge-gui-desktop`

---

## Contexto e Problema

O redesign do Card Forge adota a base unificada libGDX 1.14.2 (`forge-gui-mobile` + runner LWJGL3 `forge-gui-mobile-dev` + targets `forge-gui-android` e `forge-gui-ios`) para entregar experiência **First-Class simultânea em Desktop (1280×720 até 4K/Ultrawide, mouse+teclado) e Mobile (Android/iOS em Landscape e Portrait, touch `>=48dp`)**, mantendo **100% de imutabilidade no motor de regras (`forge-game`), `forge-core`, `forge-ai` e `cardsfolder`**.

A auditoria estática do código-fonte atual revelou quatro bloqueios estruturais que precisam de contrato explícito antes da codificação paralela pelos times `Vanguard`, `Horizon` e `Pulse`:

1. **Janela travada e pipeline de viewport estático**: o runner Desktop bloqueia resize (`setResizable(false)`) e o ciclo `Forge.resize(int, int)` não atualiza câmera, dimensões globais, buffers de captura nem escalas cacheadas em `static final`.
2. ** Conflitos no pipeline de input híbrido**: `FGestureAdapter` intercepta e consome cliques direitos antes dos componentes, converte `scrolled` apenas em `pan` vertical sem suporte direto a fileiras horizontais, acopla hover (`mouseMoved`) à lista mutável de listeners de toque e não dispara `requestRendering()` quando `continuousRendering` está desligado.
3. **Vazamento de IDs internos e strings de debug do motor para o jogador**: chamadas implícitas/explícitas a `CardView.toString()`, `Card.toString()`, `WrappedAbility.getStackDescription()` e `TargetRestrictions.getVTSelection()` expõem sufixos `(142)`, `(H142)`, `[Zone Changer: ...]` e predicados crus de script na `VStack`, na `VPrompt` e em diálogos de escolha.
4. **Risco de colisão de merge entre worktrees paralelos**: quatro frentes de implementação (`Nexus`, `Vanguard`, `Horizon`, `Pulse`) convergem sobre `forge-gui` e `forge-gui-mobile`, exigindo fronteiras cirúrgicas por pacote/arquivo e ordem determinística de integração.

---

## 1. Contrato de Janela Redimensionável & Viewport Responsivo Dual-Target (Desktop + Mobile)

### 1.1. Diagnóstico Exato dos Bloqueios Atuais (`arquivo:linha`)

1. **Bloqueio explícito no runner LWJGL3**:
   - `forge-gui-mobile-dev/src/forge/app/GameLauncher.java:114-117`: em modo janela, chama `config.setWindowedMode(windowWidth, windowHeight)` (`:114`), trava `config.setResizable(false)` (`:115`) sem `config.setWindowSizeLimits(...)` e define `config.setHdpiMode(HdpiMode.Logical)` (`:117`).
   - `forge-gui-mobile-dev/src/forge/app/Main.java:156-158`: `DesktopAdapter.getRealScreenSize(boolean)` retorna `Gdx.graphics.getWidth()/getHeight()` (coordenadas lógicas sob `HdpiMode.Logical`, distintas de `getBackBufferWidth()/Height()` em monitores HiDPI/Retina/Wayland).
2. **Congelamento de `screenWidth`, `screenHeight` e `OrthographicCamera` no boot**:
   - `forge-gui-mobile/src/forge/Forge.java:75-76, 139, 215-225`: `screenWidth` e `screenHeight` são atribuídos **uma única vez** em `create()` (`:216-217`, com comentário explícito `:215`: *"screenWidth and screenHeight should be set initially and only change upon restarting the app"*), seguidos por `camera = new OrthographicCamera(screenWidth, screenHeight)` (`:219-221`) e detecção inicial `isPortraitMode = screenHeight > screenWidth` (`:223-225`).
   - `forge-gui-mobile/src/forge/Forge.java:1068-1083`: `Forge.resize(int width, int height)` **apenas** repassa `currentScreen.setSize(width, height)` (`:1071`), `splashScreen.setSize(width, height)` (`:1073`) e `currentScene.resize(width, height)` (`:1076`). Ele **não** atualiza `screenWidth`/`screenHeight` (`:896-902`), **não** recalibra `Forge.camera`, **não** atualiza `Gdx.gl.glViewport(...)`, **não** recalcula `adjustHeightModifier` (`:495, 710-721`), **não** atualiza telas empilhadas em `Dscreens` (`:97, 984`) e **não** trata minimização de janela (`width == 0 || height == 0` no GLFW).
3. **Dessincronia fatal entre `Classic.render()` e `FScreen.setSize()` (inversão de eixo Y e Scissor clipping)**:
   - `forge-gui-mobile/src/forge/Classic.java:20-26, 32-33`: a cada frame, `Classic.render` projeta `Forge.camera.combined` (`:20`), abre `Forge.getGraphics().begin(Forge.getScreenWidth(), Forge.getScreenHeight())` (`:21`) e sobrescreve `screen.screenPos.setSize(Forge.getScreenWidth(), Forge.getScreenHeight())` (`:22`) e `overlay.setSize(Forge.getScreenWidth(), Forge.getScreenHeight())` (`:33`).
   - `forge-gui-mobile/src/forge/Graphics.java:98-102, 180-254, 308-356`: `Graphics.begin` grava `regionHeight = regionHeight0`, usado por `adjustY` e `ScissorStack.pushScissors` para converter coordenadas Y top-down da UI para Y bottom-up do OpenGL. Se `currentScreen.setSize(newW, newH)` roda no `resize()` mas `Forge.screenWidth/Height` e `Forge.camera` permanecem em `(oldW, oldH)`, o layout posiciona filhos em `(newW, newH)` enquanto o batch renderiza, recorta (`ScissorStack`) e faz hit-testing deslocado para `(oldW, oldH)`.
   - Pelo mesmo motivo, `FScreen.draw` (`forge-gui-mobile/src/forge/screens/FScreen.java:158-168`) usa `Forge.getScreenWidth() - getWidth()` (`:164`) ao desenhar telas sobre `getLandscapeBackdropScreen()` (`HomeScreen.instance`, `:122-134`), desalinhando painéis laterais caso `HomeScreen.instance` e `Forge.screenWidth` não acompanhem o resize.
4. **Constantes `static final` congeladas no classload (`Utils` e Views)**:
   - `forge-gui-mobile/src/forge/util/Utils.java:10-12, 24-30, 38-42`: `SCREEN_WIDTH`, `SCREEN_HEIGHT`, `HEIGHT_RATIO`, `AVG_FINGER_WIDTH` e `AVG_FINGER_HEIGHT` são `static final` avaliados uma única vez quando a classe `Utils` é carregada.
   - Dezenas de componentes copiam esses valores em campos `static final`, impedindo adaptação quando a janela muda de 720p para 1440p/4K:
     - `VPrompt.HEIGHT`, `BTN_WIDTH`, `PADDING`, `FONT` (`forge-gui-mobile/src/forge/screens/match/views/VPrompt.java:38-40, 48, 65-66`)
     - `VStack.CARD_WIDTH`, `CARD_HEIGHT`, `BORDER_THICKNESS`, `PADDING`, `MARGINS` (`forge-gui-mobile/src/forge/screens/match/views/VStack.java:55-60`)
     - `TargetingOverlay.BORDER_THICKNESS`, `ARROW_THICKNESS`, `ARROW_SIZE` (`forge-gui-mobile/src/forge/screens/match/TargetingOverlay.java:39-41`)
     - `FScreen.DefaultHeader.HEIGHT` (`forge-gui-mobile/src/forge/screens/FScreen.java:212`), `SettingsScreen.SETTING_HEIGHT` (`SettingsScreen.java:15`), `HomeScreen` (`HomeScreen.java:46, 236`).
5. **Buffers, Framebuffers (FBOs), Texturas de Transição e `TargetingOverlay`**:
   - `forge-gui-mobile/src/forge/util/ScreenUtil.java:21-44, 59-65, 74-96`: captura `width = Forge.getScreenWidth()`, `height = Forge.getScreenHeight()`, aloca `ByteBuffer pixels` fixo (`width * height * 4`, `:30-31`) e `screenshotTexture = new Texture(width, height, RGB565)` (`:40`). Redimensionar a janela invalida a geometria usada por `glCopyTexSubImage2D` (`:61`), `glReadPixels` (`:78`) e `TransitionScreen` (`TransitionScreen.java:254-279`).
   - `forge-gui-mobile/src/forge/card/CardImageRenderer.java:442-508` e `forge-gui-mobile/src/forge/assets/FBufferedImage.java:19-20, 71-122`: `frameCache` guarda até 64 FBOs renderizados nas dimensões antigas do card; mudar a resolução sem limpar o cache estica texturas de baixa resolução ou desperdiça VRAM.
   - `forge-gui-mobile/src/forge/screens/match/TargetingOverlay.java:79-109, 288-302` e `MatchScreen.java:912-993`: `updateArrowVisibility()` lê `scroller.screenPos` (`MatchScreen.java:913`) e `CardAreaPanel.getTargetingArrowOrigin()` lê `cardDisplay.screenPos` (`VCardDisplayArea.java:882-904`), enquanto `playerArrowBulge` (`TargetingOverlay.java:300`) usa `Forge.getScreenHeight() / 2f`. Como `screenPos` só é atualizado durante `Graphics.draw(FDisplayObject)` (`Graphics.java:275-281`), `Forge.screenHeight` desatualizado distorce o arco das setas e qualquer frame renderizado sem `revalidate()` completo usa origens antigas.
   - `forge-gui/src/main/java/forge/localinstance/properties/ForgeConstants.java:401`: `isGdxPortLandscape` lê `switch_orientation.ini` estaticamente no startup e é consultado em `InputSelectTargets.java:112, 123, 127`, ignorando orientação automática/redimensionamento no Desktop.

### 1.2. Plano de Implementação Segura (Desktop Live Resize + Mobile Intacto)

#### A. Breakpoints e Perfis de Layout (`ViewportProfile`)
Criar `forge.util.ViewportProfile` (em `forge-gui-mobile/src/forge/util/`) calculado a partir de `(logicalWidth, logicalHeight, GuiBase.isMobile(), isTablet)`:

| Perfil | Condição de Ativação | Comportamento de Orientação & Escala |
|---|---|---|
| **`DESKTOP_ULTRAWIDE`** | `!GuiBase.isMobile() && aspect >= 2.05f && width >= 1600` | `isPortraitMode = false`; max-width centralizado ou colunas laterais fixas (Stack + Log visíveis sem cobrir o campo); escala de UI ancorada em altura lógica com clamp `1.0x..1.6x`. |
| **`DESKTOP_WIDESCREEN`** | `!GuiBase.isMobile() && width >= height && width >= 960` | `isPortraitMode = false`; layout horizontal 16:9 / 16:10 (1280×720 nominal a 3840×2160 4K); split-view no Deck Builder (`width >= 1280`). |
| **`DESKTOP_DEV_PORTRAIT`** | `!GuiBase.isMobile() && height > width` (somente quando `desktopAutoOrientation` ativo ou flag CLI `portrait`) | Permite testar layout Portrait no runner Desktop ao estreitar a janela abaixo da razão `1:1`, recomputando `FScreen` sem reiniciar. |
| **`MOBILE_LANDSCAPE`** | `GuiBase.isMobile() && width >= height` | Comportamento Android/iOS Landscape preservado; touch targets `>= 48dp` via `Gdx.graphics.getDensity()`. |
| **`MOBILE_PORTRAIT`** | `GuiBase.isMobile() && height > width` | Comportamento Android/iOS Portrait preservado; gavetas compactas e barra inferior na zona do polegar. |

#### B. Mudanças Cirúrgicas em `GameLauncher.java` (`forge-gui-mobile-dev`)
1. Em `GameLauncher.java:114-117`:
   - Substituir `config.setResizable(false)` por `config.setResizable(true)`.
   - Adicionar `config.setWindowSizeLimits(960, 600, -1, -1)` (garantindo janela mínima funcional, mantendo `1280×720` como default quando `Config` não especificar outro tamanho).
   - Manter `config.setHdpiMode(HdpiMode.Logical)` (`:117`), delegando o ajuste do framebuffer físico (`getBackBufferWidth()/Height()`) para `Forge.resize`.
   - No `Lwjgl3WindowAdapter` (`:119-139`), persistir `(width, height)` em `Config.instance().getSettingData()` apenas quando `!Gdx.graphics.isFullscreen()` e dimensões `>= 960×600`.

#### C. Sequência Canônica de `Forge.resize(int width, int height)` (`forge-gui-mobile`)
Substituir o corpo de `Forge.resize(int width, int height)` (`Forge.java:1068-1083`) pela sequência determinística abaixo:

```java
@Override
public void resize(int width, int height) {
    // 1. Guard contra minimização/iconificação no Windows/X11/Wayland (envia 0x0)
    if (width <= 0 || height <= 0 || isDisposed) {
        return;
    }
    final boolean sizeChanged = (width != screenWidth || height != screenHeight);
    final boolean prevPortrait = isPortraitMode;

    // 2. Sincronizar viewport OpenGL com backbuffer físico (compatível com HdpiMode.Logical e Retina/Wayland)
    Gdx.gl.glViewport(0, 0, Gdx.graphics.getBackBufferWidth(), Gdx.graphics.getBackBufferHeight());

    // 3. Atualizar estado global e câmera ortográfica em unidades lógicas
    screenWidth = width;
    screenHeight = height;
    if (camera != null) {
        camera.viewportWidth = width;
        camera.viewportHeight = height;
        camera.position.set(width / 2f, height / 2f, 0f);
        camera.update();
    }

    // 4. Atualizar orientação dinâmica no Desktop (Android/iOS mantêm controle nativo)
    if (!GuiBase.isMobile() && desktopAutoOrientation) {
        isPortraitMode = height > width;
    }
    adjustHeightModifier(width, height);

    // 5. Atualizar métricas escaladas e buffers dependentes de resolução
    Utils.updateScreenMetrics(width, height);
    if (ScreenUtil.instance != null && sizeChanged) {
        ScreenUtil.instance.onResize(width, height);
    }

    // 6. Propagar layout para backdrop, pilha de telas, tela ativa, cena Adventure e overlays
    if (HomeScreen.instance != null && HomeScreen.instance != currentScreen) {
        HomeScreen.instance.setSize(width, height);
        HomeScreen.instance.revalidate(true);
    }
    for (FScreen stacked : Dscreens) {
        if (stacked != currentScreen) {
            stacked.setSize(width, height);
        }
    }
    if (currentScreen != null) {
        currentScreen.setSize(width, height);
        currentScreen.revalidate(true);
        if (currentScreen instanceof MatchScreen matchScreen && (sizeChanged || prevPortrait != isPortraitMode)) {
            matchScreen.forceRevalidate();
        }
    } else if (splashScreen != null) {
        splashScreen.setSize(width, height);
    }
    for (FOverlay overlay : FOverlay.getOverlays()) {
        overlay.setSize(width, height);
        overlay.revalidate(true);
    }
    if (currentScene != null) {
        currentScene.resize(width, height);
    }

    // 7. Invalidar frameCache de cartas com debounce de 150ms (evita thrashing de FBOs durante arraste da janela)
    if (sizeChanged) {
        scheduleDebouncedFrameCacheInvalidation();
    }

    // 8. Garantir repintura imediata mesmo em telas com continuousRendering desligado (ex.: HomeScreen)
    Gdx.graphics.requestRendering();
}
```

#### D. Refatoração de `Utils`, `ScreenUtil` e `TargetingOverlay`
1. **`Utils.java`**: remover `final` de `SCREEN_WIDTH`, `SCREEN_HEIGHT`, `HEIGHT_RATIO`, `AVG_FINGER_WIDTH` e `AVG_FINGER_HEIGHT`, expondo `Utils.updateScreenMetrics(int w, int h)` chamado no `create()` e no `resize()`. No Desktop (`!GuiBase.isMobile()`), limitar `HEIGHT_RATIO` com curva suave (`Math.clamp(h / 720f, 0.85f, 1.75f)` sobre base HD) para que botões em 4K mantenham proporção de monitor, enquanto no Mobile (`GuiBase.isMobile()`) manter `Math.max(cmToPixels(1.1f), Gdx.graphics.getDensity() * 48f)` garantindo **alvo de toque mínimo de `48dp`**. Substituir progressivamente leituras de constantes `static final` em `VPrompt`, `VStack`, `FScreen.DefaultHeader` e `TargetingOverlay` por getters dinâmicos (`VPrompt.getPromptHeight()`, `VStack.getCardWidth()`, `TargetingOverlay.getArrowThickness()`).
2. **`ScreenUtil.java`**: adicionar `onResize(int newW, int newH)` que descarta `screenshotTexture` (`isInitialized = false`, recriada sob demanda em `takeScreenshot()` usando `Gdx.graphics.getBackBufferWidth()/Height()`) e realoca `pixels` somente se `backBufferW * backBufferH * 4 > bufferSize`.
3. **`TargetingOverlay` + `MatchScreen`**: em `MatchScreen.forceRevalidate()`, limpar `endpoints.clear()` para que `drawArcs(Graphics)` (`MatchScreen.java:933-982`) reconstrua todos os vetores somente após `Graphics.draw` atualizar os `screenPos` pós-layout no mesmo frame.

---

## 2. Camada Unificada de Input & Ergonomia (Desktop vs Mobile)

### 2.1. Diagnóstico do Pipeline Atual (`arquivo:linha`)

1. **Clique direito bloqueado na raiz**: `FGestureAdapter.touchDown` (`FGestureAdapter.java:87-90`) retorna `true` imediatamente para `Input.Buttons.RIGHT` sem inicializar `inTapSquare`/`pointer1`, e `FGestureAdapter.touchUp` (`:178-206`) intercepta `Buttons.RIGHT` apenas para alternar `Forge.magnifyToggle` e trocar o cursor, retornando `false` **antes** de despachar `tap(...)`. Como consequência direta, a verificação `Forge.mouseButtonID == Input.Buttons.RIGHT` em `VCardDisplayArea.CardAreaPanel.tap` (`VCardDisplayArea.java:775`) nunca é alcançada.
2. **Hover acoplado a listeners de toque e sem `requestRendering()`**: `MainInputProcessor.mouseMoved` (`Forge.java:1587-1606`) compartilha a mesma lista estática `potentialListeners` usada por `touchDown`/`pan` e não chama `Gdx.graphics.requestRendering()`. Em telas onde `stopContinuousRendering()` está ativo (`Forge.java:423`), mover o mouse sobre botões `Frost.drawButton` (`Frost.java:45-56`) não redesenha o estado `hover` até que ocorra outro evento.
3. **Scroll wheel sem suporte horizontal direto**: `MainInputProcessor.scrolled(float amountX, float amountY)` (`Forge.java:1609-1626`) ignora `amountX` (trackpads) e traduz `amountY` exclusivamente em `pan` vertical (`:1620`, ou horizontal apenas com `Shift` pressionado `:1617`), seguido de `panStop`. Fileiras horizontais (`VField.FieldRow`, `VZoneDisplay`, Mão) só recebem scroll lateral se o usuário segurar `Ctrl` (que aciona `zoom` em `VCardDisplayArea.java:165-173`).
4. **Setas do teclado sequestradas por `emulateSwipe`**: `MainInputProcessor.keyDown` (`Forge.java:1321-1323, 1348-1359`) intercepta `Keys.LEFT/RIGHT/UP/DOWN` globalmente e injeta `touchDown(0, 0, 0, 0)` + `fling(...)`, impedindo navegação por setas em campos de busca, listas do Deck Builder e seleção de cartas.
5. **Atalhos invisíveis e fixos**: `MatchScreen.keyDown` (`MatchScreen.java:1124-1209`) processa `SPACE`, `ENTER`, `ESCAPE`, `A`, `E`, `P`, `Ctrl+Q`, `Ctrl+Z`, `Y`, `N`, mas os botões correspondentes (`VPrompt`, `VPhaseIndicator`, `VStack`) não exibem keycaps no Desktop nem expõem registro configurável para `[US-11]`.

### 2.2. Arquitetura Unificada de Eventos (`FDisplayObject` + `MainInputProcessor`)

```
[LWJGL3 / Android / iOS Input]
       │
       ▼
Forge.MainInputProcessor (FGestureAdapter evoluído)
 ├── Hover Pipeline (Desktop only: !GuiBase.isMobile())
 │     └── hoverListeners separados de touchListeners + diff de hovered -> Gdx.graphics.requestRendering()
 ├── Pointer / Touch Pipeline
 │     ├── Left Click / Single Finger Tap ──► tap(x, y, count) [seleção / ação primária]
 │     ├── Right Click (Desktop)          ──► contextTap(x, y) [CardZoom instantâneo / menu contextual / cancelar alvo]
 │     ├── Long Press (Mobile 450ms)      ──► longPress(x, y) + HapticEngine [CardZoom / detalhes sem disparar tap]
 │     ├── Drag / Pan State Machine       ──► SLOP(8dp) -> PAN_SCROLL (eixo da fileira) vs DRAG_ACTION (eixo ortogonal: jogar/atacar/bloquear)
 │     └── Pinch (2 dedos) / Ctrl+Wheel   ──► zoom(x, y, amount)
 ├── Wheel / Trackpad Pipeline (Desktop)
 │     └── scroll(x, y, amountX, amountY) ──► FScrollPane vertical OU VCardDisplayArea horizontal automático
 └── Keyboard / Shortcut Pipeline
       └── KeyInputAdapter (foco de texto) -> Overlay ativo -> KeybindRegistry -> FScreen.keyDown
```

#### Regras do Contrato Dual-Target de Input
1. **Separação `hoverListeners` vs `touchListeners` (`Forge.java:1306, 1587-1606`)**:
   - `MainInputProcessor` manterá `private static final List<FDisplayObject> hoverListeners = new ArrayList<>()` independente de `potentialListeners`.
   - Em `mouseMoved(screenX, screenY)`: reconstruir `hoverListeners` top-down respeitando `FOverlay.preventInputBehindOverlay()`; marcar `hovered = true` apenas no listener folha mais profundo (`hoverListeners.get(hoverListeners.size() - 1)`) e seus ancestrais que optarem por hover; se o conjunto `hovered` mudar ou o preview de carta no `MatchScreen` mudar de `CardView`, chamar `Gdx.graphics.requestRendering()`.
   - Hover instantâneo de cartas no Desktop (`MatchScreen.drawCardPreview`, `:780-896`) não dependerá de clique direito prévio e funcionará em qualquer aspect ratio Desktop.
2. **Clique Direito de Primeira Classe (`contextTap` em `FDisplayObject.java` e `FGestureAdapter.java`)**:
   - Em `FGestureAdapter.touchDown` (`:87-90`), registrar `rightClickCenterX/Y` quando `button == Input.Buttons.RIGHT`.
   - Em `FGestureAdapter.touchUp` (`:178-206`), se `button == Input.Buttons.RIGHT` dentro do `tapSquare`, despachar `listener.contextTap(localX, localY)` na cadeia de listeners sob o cursor:
     - Sobre `FCardPanel` / `CardAreaPanel` / `VStack.StackInstanceDisplay`: abre `CardZoom` (ou menu contextual de Auto-Yield quando clicado no corpo de texto da `VStack`; em `InputAttack`/`InputBlock`, clique direito com `Shift` ou botão contextual retira de combate).
     - Sobre área vazia do campo: preserva o fallback opcional de alternar modo de detalhe (`Forge.magnifyShowDetails`).
3. **Roda do Mouse e Trackpad (`scroll` em `FDisplayObject.java`)**:
   - Adicionar `public boolean scroll(float x, float y, float amountX, float amountY)` em `FDisplayObject` (retornando `false` por padrão).
   - Em `VCardDisplayArea`: quando `maxScrollLeft > 0` e `maxScrollTop == 0` (fileiras horizontais de campo, mão e zonas compactas), `scroll` desloca `setScrollLeft(getScrollLeft() + (amountX != 0 ? amountX : amountY) * Utils.scale(56))` sem exigir `Shift` nem `Ctrl`.
   - Em `FScrollPane` vertical (`VStack`, `VLog`, listas do Deck Builder): `scroll` desloca `setScrollTop` suavemente sem disparar `panStop`/efeitos colaterais de toque.
4. **Ergonomia de Toque Mobile vs Densidade Desktop**:
   - **Mobile (`GuiBase.isMobile()`)**: nenhum controle interativo primário (`VPrompt`, stops de `VPhaseIndicator`, abas de zona, botões de Auto-Yield, itens de menu) pode ter área de toque menor que **`48dp × 48dp`** (`Math.round(48f * Gdx.graphics.getDensity())` — usando hit-slop invisível quando o ícone visual for menor). `longPress` (450ms + vibração `HapticEngine`) abre `CardZoom`; arraste ortogonal à fileira (`Math.abs(dy) > Math.abs(dx) * 1.35f` a partir da Mão ou de criatura em combate) inicia drag-and-drop tático (`[US-06]`/`[US-08]`), enquanto arraste paralelo faz scroll fluido da fileira sem abrir preview acidental.
   - **Desktop (`GuiBase.getInterface().isRunningOnDesktop()`)**: `emulateSwipe` (`Forge.java:1321-1323`) deve ser **desativado** quando `isRunningOnDesktop()` (setas passam para foco de lista/input/navegação). Componentes de ação (`VPrompt`, `VPhaseIndicator`, `VStack`) consultam um `ShortcutBadge` (`Space` = Pass/OK, `E` = End Turn, `Ctrl+Z` = Undo, `A` = Alpha Strike, `Y`/`N` = Auto-Yield, `?` = Cheatsheet de atalhos) e desenham keycaps discretas exclusivamente quando `GuiBase.getInterface().isRunningOnDesktop() && !Forge.lastInputWasController()`.

---

## 3. Sanitização e Formatação na Ponte `forge-gui` (Zero Mudanças em `forge-game`)

### 3.1. Auditoria Completa dos Pontos de Vazamento (`arquivo:linha`)

| Origem do Dado Cru | `arquivo:linha` (Motor `forge-game` — Intocável) | Ponto de Exposição na Ponte/UI (`forge-gui` / `forge-gui-mobile`) | Exemplo Real do Vazamento |
|---|---|---|---|
| `CardView.toString()` & `Card.toString()` | `forge-game/.../card/CardView.java:1204-1222`, `:1257-1259` e `Card.java:5677-5681` | `InputSelectTargets.java:107,116,125,193-381,417`; `InputConfirmMulligan.java:116`; `TargetSelection.java:255,321,338`; `InputPayManaOfCostPayment.java:87`; `PlayerControllerHuman.java:1967` | `"Lightning Bolt (142) - Select target..."`, `"Face-down card (H89)"` |
| ID manual na Stack | `CardView.getId()` (`TrackableObject.java:41`) | `forge-gui-mobile/.../match/views/VStack.java:362, 501-504` | `final String cId = "(" + card.getId() + ")";` reconstrói `"Bonecrusher Giant (142)"` no topo de todo item da Stack |
| ID manual no Bloqueio | `Card.getId()` (`GameObject`) | `forge-gui/.../match/input/InputBlock.java:80-82` | `"Select creatures to block Grizzly Bears (142)..."` |
| Explicador de Combate & Ataque | `CombatExplainer.java:60-72` (interpola `Card` via `%s` -> `Card.toString()`) | `forge-gui/.../match/input/InputAttack.java:109-119, 269, 280, 367` | `"Grizzly Bears (142) can't attack: summoning sickness."`, `"Select creatures to attack Jace (204)"` |
| Marcadores de Trigger na Stack | `TriggerChangesZone.java:201-205` + `WrappedAbility.java:182-209` (`[Zone Changer: ...]`, `(Targeting: [...])`, `(Remembered)`) | `StackItemView.getText()` (`StackItemView.java:128-130`) lido em `VStack.java:491`, `InputPayManaOfCostPayment.java:85`, `HumanCostDecision.java:420-422` | `"When Spirited Companion enters, draw a card. [Zone Changer: Spirited Companion (142)]"` |
| Prompt cru de `TargetRestrictions` | `TargetRestrictions.getVTSelection()` (`TargetRestrictions.java:275`) | `InputSelectTargets.java:114, 116, 318` e `TargetSelection.java:254, 321, 337` | `"Select target Creature.YouCtrl"`, `"--CARDS IN GRAVEYARD:--"`, `"[FINISH TARGETING]"` |
| Metadados internos no texto de detalhes | `CardView.getText()` / `updateState()` / `updateRemembered()` (`CardView.java:566-580, 909, 941, 946, 1027-1039`) | Painéis de zoom/detalhe em `CardDetailUtil` / `CardImageRenderer` | `"Cloned by: Clone (118)"`, `"Paired With: Silverblade Paladin (94)"` |

> **Restrição Crítica Descoberta na Auditoria (Por que NÃO alterar `toString()` mesmo se fosse permitido)**:
> - `SpellAbility.yieldKey()` (`forge-game/.../SpellAbility.java:1032-1037`) e `StackItemView.getKey()` (`StackItemView.java:58-63`) usam `getHostCard().toString() + ": " + toUnsuppressedString()` (com o `(id)`!) para diferenciar Auto-Yield por habilidade de permanente específico vs por nome de carta no `YieldController` / `AutoYieldStore` (`VStack.java:565-585`, `MatchScreen.java:1179-1206`).
> - `InputPassPriority.java:358-361` e `RecordActionsMacroSystem.java:1002` comparam `ability.toUnsuppressedString()` para agrupar ativação de mana e replay de macros.
> - Portanto, **chaves internas (`getKey()`, `yieldKey()`, `toUnsuppressedString()` para comparação) DEVEM permanecer 100% intactas**; toda sanitização deve ocorrer exclusivamente na camada de formatação visual em `forge-gui`.

### 3.2. Arquitetura de Sanitização e Presenters Read-Only em `forge-gui`

Criar o pacote `forge.gui.presenters` em `forge-gui/src/main/java/forge/gui/presenters/` (acessível por `forge-gui` e `forge-gui-mobile`, zero dependência de libGDX/Swing):

1. **`UiTextFormatter` (`forge-gui/src/main/java/forge/gui/presenters/UiTextFormatter.java`)**:
   - `formatCardName(CardView card)` / `formatEntityName(GameEntityView entity)`:
     - Para `PlayerView`: retorna `entity.getName()`.
     - Para `CardView` nula: retorna `""`.
     - Para `CardView` face-down sem permissão de visualização: retorna `Localizer.getInstance().getMessage("lblMorph")` (no campo/stack) ou `Localizer.getInstance().getMessage("lblFaceDownCard")` — **nunca** `"Face-down card (H89)"`.
     - Para `CardView` visível: retorna `CardTranslation.getTranslatedName(card.getName()).trim()` (com fallback para `AlternateState` em cartas de aventura/split sem `(id)`).
   - `disambiguatedName(CardView card, Iterable<CardView> peersInSameZone)`:
     - Retorna `formatCardName(card)`; **somente** quando existir `>= 2` cartas com mesmo nome visível em `peersInSameZone` (ordenada deterministicamente por `CardView::getId`), anexa ordinal humano limpo `" #1"`, `" #2"` (útil em listas textuais `SGuiChoose` quando duas cópias idênticas estão em jogo, substituindo `(142)` / `(187)`).
   - `stripInternalIds(String text)`:
     - Remove sufixos de ID gerados por `CardView.toString()` / `CardStateView.toString()` via regex pré-compilada `\s*\((?:H)?\d+\)(?=\s*(?:$|[-,:;\.\]\)]|'s\b))` e dentro de listas colchetadas, **preservando** números de regras legítimos como `(1)`, `(+1/+1)`, `(2 more can be targeted)` e símbolos `{2}`.
   - `cleanStackBody(String rawStackText, String sourceCardName)`:
     - Remove prelúdio duplicado `<SourceName> (<id>) - `, substitui `CARDNAME` por `sourceCardName`, extrai/remove `[Zone Changer: <MesmoCard> (<id>)]` quando o objeto que mudou de zona é o próprio `sourceCardName` (redundante em ETB próprio como *"When Spirited Companion enters..."*) e, quando for outra carta (ex.: *"Whenever another creature dies"*), formata limpamente como `"\n↳ " + cleanTriggerSubject` sem `"Zone Changer:"` e sem `(id)`.
     - Limpa `(Targeting ERROR)` e formata `(Targeting: [Card (142)])` para `"→ Alvo: Card"`.
   - `humanizeTargetPrompt(String vtSelection, String validDesc, String hostCardName, int min, int max)`:
     - Substitui `CARDNAME`/`NICKNAME` por `hostCardName` (sem `(id)`) e traduz expressões DSL cruas (`Creature.YouCtrl`, `Card.NonLand`, `Permanent.OppCtrl`) caso `vtSelection` contenha tokens de script com ponto (`.`).

2. **Presenters Read-Only (`CardPresenter`, `StackItemPresenter`, `CombatPresenter`)**:
   - **`StackItemPresenter` (`forge.gui.presenters.StackItemPresenter`)**:
     - Envolve `StackItemView` e expõe:
       - `Kind`: enum `{ SPELL, TRIGGER_MANDATORY, TRIGGER_OPTIONAL, ACTIVATED_ABILITY }` (derivado de `isAbility()`, `isTrigger()`, `isOptionalTrigger()`).
       - `title()`: nome limpo da carta/efeito sem `cId` (`VStack` deixa de concatenar `"(" + card.getId() + ")"` em `VStack.java:501`).
       - `optionalCostBadge()`: ex. `"Kicked"`, `"Entwined"` (`getOptionalCostString()`).
       - `bodyText()`: texto processado por `UiTextFormatter.cleanStackBody(...)`.
       - `autoYieldKey()`: delega **sem modificação** para `stackItem.getKey()`, preservando 100% do contrato de `AutoYieldStore`.
   - **`CombatPresenter` (`forge.gui.presenters.CombatPresenter`)**:
     - Envolve `CombatView` + `GameView` (read-only) e calcula para o HUD de combate (`[US-06]`): `attackerCount()`, `totalAttackingPower()`, `unblockedDamageFor(PlayerView defender)`, `isLethalProjection(PlayerView defender)` (considerando vida atual, veneno/infect `>=10` via keywords públicas de `CardStateView`), sem tocar `forge-game`.
   - **Aplicação nos `Input*` de `forge-gui` (escopo de `Nexus` na implementação)**:
     - `InputBlock.java:80`: usar `UiTextFormatter.disambiguatedName(CardView.get(currentAttacker), CardView.getCollection(combat.getAttackers()))` em vez de `+ " (" + currentAttacker.getId() + ")"`.
     - `InputAttack.java:109-119, 269, 280, 367`: passar `UiTextFormatter.formatEntityName(GameEntityView.get(currentDefender))` e envolver retornos de `CombatExplainer` com `UiTextFormatter.stripInternalIds(...)`.
     - `InputSelectTargets.java:107-145, 193-381, 417` e `TargetSelection.java:243-255, 321, 337`: substituir `sa.getHostCard().toString()` e `o.toString()` por `UiTextFormatter.formatCardName` / `formatEntityName`, substituir cabeçalhos `"--CARDS IN ...--"` / `"[FINISH TARGETING]"` por strings localizadas via `Localizer`, e eliminar o uso de `ForgeConstants.isGdxPortLandscape` (deixar `VPrompt` quebrar/formatar linhas responsivamente conforme a largura real da viewport).
     - `InputConfirmMulligan.java:116`, `InputPayManaOfCostPayment.java:85-87`, `PlayerControllerHuman.java:1967`, `HumanCostDecision.java:420-422`: sanitizar via `UiTextFormatter`.

---

## 4. Matriz de Fronteira de Arquivos entre Worktrees Paralelos

### 4.1. Propriedade Exclusiva por Worktree / Especialista

| Agente (Branch) | Módulos e Pacotes de Propriedade Exclusiva (Escrita Permitida) | Proibições Explícitas |
|---|---|---|
| **`Nexus`** (`feat/arch-ui-contracts`) | `docs/adr/**`<br>`forge-gui/src/main/java/forge/gui/presenters/**` *(novo)*<br>`forge-gui/src/main/java/forge/gamemodes/match/input/**`<br>`forge-gui/src/main/java/forge/player/**` (`PlayerControllerHuman`, `TargetSelection`, `HumanCostDecision`)<br>`forge-gui/src/main/java/forge/gui/interfaces/**` & `forge/interfaces/**` | `forge-core`, `forge-game`, `forge-ai`, `cardsfolder`, `forge-gui-desktop`, `forge-gui-mobile/**` |
| **`Vanguard`** (`feat/board-hud-priority`) | `forge-gui-mobile-dev/src/forge/app/GameLauncher.java` & `Main.java`<br>`forge-gui-mobile/src/forge/screens/match/**` (`MatchScreen`, `MatchController`, `TargetingOverlay`, `views/VPrompt`, `VPhaseIndicator`, `VUnifiedPhase`, `VStack`, `VField`, `VCardDisplayArea`, `VPlayerPanel`, `VZoneDisplay`, `VAssignCombatDamage`, overlays de Mulligan)<br>`forge-gui-mobile/src/forge/card/CardRenderer.java` & `CardImageRenderer.java`<br>`forge-gui-mobile/src/forge/util/ViewportProfile.java` *(novo)* | `forge-core`, `forge-game`, `forge-ai`, `cardsfolder`, `screens/home/**`, `deck/**`, `screens/settings/**` |
| **`Horizon`** (`feat/meta-onboarding-deckbuilder`) | `forge-gui-mobile/src/forge/screens/home/**`<br>`forge-gui-mobile/src/forge/deck/**` (`FDeckEditor`, `FDeckChooser`, `FDeckStats*`, `FDeckViewer`)<br>`forge-gui-mobile/src/forge/itemmanager/**`<br>`forge-gui-mobile/src/forge/screens/settings/**`<br>`forge-gui-mobile/src/forge/screens/constructed/**`, `limited/**`, `quest/**`, `gauntlet/**`, `planarconquest/**`, `achievements/**`, `online/**` | `forge-core`, `forge-game`, `forge-ai`, `cardsfolder`, `screens/match/**`, `GameLauncher.java` |
| **`Pulse`** (`feat/motion-game-feel`) | `forge-gui-mobile/src/forge/animation/**`<br>`forge-gui-mobile/src/forge/sound/**`<br>`forge-gui-mobile/src/forge/haptic/**`<br>`forge-gui-mobile/src/forge/screens/TransitionScreen.java` & `ClosingScreen.java`<br>`forge-gui-mobile/src/forge/screens/match/CardFlightOverlay.java` & `DiceOverlay.java` | `forge-core`, `forge-game`, `forge-ai`, `cardsfolder`, lógica de layout em `MatchScreen`/`HomeScreen`/`FDeckEditor` |
| **`Atelier`** (`feat/ux-design-system`) | `docs/design/**` (`DESIGN_SYSTEM_DUAL_TARGET.md`, `prototype-forge-redesign.html`) | Qualquer código `.java` ou `pom.xml` |
| **`Sentinel`** (`feat/qa-regression-harness`) | `docs/qa/**` (`verify-dod.sh`, `BASELINE.md`) e testes de UI/apresentação autorizados | `forge-core`, `forge-game`, `forge-ai`, `cardsfolder` |

### 4.2. Arquivos Compartilhados (Zona de Coordenação & Protocolo Anti-Conflito)

Os arquivos abaixo são pontos de contato transversais em `forge-gui-mobile` e **NÃO** devem ser editados simultaneamente por mais de um worktree sem rebase prévio:

1. **`forge-gui-mobile/src/forge/Forge.java`**, **`Classic.java`**, **`util/Utils.java`**, **`util/ScreenUtil.java`**, **`toolbox/FDisplayObject.java`**, **`toolbox/FGestureAdapter.java`**:
   - **Dono Primário na Sprint 1**: **`Vanguard`** (implementa o ciclo `Forge.resize()`, `Utils.updateScreenMetrics`, `ScreenUtil.onResize`, separação `hoverListeners`, `contextTap` e `scroll` conforme Seções 1 e 2 deste ADR).
   - **`Horizon`** e **`Pulse`** consomem os hooks prontos (`FDisplayObject.scroll`, `contextTap`, `ViewportProfile`, `KeybindRegistry`) após o merge da base de viewport/input de `Vanguard`, evitando conflitos em `Forge.java`.
2. **`forge-gui-mobile/src/forge/toolbox/Frost.java`**, **`assets/FSkin.java`**, **`assets/FSkinColor.java`**, **`assets/FSkinFont.java`**, **`assets/Assets.java`**:
   - Tokens visuais definidos pelo `Atelier` devem ser centralizados em `Frost.java` (ou nova classe `DesignTokens.java` em `forge.toolbox`) em commit atômico único antes das telas de `Vanguard` e `Horizon` divergirem.
   - `Assets.java` (`dispose()` e atlas) só recebe novos registros no final de uma onda, com chaves aditivas isoladas.
3. **`forge-gui-mobile/src/forge/screens/FScreen.java`**:
   - Ajustes de `setSize`/`doLandscapeLayout` pertencem à entrega de viewport (`Vanguard`); `Horizon` customiza `getLandscapeBackdropScreen()` sobrescrevendo o método nas subclasses (`HomeScreen`, `FDeckEditor`, `SettingsScreen`) em vez de alterar `FScreen.java`.
4. **`forge-gui/res/languages/en-US.properties`**:
   - Novas chaves `lbl*` devem ser adicionadas sempre **em blocos comentados ao final do arquivo** (ex.: `# === UI Redesign: Nexus ===`, `# === UI Redesign: Horizon ===`) para que o Git resolva merges automaticamente ou trivialmente sem colisão de linha.

### 4.3. Ordem Recomendada de Integração (Pipeline de Merge sem Conflitos)

```
Fase 1A (Gates — Zero Código de Produção)
  1. Atelier  (feat/ux-design-system)      ──► Tokens visuais + Protótipo aprovado pelo PO
  2. Nexus    (feat/arch-ui-contracts)     ──► ADR-0001 (este documento)
  3. Sentinel (feat/qa-regression-harness) ──► verify-dod.sh + BASELINE.md

Fase 1B (Fundação Compartilhada — Sequencial Curta)
  4. Nexus    (Onda 1 em forge-gui)        ──► UiTextFormatter + Presenters + Sanitização Input*
  5. Vanguard (Onda 1 em mobile/mobile-dev)──► GameLauncher resize + Forge.resize + Input (hover/scroll/rightClick) + DesignTokens

Fase 1C (Features Paralelas — Zero Sobreposição de Arquivos após rebase sobre #5)
  6a. Vanguard (Onda 2: US-01, US-03, US-04) ──► MatchScreen, VPrompt, VPhaseIndicator, Mulligan Overlay, VStack
  6b. Horizon  (Onda 2: US-11, US-12)        ──► HomeScreen, Onboarding, Keybind UI, FDeckEditor responsivo
  6c. Pulse    (Onda 2: US-04 motion, US-10) ──► Bezier/glow polish, CardFlightOverlay, micro-animações & SFX

Fase 1D (Gate Final de Qualidade)
  7. Sentinel ──► Executa verify-dod.sh (JDK 17 test 50/50, Checkstyle 0, git diff --stat master limpo, sim AI vs AI seed 42 intacta)
```

---

## Consequências e Verificação (Definition of Done)

### Positivas
- **Imutabilidade absoluta do motor garantida**: nenhuma linha de `forge-core`, `forge-game`, `forge-ai` ou `cardsfolder` precisa ser alterada para suportar resize HD/4K, mouse/teclado de primeira classe, touch `>=48dp` ou eliminação de IDs internos `(142)` e `[Zone Changer: ...]`.
- **Compatibilidade total preservada com Auto-Yields, Netplay e Replays**: `StackItemView.getKey()`, `SpellAbility.yieldKey()` e `TrackableObject` continuam operando sobre seus contratos originais; `ProtocolGuiGame` e `NetworkGuiGame` se beneficiam automaticamente dos textos limpos vindos de `forge-gui`.
- **Paralelismo real sem bloqueio de merge**: a separação física entre `forge-gui` (`Nexus`), `screens/match/**` (`Vanguard`), `screens/home/**` + `deck/**` (`Horizon`) e `animation/**` + `sound/**` (`Pulse`) elimina edições concorrentes nos mesmos arquivos durante a Fase 1C.

### Riscos e Mitigações
- **Risco**: Redimensionamento rápido da borda da janela recriar texturas/FBOs repetidamente e causar engasgos no thread OpenGL.
  - **Mitigação**: `CardImageRenderer.clearFrameCache()` roda com debounce de 150ms via `Timer.Task`, e `ScreenUtil` realoca `ByteBuffer` apenas quando a área crescer acima da capacidade máxima já alocada (`high-water mark`).
- **Risco**: `UiTextFormatter.stripInternalIds` remover parênteses numéricos que fazem parte do texto de regras de Magic (ex.: lembretes de nível ou marcadores).
  - **Mitigação**: Testes unitários dedicados em `forge-gui/src/test/java/forge/gui/presenters/UiTextFormatterTest.java` cobrindo cartas com números entre parênteses, morphs `(H12)`, clones, `[Zone Changer: ...]`, `CombatExplainer` e `StackItemView.getKey()` inalterado.
- **Verificação Obrigatória por PR**:
  - `JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64 mvn -B test -pl forge-game,forge-gui -am` (100% verde)
  - Checkstyle com `0` violações nos módulos tocados
  - `git diff --stat master` restrito exclusivamente aos módulos permitidos na Matriz 4.1.
