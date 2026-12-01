package forge.web;

import org.testng.annotations.Test;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;

import static org.testng.Assert.*;

public class AutopilotTest {
    @Test
    public void passesOnlyWithoutLegalPlaysAndOutsideStops() {
        Autopilot a = new Autopilot();
        assertTrue(a.shouldPass(false, true, "UPKEEP"));
        assertFalse(a.shouldPass(true, true, "UPKEEP"), "a legal play always stops");
        a.configure(null, List.of("COMBAT_BEGIN", "COMBAT_DECLARE_BLOCKERS", "BOGUS"), List.of("END_OF_TURN"));
        assertFalse(a.shouldPass(false, true, "COMBAT_BEGIN"), "my combat stop");
        assertTrue(a.shouldPass(false, false, "COMBAT_BEGIN"), "stop is per side");
        assertFalse(a.shouldPass(false, false, "END_OF_TURN"), "opponent end step stop");
        assertFalse(((List<?>) a.toJson().get("my")).contains("BOGUS"));
        assertFalse(a.shouldPass(false, false, "UPKEEP", true), "forced stop when an opponent targets me");
        assertTrue(a.shouldPass(false, false, "UPKEEP", false));
        assertNull(WebGuiGame.targetingMe(null, null));
        assertTrue(WebGuiGame.targetsMe(2, List.of(1), List.of(), 1), "opponent targets me");
        assertTrue(WebGuiGame.targetsMe(2, List.of(), List.of(3, 1), 1), "opponent targets my permanent");
        assertFalse(WebGuiGame.targetsMe(1, List.of(1), List.of(1), 1), "my own spell");
        assertFalse(WebGuiGame.targetsMe(2, List.of(3), List.of(3), 1), "someone else");
        a.configure(false, null, null);
        assertFalse(a.shouldPass(false, false, "UPKEEP"), "disabled autopilot never passes");
    }

    /** Real engine: after keeping the hand, the seat's empty priority windows are passed without any client click. */
    @Test(timeOut = 150_000)
    public void aiGameAdvancesOnItsOwnWhenNothingToDo() throws Exception {
        ForgeWebTest.boot();
        List<Map<String, Object>> got = new CopyOnWriteArrayList<>();
        WebServer.Room room = new WebServer.Room("AUTO1", "ai");
        WebServer.Seat seat = new WebServer.Seat("Tester");
        room.seats.add(seat);
        seat.gui.attach(got::add);
        room.maybeStart();
        long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(120);
        boolean kept = false;
        while (System.nanoTime() < until && seat.gui.autoPassed.get() < 3) {
            for (Map<String, Object> m : got) {
                if (!"state".equals(m.get("t"))) continue;
                @SuppressWarnings("unchecked") Map<String, Object> p = (Map<String, Object>) m.get("prompt");
                Object ok = p.get("ok");
                if (("Play".equals(ok) || "Keep".equals(ok)) && !kept) {
                    if ("Keep".equals(ok)) kept = true;
                    got.clear();
                    HeadlessGuiBase.EDT.execute(() -> seat.gui.onClientMessage(Map.of("t", "ok")));
                    break;
                }
            }
            Thread.sleep(250);
        }
        assertTrue(kept, "never reached mulligan");
        assertTrue(seat.gui.autoPassed.get() >= 3, "autopilot passed only " + seat.gui.autoPassed.get() + " windows");
    }
}
