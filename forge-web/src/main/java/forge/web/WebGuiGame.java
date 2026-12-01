package forge.web;

import forge.LobbyPlayer;
import forge.deck.CardPool;
import forge.game.GameEntityView;
import forge.game.GameView;
import forge.game.card.CardView;
import forge.game.combat.CombatView;
import forge.game.event.GameEvent;
import forge.game.player.DelayedReveal;
import forge.game.player.IHasIcon;
import forge.game.player.PlayerView;
import forge.game.spellability.SpellAbilityView;
import forge.game.spellability.StackItemView;
import forge.game.zone.ZoneType;
import forge.gamemodes.match.AbstractGuiGame;
import forge.item.PaperCard;
import forge.localinstance.skin.FSkinProp;
import forge.trackable.TrackableCollection;
import forge.util.FSerializableFunction;
import forge.util.ITriggerEvent;

import java.util.*;
import java.util.concurrent.*;

/**
 * One instance per human seat. Implements the upstream IGuiGame contract by
 * (1) pushing a JSON snapshot of what this seat may see, debounced, and
 * (2) turning every blocking question into a "prompt" message answered over the WebSocket.
 * No rules live here: legality is decided by the engine through IGameController.
 */
public final class WebGuiGame extends AbstractGuiGame {
    /** Transport for one seat. */
    public interface Channel { void send(Map<String, Object> msg); }

    private volatile Channel channel;
    private final ScheduledExecutorService debounce = Executors.newSingleThreadScheduledExecutor(r -> { Thread t = new Thread(r, "web-snap"); t.setDaemon(true); return t; });
    private volatile ScheduledFuture<?> pendingSnap;

    private volatile String promptText = "";
    private volatile String btn1 = "OK", btn2 = "Cancel";
    private volatile boolean btn1On, btn2On;
    private volatile String toast;
    private volatile boolean gameOver;

    private final Object promptLock = new Object();
    private int promptSeq = 0;
    private Map<String, Object> openPrompt;
    private CompletableFuture<List<Integer>> openAnswer;

    final Autopilot autopilot = new Autopilot();
    /** "who|what" when the autopilot stopped because an opponent targeted this seat; shown as "Stopped: X targeted you". */
    private volatile String stopReason;
    private volatile ScheduledFuture<?> pendingAuto;
    /** Priority windows passed by the autopilot (exposed for tests and the client counter). */
    final java.util.concurrent.atomic.AtomicInteger autoPassed = new java.util.concurrent.atomic.AtomicInteger();

    public WebGuiGame(Channel channel) { this.channel = channel; }

    public void attach(Channel ch) { this.channel = ch; snapshotNow(); synchronized (promptLock) { if (openPrompt != null) ch.send(openPrompt); } }

    // ---------------------------------------------------------------- client → engine
    public void onClientMessage(Map<String, Object> m) {
        String t = String.valueOf(m.get("t"));
        var ctl = getGameController();
        GameView gv = getGameView();
        switch (t) {
            case "ok" -> { if (ctl != null) ctl.selectButtonOk(); }
            case "cancel" -> { if (ctl != null) ctl.selectButtonCancel(); }
            case "card" -> {
                CardView c = findCard(gv, ((Number) m.get("id")).intValue());
                if (c != null && ctl != null && !ctl.selectCard(c, null, null)) flashIncorrectAction();
            }
            case "player" -> {
                int id = ((Number) m.get("id")).intValue();
                if (gv != null && ctl != null) for (PlayerView p : gv.getPlayers()) if (p.getId() == id) ctl.selectPlayer(p, null);
            }
            case "concede" -> { if (ctl != null) ctl.concede(); }
            case "stops" -> { autopilot.configure(m.get("on"), m.get("my"), m.get("opp")); scheduleAutopilot(); }
            case "passUntil" -> {
                if (ctl instanceof forge.player.PlayerControllerHuman pch) passUntil(pch, String.valueOf(m.get("until")));
            }
            case "passTurn" -> {
                // Engine-native "yield until end of turn"; it still stops for any decision (blockers, targets...).
                if (ctl instanceof forge.player.PlayerControllerHuman pch) {
                    pch.autoPassUntilEndOfTurn();
                    if (pch.getInputProxy().getInput() instanceof forge.gamemodes.match.input.InputPassPriority ipp) ipp.passPriority();
                }
            }
            case "answer" -> {
                synchronized (promptLock) {
                    if (openAnswer == null || !Objects.equals(((Number) m.get("pid")).intValue(), openPrompt.get("pid"))) return;
                    Object v = m.get("value");
                    List<Integer> out = null;
                    if (v instanceof List<?> l) { out = new ArrayList<>(); for (Object o : l) out.add(((Number) o).intValue()); }
                    CompletableFuture<List<Integer>> f = openAnswer;
                    openAnswer = null; openPrompt = null;
                    f.complete(out);
                }
            }
            default -> { }
        }
        scheduleSnapshot();
    }

