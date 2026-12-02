package forge.web;

import forge.card.CardDb;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckSection;
import forge.item.PaperCard;
import forge.model.FModel;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses a pasted deck list (Moxfield / Arena / MTGO text) and validates it with the Forge engine.
 * Accepted lines: "1 Sol Ring", "1x Sol Ring", "1 Sol Ring (CMM) 410", "1 Sol Ring (CMM) 410 *F*", "Sol Ring".
 * Section headers: Commander, Deck/Main/Mainboard, Sideboard, Companion, Maybeboard (ignored), "SIDEBOARD:".
 * In MTGO lists a blank line separates main from sideboard.
 */
final class DeckImport {
    private DeckImport() { }

    static final int MAX_CHARS = 20_000;

    enum Format { CONSTRUCTED, COMMANDER;
        static Format of(Object o) { return "commander".equalsIgnoreCase(String.valueOf(o)) ? COMMANDER : CONSTRUCTED; }
        DeckFormat deckFormat() { return this == COMMANDER ? DeckFormat.Commander : DeckFormat.Constructed; }
    }

    /** One problem, with a stable code the client translates; {@code detail} is a card name or the engine's message. */
    record Problem(String code, String detail) {
        Map<String, Object> json() { return Map.of("code", code, "detail", detail == null ? "" : detail); }
    }

    record Line(int count, String name, String set, String number, String section) { }

