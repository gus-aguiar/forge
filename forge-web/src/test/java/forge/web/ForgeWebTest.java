package forge.web;

import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.gui.GuiBase;
import forge.item.PaperCard;
import forge.model.FModel;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.io.File;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;

import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertTrue;

/** Integration tests for the web bridge: real engine, no network. */
public class ForgeWebTest {
    private static boolean ready;

    @BeforeClass
    public static synchronized void boot() {
        if (ready) return;
        String assets = new File("../forge-gui").getAbsolutePath() + File.separator;
        GuiBase.setInterface(new HeadlessGuiBase(assets));
        FModel.initialize(null, null);
        ready = true;
    }

    @Test
    public void everyStarterDeckResolvesAllCards() {
        for (String id : Decks.INFO.keySet()) {
            Deck d = Decks.byId(id);
            int n = 0;
            for (Map.Entry<PaperCard, Integer> e : d.getOrCreate(DeckSection.Main)) {
                assertNotNull(e.getKey(), "unknown card in deck " + id);
                n += e.getValue();
            }
            assertTrue(n >= 40, id + " has only " + n + " cards");
        }
        assertEquals(Decks.validId("nope"), "red");
        assertFalse(Decks.randomOther("red").equals("red"));
    }

    @Test
    public void namesAreSanitisedAndCodesAreShort() {
        assertEquals(WebServer.cleanName("  <b>Gus</b>\u0007 "), "bGus/b");
        assertEquals(WebServer.cleanName(""), "Player");
        assertEquals(WebServer.cleanName("x".repeat(50)).length(), 20);
        assertTrue(WebServer.newCode().matches("[A-Z2-9]{5}"));
    }

    @Test(timeOut = 120_000)
    public void aiRoomDealsHandAndAsksForMulligan() throws Exception {
        List<Map<String, Object>> got = new CopyOnWriteArrayList<>();
        WebServer.Room room = new WebServer.Room("TEST1", "ai");
        WebServer.Seat seat = new WebServer.Seat("Tester");
        room.seats.add(seat);
        seat.gui.attach(got::add);
        room.maybeStart();
        long until = System.nanoTime() + TimeUnit.SECONDS.toNanos(90);
        boolean decided = false, answeredPlay = false;
        while (System.nanoTime() < until && !decided) {
            for (Map<String, Object> m : got) {
                if (!"state".equals(m.get("t"))) continue;
                @SuppressWarnings("unchecked") Map<String, Object> prompt = (Map<String, Object>) m.get("prompt");
                Object ok = prompt.get("ok");
                if ("Keep".equals(ok)) { decided = true; break; }
                if ("Play".equals(ok) && !answeredPlay) { answeredPlay = true; seat.gui.onClientMessage(Map.of("t", "ok")); }
            }
            Thread.sleep(250);
        }
        assertTrue(decided, "no Keep (mulligan) prompt; got " + got.size() + " messages");
        // The seat sees its own 7-card hand (cards are visible to their owner).
        boolean sawHand = got.stream().filter(m -> "state".equals(m.get("t"))).anyMatch(m -> {
            @SuppressWarnings("unchecked") List<Map<String, Object>> ps = (List<Map<String, Object>>) m.get("players");
            return ps.stream().anyMatch(p -> p.get("id").equals(m.get("me")) && ((List<?>) p.get("hand")).size() == 7);
        });
        assertTrue(sawHand, "never saw a 7-card hand");
    }
}