    // ---------------------------------------------------------------- snapshot
    private void scheduleSnapshot() {
        ScheduledFuture<?> p = pendingSnap;
        if (p != null && !p.isDone()) return;
        pendingSnap = debounce.schedule(this::snapshotNow, 60, TimeUnit.MILLISECONDS);
    }

    public void snapshotNow() {
        Channel ch = channel;
        GameView gv = getGameView();
        if (ch == null || gv == null) return;
        try { ch.send(buildState(gv)); } catch (RuntimeException e) { e.printStackTrace(); }
    }

    private Map<String, Object> buildState(GameView gv) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("t", "state");
        PlayerView me = getCurrentPlayer();
        s.put("me", me == null ? null : me.getId());
        s.put("turn", gv.getTurn());
        s.put("phase", gv.getPhase() == null ? null : gv.getPhase().name());
        s.put("activePlayer", gv.getPlayerTurn() == null ? null : gv.getPlayerTurn().getId());
        Integer prio = null; for (PlayerView pp : gv.getPlayers()) if (pp.getHasPriority()) prio = pp.getId();
        s.put("priorityPlayer", prio);
        s.put("gameOver", gv.isGameOver() || gameOver);
        if (gv.isGameOver()) s.put("winner", gv.getWinningPlayerName());
        CombatView combat = gv.getCombat();
        List<Map<String, Object>> players = new ArrayList<>();
        for (PlayerView p : gv.getPlayers()) {
            Map<String, Object> pj = new LinkedHashMap<>();
            pj.put("id", p.getId());
            pj.put("name", p.getName());
            pj.put("life", p.getLife());
            pj.put("poison", p.getCounters(forge.game.card.CounterEnumType.POISON));
            pj.put("library", p.getZoneSize(ZoneType.Library));
            pj.put("handCount", p.getZoneSize(ZoneType.Hand));
            pj.put("selectable", isSelectable(p));
            pj.put("hand", cards(p.getCards(ZoneType.Hand), combat, true));
            pj.put("battlefield", cards(p.getCards(ZoneType.Battlefield), combat, false));
            pj.put("graveyard", cards(p.getCards(ZoneType.Graveyard), combat, false));
            pj.put("exile", cards(p.getCards(ZoneType.Exile), combat, false));
            pj.put("command", cards(p.getCards(ZoneType.Command), combat, false));
            pj.put("commanders", commanderJson(p, combat));
            // Commander damage this player has received, per enemy commander (21 from one commander loses).
            List<Map<String, Object>> cdmg = new ArrayList<>();
            for (PlayerView src : gv.getPlayers()) {
                if (src.getCommanders() == null) continue;
                for (CardView cmd : src.getCommanders()) {
                    int d = p.getCommanderDamage(cmd);
                    if (d > 0) cdmg.add(Map.of("from", src.getId(), "commander", cmd.getId(), "name", cmd.getName(), "damage", d));
                }
            }
            pj.put("commanderDamage", cdmg);
            Map<String, Integer> mana = new LinkedHashMap<>();
            String[] names = {"W", "U", "B", "R", "G", "C"};
            byte[] colors = {forge.card.MagicColor.WHITE, forge.card.MagicColor.BLUE, forge.card.MagicColor.BLACK, forge.card.MagicColor.RED, forge.card.MagicColor.GREEN, forge.card.MagicColor.COLORLESS};
            for (int i = 0; i < names.length; i++) { int n = p.getMana(colors[i]); if (n > 0) mana.put(names[i], n); }
            pj.put("mana", mana);
            players.add(pj);
        }
        s.put("players", players);
        List<Map<String, Object>> stack = new ArrayList<>();
        for (StackItemView si : gv.getStack()) {
            Map<String, Object> sj = new LinkedHashMap<>();
            sj.put("id", si.getId());
            sj.put("text", si.getText());
            sj.put("source", si.getSourceCard() == null ? null : cardJson(si.getSourceCard(), null, false));
            stack.add(sj);
        }
        s.put("stack", stack);
        Map<String, Object> ap = autopilot.toJson();
        if (getGameController() instanceof forge.player.PlayerControllerHuman pch) {
            var yc = pch.getYieldController();
            ap.put("until", yc.getAutoPassUntilMarker() != null ? "myturn" : yc.autoPassUntilEndOfTurn() ? "eot" : null);
        }
        if (stopReason != null) ap.put("stopReason", stopReason);
        s.put("autopilot", ap);
        Map<String, Object> prompt = new LinkedHashMap<>();
        prompt.put("text", promptText);
        prompt.put("ok", btn1On ? btn1 : null);
        prompt.put("cancel", btn2On ? btn2 : null);
        s.put("prompt", prompt);
        // Cards the engine wants picked that may live outside visible zones (library search, etc.).
        forge.gamemodes.match.Selection sel = getSelection();
        if (sel != null && !sel.cards().isEmpty()) {
            Map<String, Object> sj = new LinkedHashMap<>();
            sj.put("cards", cards(sel.cards(), combat, false));
            sj.put("min", sel.min());
            sj.put("max", sel.max());
            s.put("selection", sj);
        }
        if (toast != null) { s.put("toast", toast); toast = null; }
        return s;
    }

    private List<Map<String, Object>> commanderJson(PlayerView p, CombatView combat) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (p.getCommanders() == null) return out;
        for (CardView c : p.getCommanders()) {
            Map<String, Object> j = cardJson(c, combat, false);
            j.put("tax", 2 * p.getCommanderCast(c));
            j.put("zone", c.getZone() == null ? null : c.getZone().name());
            out.add(j);
        }
        return out;
    }

    private List<Map<String, Object>> cards(Iterable<CardView> cs, CombatView combat, boolean hand) {
        List<Map<String, Object>> out = new ArrayList<>();
        if (cs == null) return out;
        for (CardView c : cs) out.add(cardJson(c, combat, hand));
        return out;
    }

    private Map<String, Object> cardJson(CardView c, CombatView combat, boolean hand) {
        Map<String, Object> j = new LinkedHashMap<>();
        j.put("id", c.getId());
        boolean visible = mayView(c);
        j.put("hidden", !visible);
        if (visible) {
            CardView.CardStateView st = c.getCurrentState();
            j.put("name", st.getName());
            j.put("cost", st.getManaCost() == null ? "" : st.getManaCost().toString());
            j.put("type", st.getType() == null ? "" : st.getType().toString());
            j.put("text", c.getText());
            j.put("set", st.getSetCode());
            if (st.isCreature()) { j.put("power", st.getPower()); j.put("toughness", st.getToughness()); j.put("damage", c.getDamage()); }
            j.put("land", st.isLand());
            j.put("creature", st.isCreature());
            j.put("tapped", c.isTapped());
            j.put("sick", c.isSick());
            if (c.getCounters() != null && !c.getCounters().isEmpty()) {
                Map<String, Integer> cnt = new LinkedHashMap<>();
                for (var e : c.getCounters().entrySet()) cnt.put(e.getElement().getName(), e.getCount());
                j.put("counters", cnt);
            }
        }
        j.put("selectable", isSelectable(c) || isActionable(c));
        j.put("selected", isHighlighted(c));
        if (combat != null) {
            if (combat.isAttacking(c)) {
                j.put("attacking", true);
                GameEntityView d = combat.getDefender(c);
                if (d != null) j.put("defender", d.getId());
            }
            if (combat.isBlocking(c)) j.put("blocking", true);
        }
        return j;
    }

    private static CardView findCard(GameView gv, int id) {
        if (gv == null) return null;
        for (PlayerView p : gv.getPlayers())
            for (ZoneType z : new ZoneType[]{ZoneType.Hand, ZoneType.Battlefield, ZoneType.Graveyard, ZoneType.Exile, ZoneType.Command})
                for (CardView c : Optional.ofNullable(p.getCards(z)).map(x -> (Iterable<CardView>) x).orElse(List.of()))
                    if (c.getId() == id) return c;
        for (StackItemView si : gv.getStack()) if (si.getSourceCard() != null && si.getSourceCard().getId() == id) return si.getSourceCard();
        return null;
    }

    // ---------------------------------------------------------------- autopilot
    /** Hold-menu "pass until…": eot (end of this turn), myturn (my next upkeep), stop (next stop/legal play), off (full control). */
    private void passUntil(forge.player.PlayerControllerHuman pch, String until) {
        GameView gv = getGameView();
        PlayerView me = getCurrentPlayer();
        var yc = pch.getYieldController();
        switch (until) {
            case "eot" -> pch.autoPassUntilEndOfTurn();
            case "myturn" -> {
                if (gv == null || me == null) return;
                yc.setMarker(me, forge.game.phase.PhaseType.UPKEEP, forge.gamemodes.match.YieldController.isPriorityAtOrPastMarker(gv, me, forge.game.phase.PhaseType.UPKEEP));
            }
            case "off" -> { yc.clearEndOfTurnYieldAndDispatch(); yc.clearMarker(); autopilot.enabled = false; scheduleSnapshot(); return; }
            default -> { }
        }
        autopilot.enabled = true;
        if (pch.getInputProxy().getInput() instanceof forge.gamemodes.match.input.InputPassPriority ipp) ipp.passPriority();
        scheduleSnapshot();
    }

    /** The first opponent object anywhere on the stack that targets {@code me} or a card {@code me} controls, or null. */
    static StackItemView targetingMe(Iterable<StackItemView> stack, PlayerView me) {
        if (stack == null || me == null) return null;
        for (StackItemView si : stack) {
            List<Integer> players = new ArrayList<>(), controllers = new ArrayList<>();
            if (si.getTargetPlayers() != null) for (PlayerView p : si.getTargetPlayers()) players.add(p.getId());
            if (si.getTargetCards() != null) for (CardView c : si.getTargetCards()) if (c.getController() != null) controllers.add(c.getController().getId());
            if (targetsMe(si.getActivatingPlayer() == null ? null : si.getActivatingPlayer().getId(), players, controllers, me.getId())) return si;
        }
        return null;
    }

    /** Pure rule: an opponent's object targets me if it targets me as a player or any card I control. */
    static boolean targetsMe(Integer activator, List<Integer> targetPlayers, List<Integer> targetCardControllers, int me) {
        if (activator != null && activator == me) return false;
        return targetPlayers.contains(me) || targetCardControllers.contains(me);
    }

    private void scheduleAutopilot() {
        ScheduledFuture<?> p = pendingAuto;
        if (p != null) p.cancel(false);
        pendingAuto = debounce.schedule(() -> HeadlessGuiBase.EDT.execute(() -> {
            try { autopilotTick(); } catch (Throwable t) { t.printStackTrace(); }
        }), 150, TimeUnit.MILLISECONDS);
    }

    /** Runs on the EDT. Passes the open priority prompt when the engine says this seat has no legal play. */
    void autopilotTick() {
        if (gameOver) return;
        synchronized (promptLock) { if (openPrompt != null) return; }
        if (!(getGameController() instanceof forge.player.PlayerControllerHuman pch)) return;
        if (!(pch.getInputProxy().getInput() instanceof forge.gamemodes.match.input.InputPassPriority ipp)) return;
        GameView gv = getGameView();
        PlayerView me = getCurrentPlayer();
        if (gv == null || me == null) return;
        boolean myTurn = gv.getPlayerTurn() != null && gv.getPlayerTurn().getId() == me.getId();
        String phase = gv.getPhase() == null ? null : gv.getPhase().name();
        boolean hasActions;
        try { hasActions = me.hasAvailableActions(); } catch (NullPointerException e) { hasActions = true; } // not scanned yet: stop
        StackItemView top = targetingMe(gv.getStack(), me);
        boolean targeted = top != null;
        if (targeted) {
            String by = top.getActivatingPlayer() == null ? "?" : top.getActivatingPlayer().getName();
            String what = top.getSourceCard() == null ? top.getText() : top.getSourceCard().getName();
            stopReason = by + "|" + what;
            scheduleSnapshot();
        } else stopReason = null;
        if (autopilot.shouldPass(hasActions, myTurn, phase, targeted)) {
            autoPassed.incrementAndGet();
            ipp.passPriority();
        }
    }

    // ---------------------------------------------------------------- blocking prompts
    /** Ask the seat to pick between min..max options. Returns chosen indices, or null if cancelled/no channel. */
    private List<Integer> ask(String kind, String message, List<String> options, List<Integer> cardIds, int min, int max) {
        CompletableFuture<List<Integer>> f = new CompletableFuture<>();
        Map<String, Object> p = new LinkedHashMap<>();
        synchronized (promptLock) {
            p.put("t", "prompt");
            p.put("pid", ++promptSeq);
            p.put("kind", kind);
            p.put("message", message == null ? "" : message);
            p.put("options", options);
            if (cardIds != null) p.put("cards", cardIds);
            p.put("min", min);
            p.put("max", max);
            openPrompt = p;
            openAnswer = f;
        }
        Channel ch = channel;
        if (ch != null) ch.send(p);
        snapshotNow();
        try { return f.get(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return null; } catch (ExecutionException e) { return null; }
    }

    private static String label(Object o) {
        if (o instanceof CardView c) return c.getCurrentState() == null ? "Card " + c.getId() : c.getCurrentState().getName();
        if (o instanceof PlayerView p) return p.getName();
        if (o instanceof SpellAbilityView sa) return sa.toString();
        return String.valueOf(o);
    }

    private <T> List<String> labels(List<T> items, FSerializableFunction<T, String> display) {
        List<String> out = new ArrayList<>();
        for (T t : items) out.add(display != null ? display.apply(t) : label(t));
        return out;
    }

    private static <T> List<Integer> cardIds(List<T> items) {
        List<Integer> ids = new ArrayList<>();
        boolean any = false;
        for (T t : items) { if (t instanceof CardView c) { ids.add(c.getId()); any = true; } else ids.add(null); }
        return any ? ids : null;
    }

    private <T> List<T> pick(String kind, String message, List<T> items, int min, int max, FSerializableFunction<T, String> display) {
        if (items == null || items.isEmpty()) return new ArrayList<>();
        List<Integer> idx = ask(kind, message, labels(items, display), cardIds(items), min, max);
        List<T> out = new ArrayList<>();
        if (idx == null) return min > 0 ? new ArrayList<>(items.subList(0, Math.min(min, items.size()))) : out;
        for (int i : idx) if (i >= 0 && i < items.size()) out.add(items.get(i));
        return out;
    }

    @Override public <T> List<T> getChoices(String message, int min, int max, List<T> choices, List<T> selected, FSerializableFunction<T, String> display) {
        return pick("choose", message, choices, min, max, display);
    }

    @Override public <T> List<T> many(String title, String topCaption, int min, int max, List<T> sourceChoices, List<T> destChoices, CardView c) {
        return pick("choose", title + (topCaption == null ? "" : " — " + topCaption), sourceChoices, min, max, null);
    }

    @Override public boolean confirm(CardView c, String question, boolean defaultIsYes, List<String> options) {
        List<String> opts = options == null || options.size() < 2 ? List.of("Yes", "No") : options;
        List<Integer> r = ask("confirm", question, opts, null, 1, 1);
        return r == null || r.isEmpty() ? defaultIsYes : r.get(0) == 0;
    }

    @Override public boolean showConfirmDialog(String message, String title, String yes, String no, boolean defaultYes) {
        List<Integer> r = ask("confirm", message, List.of(yes, no), null, 1, 1);
        return r == null || r.isEmpty() ? defaultYes : r.get(0) == 0;
    }

    @Override public int showOptionDialog(String message, String title, FSkinProp icon, List<String> options, int defaultOption) {
        List<Integer> r = ask("choose", message, options, null, 1, 1);
        return r == null || r.isEmpty() ? defaultOption : r.get(0);
    }

    @Override public String showInputDialog(String message, String title, FSkinProp icon, String initialInput, List<String> inputOptions, boolean isNumeric) {
        if (inputOptions != null && !inputOptions.isEmpty()) {
            List<Integer> r = ask("choose", message, inputOptions, null, 1, 1);
            return r == null || r.isEmpty() ? initialInput : inputOptions.get(r.get(0));
        }
        return initialInput;
    }

    @Override public SpellAbilityView getAbilityToPlay(CardView hostCard, List<SpellAbilityView> abilities, ITriggerEvent triggerEvent) {
        if (abilities.size() == 1) return abilities.get(0);
        List<SpellAbilityView> r = pick("choose", "Choose an ability", abilities, 0, 1, null);
        return r.isEmpty() ? null : r.get(0);
    }

    @Override public GameEntityView chooseSingleEntityForEffect(String title, List<? extends GameEntityView> optionList, DelayedReveal delayedReveal, boolean isOptional) {
        List<GameEntityView> r = pick("choose", title, new ArrayList<>(optionList), isOptional ? 0 : 1, 1, null);
        return r.isEmpty() ? null : r.get(0);
    }

    @Override public List<GameEntityView> chooseEntitiesForEffect(String title, List<? extends GameEntityView> optionList, int min, int max, DelayedReveal delayedReveal) {
        return pick("choose", title, new ArrayList<>(optionList), min, max, null);
    }

    @Override public Map<CardView, Integer> assignCombatDamage(CardView attacker, List<CardView> blockers, int damage, GameEntityView defender, boolean overrideOrder, boolean maySkip) {
        // With several blockers the player picks who takes lethal damage first; the rest follows in order,
        // leftover goes to the last one (the engine re-validates the assignment).
        List<CardView> order = new ArrayList<>(blockers);
        if (blockers.size() > 1) {
            String who = attacker.getCurrentState() == null ? "o atacante" : attacker.getCurrentState().getName();
            List<CardView> picked = new ArrayList<>();
            List<CardView> left = new ArrayList<>(blockers);
            while (left.size() > 1) {
                List<CardView> r = pick("choose", who + ": " + damage + " de dano. Quem recebe dano letal " + (picked.isEmpty() ? "primeiro" : "depois") + "?", left, 1, 1, null);
                if (r.isEmpty()) break;
                picked.add(r.get(0));
                left.remove(r.get(0));
            }
            picked.addAll(left);
            order = picked;
        }
        Map<CardView, Integer> out = new LinkedHashMap<>();
        int rest = damage;
        for (int i = 0; i < order.size(); i++) {
            CardView b = order.get(i);
            int lethal = Math.max(0, b.getCurrentState().getToughness() - b.getDamage());
            int give = i == order.size() - 1 ? rest : Math.min(rest, lethal);
            out.put(b, give);
            rest -= give;
        }
        return out;
    }

    @Override public Map<Object, Integer> assignGenericAmount(CardView effectSource, Map<Object, Integer> target, int amount, boolean atLeastOne, String amountLabel) {
        Map<Object, Integer> out = new LinkedHashMap<>();
        Iterator<Object> it = target.keySet().iterator();
        if (it.hasNext()) out.put(it.next(), amount);
        while (it.hasNext()) out.put(it.next(), 0);
        return out;
    }

    @Override public <T> OrderResult<T> order(String title, String top, int remainingObjectsMin, int remainingObjectsMax, List<T> sourceChoices, List<T> destChoices, CardView referenceCard, boolean sideboardingMode, boolean showRememberCheckbox) {
        // Sequential picks build the order (first pick = first/top). Used for simultaneous triggers,
        // top-of-library ordering, etc. Partial ordering (remainingObjects*) keeps the old pass-through.
        if (sourceChoices == null || sourceChoices.size() < 2 || remainingObjectsMax > 0) return new OrderResult<>(new ArrayList<>(sourceChoices), false);
        List<T> left = new ArrayList<>(sourceChoices);
        List<T> picked = new ArrayList<>();
        String head = (title == null ? "Ordene" : title) + (top == null || top.isEmpty() ? "" : " — " + top);
        while (left.size() > 1) {
            List<T> r = pick("choose", head + " (" + (picked.size() + 1) + "º)", left, 1, 1, null);
            if (r.isEmpty()) break;
            picked.add(r.get(0));
            left.remove(r.get(0));
        }
        picked.addAll(left);
        return new OrderResult<>(picked, false);
    }

    @Override public <T> List<T> insertInList(String title, T newItem, List<T> oldItems) {
        List<T> out = new ArrayList<>(oldItems); out.add(newItem); return out;
    }

    @Override public List<PaperCard> sideboard(CardPool sideboard, CardPool main, String message) { return null; }

    @Override public List<CardView> manipulateCardList(String title, Iterable<CardView> cards, Iterable<CardView> manipulable, ZoneType secondPile) {
        List<CardView> out = new ArrayList<>(); cards.forEach(out::add); return out;
    }

    // ---------------------------------------------------------------- notifications
    @Override protected void updateCurrentPlayer(PlayerView player) { scheduleSnapshot(); }
    @Override public void setGameView(GameView gameView) { super.setGameView(gameView); scheduleSnapshot(); }
    @Override public void openView(TrackableCollection<PlayerView> myPlayers) { if (myPlayers != null && !myPlayers.isEmpty()) setCurrentPlayer(myPlayers.get(0)); scheduleSnapshot(); }
    @Override public void afterGameEnd() { gameOver = true; scheduleSnapshot(); }
    @Override public void finishGame() { gameOver = true; scheduleSnapshot(); }
    @Override public void showCombat() { scheduleSnapshot(); }
    @Override public void showPromptMessage(PlayerView playerView, String message, CardView card) { promptText = message == null ? "" : message; scheduleSnapshot(); }
    @Override public void updateButtons(PlayerView owner, String label1, String label2, boolean enable1, boolean enable2, boolean focus1) {
        btn1 = label1; btn2 = label2; btn1On = enable1; btn2On = enable2; scheduleSnapshot(); scheduleAutopilot();
    }
    @Override public void flashIncorrectAction() { toast = "Isso não é permitido agora"; scheduleSnapshot(); }
    @Override public void alertUser() { }
    @Override public void handleGameEvent(GameEvent event) { scheduleSnapshot(); }
    @Override public void updatePhase(boolean saveState) { scheduleSnapshot(); }
    @Override public void updateTurn(PlayerView player) { scheduleSnapshot(); }
    @Override public void updateStack() { scheduleSnapshot(); }
    @Override public void updateZones(Iterable<forge.player.PlayerZoneUpdate> zonesToUpdate) { scheduleSnapshot(); }
    @Override public void updateCards(Iterable<CardView> cards) { scheduleSnapshot(); }
    @Override public void updateLives(Iterable<PlayerView> livesUpdate) { scheduleSnapshot(); }
    @Override public void updateManaPool(Iterable<PlayerView> manaPoolUpdate) { scheduleSnapshot(); }
    @Override public void setSelection(forge.gamemodes.match.Selection selection) { super.setSelection(selection); scheduleSnapshot(); }
    @Override public void message(String message, String title) { toast = message; scheduleSnapshot(); }
    @Override public void showErrorDialog(String message, String title) { toast = message; scheduleSnapshot(); }
    @Override public <T> void reveal(String message, List<T> items) { toast = message + ": " + String.join(", ", labels(items, null)); scheduleSnapshot(); }
    @Override public void setPanelSelection(CardView hostCard) { }
    @Override public void setCard(CardView card) { }
    @Override public void setPlayerAvatar(LobbyPlayer player, IHasIcon ihi) { }
    @Override public boolean isUiSetToSkipPhase(PlayerView playerTurn, forge.game.phase.PhaseType phase) { return false; }
}
