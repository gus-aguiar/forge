package forge.web;

import java.util.*;

/**
 * Arena-style autopilot for one seat. The decision input is the engine's own legal-play scan
 * ({@code PlayerView.hasAvailableActions()}, filled by {@code AvailableActions} before every priority
 * prompt); there is no heuristic here. Priority is passed automatically unless the player can act
 * or the current phase is one of the player's configured stops. Decisions (mulligan, attackers,
 * blockers, targets, choices) are never priority prompts, so they always stop.
 */
final class Autopilot {
    /** Phases a stop can be set on (engine {@code PhaseType} names). */
    static final List<String> PHASES = List.of("UPKEEP", "DRAW", "MAIN1", "COMBAT_BEGIN", "COMBAT_DECLARE_ATTACKERS",
            "COMBAT_DECLARE_BLOCKERS", "COMBAT_DAMAGE", "COMBAT_END", "MAIN2", "END_OF_TURN");

    volatile boolean enabled = true;
    private final Set<String> myStops = Collections.synchronizedSet(new HashSet<>());
    private final Set<String> oppStops = Collections.synchronizedSet(new HashSet<>());

    boolean shouldPass(boolean hasActions, boolean myTurn, String phase) { return shouldPass(hasActions, myTurn, phase, false); }

    /** {@code targeted}: an opponent's object on top of the stack targets this player or something they control (forced stop). */
    boolean shouldPass(boolean hasActions, boolean myTurn, String phase, boolean targeted) {
        if (!enabled || hasActions || targeted) return false;
        if (phase != null && (myTurn ? myStops : oppStops).contains(phase)) return false;
        return true;
    }

    /** Replaces the stops from a client message: {my:[...], opp:[...], on:bool}. Unknown phases are dropped. */
    void configure(Object on, Object my, Object opp) {
        if (on instanceof Boolean b) enabled = b;
        if (my instanceof List<?> l) replace(myStops, l);
        if (opp instanceof List<?> l) replace(oppStops, l);
    }

    private static void replace(Set<String> set, List<?> src) {
        synchronized (set) { set.clear(); for (Object o : src) if (PHASES.contains(String.valueOf(o))) set.add(String.valueOf(o)); }
    }

    Map<String, Object> toJson() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("on", enabled);
        synchronized (myStops) { m.put("my", new ArrayList<>(myStops)); }
        synchronized (oppStops) { m.put("opp", new ArrayList<>(oppStops)); }
        return m;
    }
}
