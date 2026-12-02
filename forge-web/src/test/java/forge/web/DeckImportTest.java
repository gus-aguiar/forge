package forge.web;

import forge.deck.Deck;
import forge.deck.DeckSection;
import org.testng.annotations.Test;

import java.util.List;

import static org.testng.Assert.*;

public class DeckImportTest {
    @Test
    public void parsesMoxfieldArenaAndMtgoLines() {
        List<DeckImport.Line> l = DeckImport.parse("""
                Commander
                1 Atraxa, Praetors' Voice (CM2) 10 *F*

                Deck
                1x Sol Ring
                10 Forest
                Island
                Sideboard:
                2 Negate (M20) 69
                Maybeboard
                1 Lightning Bolt
                """);
        assertEquals(l.size(), 5);
        assertEquals(l.get(0), new DeckImport.Line(1, "Atraxa, Praetors' Voice", "CM2", "10", "commander"));
        assertEquals(l.get(1).name(), "Sol Ring");
        assertEquals(l.get(2).count(), 10);
        assertEquals(l.get(3), new DeckImport.Line(1, "Island", null, null, "main"));
        assertEquals(l.get(4).section(), "side");
    }

    @Test
    public void mtgoBlankLineStartsSideboard() {
        List<DeckImport.Line> l = DeckImport.parse("4 Shock\n20 Mountain\n\n3 Negate\n");
        assertEquals(l.get(1).section(), "main");
        assertEquals(l.get(2).section(), "side");
        assertEquals(DeckImport.moxfieldId("https://www.moxfield.com/decks/_0aU7mFTkkSdNnwM9PuCbQ"), "_0aU7mFTkkSdNnwM9PuCbQ");
        assertNull(DeckImport.moxfieldId("https://example.com/x"));
    }

    @Test
    public void constructedValidatesWithTheEngine() {
        ForgeWebTest.boot();
        DeckImport.Result ok = DeckImport.build("24 Mountain\n4 Lightning Bolt\n4 Shock\n4 Raging Goblin\n4 Goblin Piker\n4 Gray Ogre\n4 Hill Giant\n4 Volcanic Hammer\n4 Fireball\n4 Lava Axe\n", DeckImport.Format.CONSTRUCTED, "Mono R");
        assertTrue(ok.ok(), ok.problems().toString());
        assertEquals(ok.mainCount(), 60);

        DeckImport.Result unknown = DeckImport.build("20 Mountain\n4 Lightnig Bolt\n", DeckImport.Format.CONSTRUCTED, null);
        assertFalse(unknown.ok());
        assertEquals(unknown.problems().get(0), new DeckImport.Problem("unknown_card", "Lightnig Bolt"));

        DeckImport.Result small = DeckImport.build("20 Mountain\n4 Lightning Bolt\n", DeckImport.Format.CONSTRUCTED, null);
        assertEquals(small.problems().get(0).code(), "illegal");

        DeckImport.Result five = DeckImport.build("55 Mountain\n5 Lightning Bolt\n", DeckImport.Format.CONSTRUCTED, null);
        assertEquals(five.problems().get(0).code(), "illegal", "more than 4 copies");
    }

    private static String hundred(boolean withHeader) {
        StringBuilder sb = new StringBuilder();
        if (withHeader) sb.append("Commander\n1 Krenko, Mob Boss\n\nDeck\n");
        else sb.append("1 Krenko, Mob Boss\n");
        sb.append("1 Sol Ring\n1 Lightning Bolt\n1 Shock\n1 Goblin Piker\n1 Raging Goblin\n1 Gray Ogre\n1 Hill Giant\n1 Volcanic Hammer\n1 Lava Axe\n");
        sb.append("90 Mountain\n");
        return sb.toString();
    }

    @Test
    public void commanderFromSectionOrInferred() {
        ForgeWebTest.boot();
        DeckImport.Result a = DeckImport.build(hundred(true), DeckImport.Format.COMMANDER, "Krenko");
        assertTrue(a.ok(), a.problems().toString());
        assertEquals(a.commander(), "Krenko, Mob Boss");

        DeckImport.Result b = DeckImport.build(hundred(false), DeckImport.Format.COMMANDER, "Krenko");
        assertTrue(b.ok(), "fallback: first legal commander of a 100-card list; " + b.problems());
        assertEquals(b.commander(), "Krenko, Mob Boss");
        Deck d = b.deck();
        assertEquals(d.getMain().countAll(), 99);
        assertEquals(d.get(DeckSection.Commander).countAll(), 1);

        DeckImport.Result c = DeckImport.build("1 Sol Ring\n1 Sol Ring\n98 Mountain\n\n1 Krenko, Mob Boss\n", DeckImport.Format.COMMANDER, null);
        assertEquals(c.commander(), "Krenko, Mob Boss", "MTGO: single-card sideboard is the commander");
        assertTrue(c.problems().stream().anyMatch(p -> p.code().equals("illegal")), "two Sol Rings break singleton");

        DeckImport.Result none = DeckImport.build("100 Mountain\n", DeckImport.Format.COMMANDER, null);
        assertEquals(none.problems().get(0).code(), "no_commander");
    }

    /** An imported deck replaces the starter deck: the seat's hand comes from it. */
    @Test(timeOut = 150_000)
    @SuppressWarnings("unchecked")
    public void importedDeckIsUsedInTheGame() throws Exception {
        ForgeWebTest.boot();
        DeckImport.Result r = DeckImport.build("60 Island\n", DeckImport.Format.CONSTRUCTED, "Ilhas");
        assertTrue(r.ok(), r.problems().toString());
        var got = new java.util.concurrent.CopyOnWriteArrayList<java.util.Map<String, Object>>();
        WebServer.Room room = new WebServer.Room("DECK1", "ai");
        WebServer.Seat seat = new WebServer.Seat("Tester");
        seat.custom = r.deck();
        room.seats.add(seat);
        seat.gui.attach(got::add);
        room.maybeStart();
        long until = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(120);
        boolean onlyIslands = false;
        while (System.nanoTime() < until && !onlyIslands) {
            for (var m : got) {
                if (!"state".equals(m.get("t"))) continue;
                if ("Play".equals(((java.util.Map<String, Object>) m.get("prompt")).get("ok"))) { got.clear(); HeadlessGuiBase.EDT.execute(() -> seat.gui.onClientMessage(java.util.Map.of("t", "ok"))); break; }
                for (var p : (List<java.util.Map<String, Object>>) m.get("players")) {
                    List<java.util.Map<String, Object>> hand = (List<java.util.Map<String, Object>>) p.get("hand");
                    if (p.get("id").equals(m.get("me")) && hand.size() == 7 && hand.stream().allMatch(c -> "Island".equals(c.get("name")))) onlyIslands = true;
                }
            }
            Thread.sleep(250);
        }
        assertTrue(onlyIslands, "hand did not come from the imported deck");
    }
}
