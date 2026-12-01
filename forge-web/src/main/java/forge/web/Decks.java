package forge.web;

import forge.deck.Deck;
import forge.deck.DeckSection;
import forge.model.FModel;

/** The two fixed starter decks for vertical slice 1 (simple, low-prompt cards). */
final class Decks {
    private Decks() { }

    private static Deck build(String name, Object... countAndCard) {
        Deck d = new Deck(name);
        for (int i = 0; i < countAndCard.length; i += 2) {
            d.getOrCreate(DeckSection.Main).add(FModel.getMagicDb().getCommonCards().getCard((String) countAndCard[i + 1]), (Integer) countAndCard[i]);
        }
        return d;
    }

    static Deck red() {
        return build("Fúria Vermelha", 17, "Mountain", 4, "Raging Goblin", 4, "Goblin Piker", 4, "Gray Ogre", 4, "Hill Giant", 4, "Shock", 4, "Lightning Bolt", 3, "Volcanic Hammer", 3, "Raging Goblin");
    }

    static Deck green() {
        return build("Força Verde", 17, "Forest", 4, "Llanowar Elves", 4, "Grizzly Bears", 4, "Runeclaw Bear", 4, "Centaur Courser", 4, "Craw Wurm", 4, "Giant Growth", 3, "Rampant Growth", 3, "Grizzly Bears");
    }
}
