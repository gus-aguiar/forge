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

    /** id → (display name, colour, one-line pitch). Order = order shown in the client. */
    static final java.util.LinkedHashMap<String, String[]> INFO = new java.util.LinkedHashMap<>();
    static {
        INFO.put("red", new String[]{"Fúria Vermelha", "R", "Agressivo: goblins rápidos e raios"});
        INFO.put("green", new String[]{"Força Verde", "G", "Criaturas grandes e mana extra"});
        INFO.put("blue", new String[]{"Céu Azul", "U", "Voadores e truques"});
        INFO.put("white", new String[]{"Luz Branca", "W", "Exército eficiente e anjos"});
        INFO.put("black", new String[]{"Noite Negra", "B", "Remoção e criaturas que voltam"});
    }

    static Deck byId(String id) {
        return switch (id == null ? "" : id) {
            case "green" -> green();
            case "blue" -> blue();
            case "white" -> white();
            case "black" -> black();
            default -> red();
        };
    }

    static String validId(Object o) { String s = o == null ? "" : o.toString(); return INFO.containsKey(s) ? s : "red"; }

    static String randomOther(String not) {
        java.util.List<String> ids = new java.util.ArrayList<>(INFO.keySet());
        ids.remove(not);
        return ids.get(new java.util.Random().nextInt(ids.size()));
    }

    /** A random upstream-generated Commander deck (legal commander + 99), limited to cards the AI can play. */
    static Deck commander() {
        return forge.deck.DeckgenUtil.generateCommanderDeck(true, forge.game.GameType.Commander);
    }

    static Deck blue() {
        return build("Céu Azul", 17, "Island", 7, "Coral Merfolk", 7, "Wind Drake", 3, "Air Elemental", 4, "Unsummon", 4, "Divination", 4, "Cancel");
    }

    static Deck white() {
        return build("Luz Branca", 17, "Plains", 4, "Savannah Lions", 4, "Glory Seeker", 4, "Serra Angel", 4, "Pacifism", 4, "Healing Salve", 4, "Glory Seeker", 3, "Savannah Lions", 2, "Serra Angel", 3, "Pacifism", 1, "Healing Salve");
    }

    static Deck black() {
        return build("Noite Negra", 17, "Swamp", 4, "Walking Corpse", 4, "Vampire Bats", 4, "Sengir Vampire", 4, "Doom Blade", 4, "Gravedigger", 4, "Mind Rot", 3, "Walking Corpse", 3, "Vampire Bats", 3, "Gravedigger");
    }

    static Deck red() {
        return build("Fúria Vermelha", 17, "Mountain", 4, "Raging Goblin", 4, "Goblin Piker", 4, "Gray Ogre", 4, "Hill Giant", 4, "Shock", 4, "Lightning Bolt", 3, "Volcanic Hammer", 3, "Raging Goblin");
    }

    static Deck green() {
        return build("Força Verde", 17, "Forest", 4, "Llanowar Elves", 4, "Grizzly Bears", 4, "Runeclaw Bear", 4, "Centaur Courser", 4, "Craw Wurm", 4, "Giant Growth", 3, "Rampant Growth", 3, "Grizzly Bears");
    }
}
