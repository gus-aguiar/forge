package forge.web;

import forge.deck.Deck;
import forge.deck.DeckSection;
import org.testng.annotations.Test;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;

import static org.testng.Assert.*;

public class CommanderTest {
    @Test
    public void generatedDeckIsCommanderShaped() {
        ForgeWebTest.boot();
        Deck d = Decks.commander();
        assertEquals(d.get(DeckSection.Commander).countAll() + d.getMain().countAll(), 100);
        assertNull(forge.game.GameType.Commander.getDeckFormat().getDeckConformanceProblem(d), "deck not Commander-legal");
    }

    @Test
    public void roomCapacityAndJoinRules() {
        WebServer.Room r = new WebServer.Room("CMDR0", "commander", 9);
        assertEquals(r.capacity, 4);
        r.seats.add(new WebServer.Seat("A"));
        assertTrue(r.joinable());
        assertEquals(new WebServer.Room("X", "commander", 1).capacity, 2);
        assertFalse(new WebServer.Room("Y", "ai").joinable());
    }

    /** Host + 3 AIs: upstream Commander rules give 40 life, a commander in the command zone for every seat. */
    @Test(timeOut = 150_000)
    @SuppressWarnings("unchecked")
    public void fourPlayerCommanderStartsWith40LifeAndCommanders() throws Exception {
        ForgeWebTest.boot();
        List<Map<String, Object>> got = new CopyOnWriteArrayList<>();
        WebServer.Room room = new WebServer.Room("CMDR1", "commander", 4);
        WebServer.Seat seat = new WebServer.Seat("Host");
        room.seats.add(seat);
        seat.gui.attach(got::add);
        room.maybeStart();
        assertFalse(room.started, "must wait for players or the host");
        room.start(true);
        long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(120);
        Map<String, Object> ok = null;
        while (System.nanoTime() < until && ok == null) {
            for (Map<String, Object> m : got) {
                if (!"state".equals(m.get("t"))) continue;
                List<Map<String, Object>> ps = (List<Map<String, Object>>) m.get("players");
                if (ps.size() == 4 && ps.stream().allMatch(p -> !((List<?>) p.get("commanders")).isEmpty())) { ok = m; break; }
            }
            Thread.sleep(250);
        }
        assertNotNull(ok, "never saw a 4-player state with commanders");
        for (Map<String, Object> p : (List<Map<String, Object>>) ok.get("players")) {
            assertEquals(p.get("life"), 40);
            Map<String, Object> c = ((List<Map<String, Object>>) p.get("commanders")).get(0);
            assertEquals(c.get("tax"), 0);
            assertEquals(c.get("zone"), "Command");
            assertTrue(((List<Map<String, Object>>) p.get("command")).stream().anyMatch(x -> x.get("id").equals(c.get("id"))));
            assertNotNull(p.get("commanderDamage"));
        }
    }
}