    record Result(Deck deck, List<Problem> problems, String commander, int mainCount) {
        boolean ok() { return deck != null && problems.isEmpty(); }
        Map<String, Object> json() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ok", ok());
            m.put("cards", mainCount);
            if (commander != null) m.put("commander", commander);
            List<Map<String, Object>> ps = new ArrayList<>();
            for (Problem p : problems) ps.add(p.json());
            m.put("problems", ps);
            return m;
        }
    }

    private static final Pattern LINE = Pattern.compile("^(?:(\\d+)\\s*x?\\s+)?(.+?)(?:\\s+\\(([A-Za-z0-9]{2,6})\\)(?:\\s+(\\S+))?)?(?:\\s+\\*[A-Z]+\\*)*\\s*$");

    static String header(String raw) {
        String h = raw.trim().replaceAll("[:\\s]+$", "").toLowerCase(Locale.ROOT);
        return switch (h) {
            case "commander", "commanders", "comandante" -> "commander";
            case "deck", "main", "mainboard", "main deck", "maindeck", "creatures", "lands", "spells" -> "main";
            case "sideboard", "side" -> "side";
            case "companion" -> "side";
            case "maybeboard", "considering", "tokens" -> "skip";
            case "about" -> "skip";
            default -> null;
        };
    }

    /** Pure text parsing (no card database): exposed for unit tests. */
    static List<Line> parse(String text) {
        List<Line> out = new ArrayList<>();
        if (text == null) return out;
        String section = "main";
        boolean seenCards = false, explicitSections = false;
        for (String raw : text.replace("\r", "").split("\n")) {
            String s = raw.trim();
            if (s.isEmpty()) {
                // MTGO/Arena without headers: a blank line after the main deck starts the sideboard.
                if (seenCards && !explicitSections && section.equals("main")) section = "side";
                continue;
            }
            if (s.startsWith("//") || s.startsWith("#")) {
                String h = header(s.replaceFirst("^(//|#)\\s*", ""));
                if (h != null) { section = h; explicitSections = true; }
                continue;
            }
            String h = header(s);
            if (h != null) { section = h; explicitSections = true; continue; }
            if (s.regionMatches(true, 0, "Name ", 0, 5)) continue; // Arena "Name X" line
            if (section.equals("skip")) continue;
            Matcher m = LINE.matcher(s);
            if (!m.matches()) continue;
            int n = m.group(1) == null ? 1 : Integer.parseInt(m.group(1));
            if (n <= 0 || n > 250) continue;
            out.add(new Line(n, m.group(2).trim(), m.group(3), m.group(4), section));
            seenCards = true;
        }
        return out;
    }

    static PaperCard lookup(String name, String set) {
        CardDb db = FModel.getMagicDb().getCommonCards();
        String n = name.replace('’', '\'');
        PaperCard c = set == null ? null : db.getCard(n, set.toUpperCase(Locale.ROOT));
        if (c == null) c = db.getCard(n);
        if (c == null && n.contains(" // ")) c = db.getCard(n.substring(0, n.indexOf(" // ")).trim());
        if (c == null && n.contains(" / ")) c = db.getCard(n.replace(" / ", " // "));
        return c;
    }

    static Result build(String text, Format format, String name) {
        List<Problem> problems = new ArrayList<>();
        if (text == null || text.isBlank()) { problems.add(new Problem("empty", null)); return new Result(null, problems, null, 0); }
        if (text.length() > MAX_CHARS) { problems.add(new Problem("too_long", null)); return new Result(null, problems, null, 0); }
        List<Line> lines = parse(text);
        if (lines.isEmpty()) { problems.add(new Problem("empty", null)); return new Result(null, problems, null, 0); }
        Deck deck = new Deck(name == null || name.isBlank() ? "Deck importado" : WebServer.cleanName(name));
        List<String> unknown = new ArrayList<>();
        for (Line l : lines) {
            PaperCard c = lookup(l.name(), l.set());
            if (c == null) { if (!unknown.contains(l.name())) unknown.add(l.name()); continue; }
            DeckSection sec = switch (l.section()) {
                case "commander" -> format == Format.COMMANDER ? DeckSection.Commander : DeckSection.Main;
                case "side" -> DeckSection.Sideboard;
                default -> DeckSection.Main;
            };
            deck.getOrCreate(sec).add(c, l.count());
        }
        for (String u : unknown) problems.add(new Problem("unknown_card", u));
        String commander = null;
        if (format == Format.COMMANDER) {
            if (!deck.has(DeckSection.Commander) || deck.get(DeckSection.Commander).isEmpty()) inferCommander(deck);
            if (deck.has(DeckSection.Commander) && !deck.get(DeckSection.Commander).isEmpty()) {
                List<String> names = new ArrayList<>();
                for (Map.Entry<PaperCard, Integer> e : deck.get(DeckSection.Commander)) names.add(e.getKey().getName());
                commander = String.join(" + ", names);
            } else problems.add(new Problem("no_commander", null));
            // Commander games ignore sideboards (except companions, which we do not support yet).
            if (deck.has(DeckSection.Sideboard)) deck.getOrCreate(DeckSection.Sideboard).clear();
        }
        int main = deck.getMain().countAll();
        if (unknown.isEmpty()) {
            String why = format.deckFormat().getDeckConformanceProblem(deck);
            if (why != null) problems.add(new Problem("illegal", why));
        }
        return new Result(deck, problems, commander, main);
    }

    /**
     * No Commander section: use a single-card sideboard that can be a commander (MTGO/Moxfield "commander last"),
     * else, for a 100-card list, the first card that can be a commander (Moxfield puts it first in plain exports).
     */
    static void inferCommander(Deck deck) {
        DeckFormat f = DeckFormat.Commander;
        if (deck.has(DeckSection.Sideboard) && deck.get(DeckSection.Sideboard).countAll() == 1) {
            PaperCard c = deck.get(DeckSection.Sideboard).iterator().next().getKey();
            if (f.isLegalCommander(c.getRules())) { deck.get(DeckSection.Sideboard).clear(); deck.getOrCreate(DeckSection.Commander).add(c); return; }
        }
        if (deck.getMain().countAll() == 100) {
            for (Map.Entry<PaperCard, Integer> e : deck.getMain()) {
                PaperCard c = e.getKey();
                if (e.getValue() == 1 && f.isLegalCommander(c.getRules())) { deck.getMain().remove(c, 1); deck.getOrCreate(DeckSection.Commander).add(c); return; }
            }
        }
    }

    /** "https://www.moxfield.com/decks/<id>" → id, or null. */
    static String moxfieldId(String url) {
        if (url == null) return null;
        Matcher m = Pattern.compile("moxfield\\.com/decks/([A-Za-z0-9_-]{6,40})").matcher(url);
        return m.find() ? m.group(1) : null;
    }

    /** Tries Moxfield's public API. Returns {text} on success, or {error: "moxfield_blocked", status} (Cloudflare usually answers 403). */
    @SuppressWarnings("unchecked")
    static Map<String, Object> fromMoxfield(String url) {
        String id = moxfieldId(url);
        if (id == null) return Map.of("error", "moxfield_bad_link");
        try {
            var client = java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(6)).followRedirects(java.net.http.HttpClient.Redirect.NORMAL).build();
            var req = java.net.http.HttpRequest.newBuilder(java.net.URI.create("https://api2.moxfield.com/v2/decks/all/" + id))
                    .timeout(java.time.Duration.ofSeconds(8)).header("User-Agent", "forge-web").header("Accept", "application/json").GET().build();
            var res = client.send(req, java.net.http.HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() == 404) return Map.of("error", "moxfield_not_found", "status", 404);
            if (res.statusCode() != 200) return Map.of("error", "moxfield_blocked", "status", res.statusCode());
            Map<String, Object> d = WebServer.JSON.readValue(res.body(), Map.class);
            StringBuilder sb = new StringBuilder();
            appendBoard(sb, "Commander", d.get("commanders"));
            appendBoard(sb, "Deck", d.get("mainboard"));
            appendBoard(sb, "Sideboard", d.get("sideboard"));
            return Map.of("text", sb.toString(), "name", String.valueOf(d.getOrDefault("name", "Moxfield")));
        } catch (Exception e) {
            return Map.of("error", "moxfield_blocked", "status", 0);
        }
    }

    @SuppressWarnings("unchecked")
    private static void appendBoard(StringBuilder sb, String title, Object board) {
        if (!(board instanceof Map<?, ?> m) || m.isEmpty()) return;
        sb.append(title).append('\n');
        for (Object v : m.values()) {
            if (v instanceof Map<?, ?> e) {
                Object card = e.get("card");
                String n = card instanceof Map<?, ?> cm ? String.valueOf(cm.get("name")) : null;
                if (n != null) sb.append(e.get("quantity")).append(' ').append(n).append('\n');
            }
        }
        sb.append('\n');
    }
}
