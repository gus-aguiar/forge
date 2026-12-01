package forge.web;

import com.fasterxml.jackson.databind.ObjectMapper;
import forge.LobbyPlayer;
import forge.game.GameRules;
import forge.game.GameType;
import forge.game.player.RegisteredPlayer;
import forge.gamemodes.match.HostedMatch;
import forge.gui.GuiBase;
import forge.gui.interfaces.IGuiGame;
import forge.localinstance.properties.ForgePreferences.FPref;
import forge.model.FModel;
import forge.player.GamePlayerUtil;
import forge.player.LobbyPlayerHuman;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.java_websocket.WebSocket;
import org.java_websocket.handshake.ClientHandshake;
import org.java_websocket.server.WebSocketServer;

import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Forge Web server: rooms by short code, players join with only a name.
 * Routes: POST /api/rooms {name, mode: "ai"|"friend"} → {code, seat, token};
 *         POST /api/rooms/{code}/join {name} → {seat, token}; WS /ws?room=..&token=..
 */
public final class WebServer {
    static final ObjectMapper JSON = new ObjectMapper();
    private static final SecureRandom RNG = new SecureRandom();
    private static final Map<String, Room> ROOMS = new ConcurrentHashMap<>();

    static final class Seat {
        final String name, token;
        String deck = "red";
        final WebGuiGame gui;
        volatile WebSocket ws;
        Seat(String name) {
            this.name = name;
            this.token = Long.toHexString(RNG.nextLong()) + Long.toHexString(RNG.nextLong());
            this.gui = new WebGuiGame(null);
        }
        void send(Map<String, Object> msg) {
            WebSocket c = ws;
            if (c == null || !c.isOpen()) return;
            try { String s = JSON.writeValueAsString(msg); synchronized (this) { c.send(s); } } catch (Exception e) { e.printStackTrace(); }
        }
    }

    static final class Room {
        final String code, mode;
        final List<Seat> seats = new ArrayList<>();
        volatile boolean started;
        final long created = System.currentTimeMillis();
        Room(String code, String mode) { this.code = code; this.mode = mode; }

        synchronized void maybeStart() {
            if (started) return;
            if (mode.equals("ai") ? seats.size() < 1 : seats.size() < 2) return;
            started = true;
            List<RegisteredPlayer> players = new ArrayList<>();
            Map<RegisteredPlayer, IGuiGame> guis = new HashMap<>();
            for (int i = 0; i < seats.size(); i++) {
                Seat s = seats.get(i);
                RegisteredPlayer rp = new RegisteredPlayer(Decks.byId(s.deck));
                rp.setPlayer(new LobbyPlayerHuman(s.name));
                players.add(rp);
                guis.put(rp, s.gui);
            }
            if (mode.equals("ai")) {
                RegisteredPlayer ai = new RegisteredPlayer(Decks.byId(Decks.randomOther(seats.get(0).deck)));
                LobbyPlayer aiPlayer = GamePlayerUtil.createAiPlayer("Forge AI", 0);
                ai.setPlayer(aiPlayer);
                players.add(ai);
            }
            GameRules rules = new GameRules(GameType.Constructed);
            rules.setGamesPerMatch(1);
            new Thread(() -> {
                try { new HostedMatch().startMatch(rules, null, players, guis, null); }
                catch (Throwable t) { t.printStackTrace(); }
            }, "room-" + code).start();
        }

        Map<String, Object> lobby() {
            List<String> names = new ArrayList<>();
            for (Seat s : seats) names.add(s.name);
            return Map.of("t", "lobby", "code", code, "mode", mode, "players", names, "started", started);
        }
        void broadcastLobby() { for (Seat s : seats) s.send(lobby()); }
    }

    private static String newCode() {
        String alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
        String c;
        do { StringBuilder sb = new StringBuilder(); for (int i = 0; i < 5; i++) sb.append(alphabet.charAt(RNG.nextInt(alphabet.length()))); c = sb.toString(); } while (ROOMS.containsKey(c));
        return c;
    }

    private static String cleanName(Object o) {
        String n = o == null ? "" : o.toString().replaceAll("[\\p{Cntrl}<>]", "").trim();
        if (n.isEmpty()) n = "Player";
        return n.length() > 20 ? n.substring(0, 20) : n;
    }

    private static void reply(HttpExchange ex, int code, String type, byte[] body) throws IOException {
        ex.getResponseHeaders().set("Content-Type", type);
        ex.sendResponseHeaders(code, body.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(body); }
    }
    private static void json(HttpExchange ex, int code, Object o) throws IOException {
        reply(ex, code, "application/json", JSON.writeValueAsBytes(o));
    }
    @SuppressWarnings("unchecked")
    private static Map<String, Object> body(HttpExchange ex) throws IOException {
        byte[] b = ex.getRequestBody().readNBytes(4096);
        return b.length == 0 ? new HashMap<>() : JSON.readValue(b, Map.class);
    }
    private static Map<String, String> query(String q) {
        Map<String, String> m = new HashMap<>();
        if (q == null) return m;
        for (String kv : q.split("&")) { int i = kv.indexOf('='); if (i > 0) m.put(kv.substring(0, i), java.net.URLDecoder.decode(kv.substring(i + 1), StandardCharsets.UTF_8)); }
        return m;
    }
    private static final Map<String, String> MIME = Map.of("html", "text/html; charset=utf-8", "js", "text/javascript", "css", "text/css",
            "svg", "image/svg+xml", "png", "image/png", "json", "application/json", "webmanifest", "application/manifest+json", "ico", "image/x-icon", "woff2", "font/woff2");

    public static void main(String[] args) throws Exception {
        String assets = System.getProperty("forge.assets", "." + File.separator);
        if (!assets.endsWith(File.separator)) assets += File.separator;
        GuiBase.setInterface(new HeadlessGuiBase(assets));
        FModel.initialize(null, null);
        FModel.getPreferences().setPref(FPref.PLAYER_NAME, "Player");
        FModel.getPreferences().setPref(FPref.UI_SHOW_ACTIONABLE_HIGHLIGHTS, "true");
        FModel.getPreferences().setPref(FPref.UI_SHOW_AUTOTAP_PREVIEW, "true");
        int port = Integer.parseInt(System.getProperty("forge.port", "8090"));
        int wsPort = Integer.parseInt(System.getProperty("forge.wsPort", "8091"));
        Path staticDir = Path.of(System.getProperty("forge.static", "public")).toAbsolutePath().normalize();

        HttpServer http = HttpServer.create(new InetSocketAddress(port), 64);
        http.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(8));
        http.createContext("/api/health", ex -> { ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*"); json(ex, 200, Map.of("ok", true, "rooms", ROOMS.size())); });
        http.createContext("/api/decks", ex -> {
            List<Map<String, String>> out = new ArrayList<>();
            Decks.INFO.forEach((id, v) -> out.add(Map.of("id", id, "name", v[0], "color", v[1], "pitch", v[2])));
            json(ex, 200, out);
        });
        http.createContext("/api/rooms", ex -> {
            try {
                if (!"POST".equals(ex.getRequestMethod())) { json(ex, 405, Map.of("error", "POST only")); return; }
                String[] parts = ex.getRequestURI().getPath().split("/");
                Map<String, Object> b = body(ex);
                if (parts.length == 3) {
                    if (ROOMS.size() > 50) { json(ex, 503, Map.of("error", "server busy")); return; }
                    String mode = "friend".equals(b.get("mode")) ? "friend" : "ai";
                    Room r = new Room(newCode(), mode);
                    Seat s = new Seat(cleanName(b.get("name")));
                    s.deck = Decks.validId(b.get("deck"));
                    r.seats.add(s);
                    ROOMS.put(r.code, r);
                    json(ex, 200, Map.of("code", r.code, "seat", 0, "token", s.token, "mode", mode));
                } else if (parts.length == 5 && parts[4].equals("join")) {
                    Room r = ROOMS.get(parts[3].toUpperCase());
                    if (r == null) { json(ex, 404, Map.of("error", "Sala não encontrada")); return; }
                    synchronized (r) {
                        if (r.started || r.mode.equals("ai") || r.seats.size() >= 2) { json(ex, 409, Map.of("error", "Sala cheia")); return; }
                        Seat s = new Seat(cleanName(b.get("name")));
                        s.deck = Decks.validId(b.get("deck"));
                        r.seats.add(s);
                        json(ex, 200, Map.of("code", r.code, "seat", r.seats.size() - 1, "token", s.token, "mode", r.mode));
                    }
                } else json(ex, 404, Map.of("error", "not found"));
            } catch (Exception e) { e.printStackTrace(); json(ex, 400, Map.of("error", "bad request")); }
        });
        http.createContext("/", ex -> {
            String p = ex.getRequestURI().getPath();
            Path f = staticDir.resolve(p.substring(1)).normalize();
            if (!f.startsWith(staticDir) || !Files.isRegularFile(f)) f = staticDir.resolve("index.html");
            String name = f.getFileName().toString();
            String ext = name.substring(name.lastIndexOf('.') + 1);
            if (p.startsWith("/assets/")) ex.getResponseHeaders().set("Cache-Control", "public, max-age=31536000, immutable");
            else ex.getResponseHeaders().set("Cache-Control", "no-cache");
            reply(ex, 200, MIME.getOrDefault(ext, "application/octet-stream"), Files.readAllBytes(f));
        });
        http.start();

        WebSocketServer wss = new WebSocketServer(new InetSocketAddress(wsPort)) {
            @Override public void onOpen(WebSocket conn, ClientHandshake hs) {
                Map<String, String> q = query(URI.create(hs.getResourceDescriptor()).getRawQuery());
                Room r = ROOMS.get(String.valueOf(q.get("room")).toUpperCase());
                String token = q.get("token");
                Seat seat = r == null ? null : r.seats.stream().filter(s -> s.token.equals(token)).findFirst().orElse(null);
                if (seat == null) { conn.close(4004, "unknown room/seat"); return; }
                conn.setAttachment(new Object[]{r, seat});
                seat.ws = conn;
                r.broadcastLobby();
                seat.gui.attach(seat::send);
                r.maybeStart();
            }
            @Override public void onMessage(WebSocket conn, String message) {
                Object[] a = conn.getAttachment();
                if (a == null || message.length() > 4096) return;
                Seat seat = (Seat) a[1];
                try {
                    @SuppressWarnings("unchecked") Map<String, Object> m = JSON.readValue(message, Map.class);
                    if ("answer".equals(m.get("t"))) seat.gui.onClientMessage(m); // never via EDT: the asker may hold it
                    else HeadlessGuiBase.EDT.execute(() -> { try { seat.gui.onClientMessage(m); } catch (Throwable t) { t.printStackTrace(); } });
                } catch (Exception e) { e.printStackTrace(); }
            }
            @Override public void onClose(WebSocket conn, int code, String reason, boolean remote) {
                Object[] a = conn.getAttachment();
                if (a != null && ((Seat) a[1]).ws == conn) ((Seat) a[1]).ws = null;
            }
            @Override public void onError(WebSocket conn, Exception ex) { ex.printStackTrace(); }
            @Override public void onStart() { setConnectionLostTimeout(30); }
        };
        wss.setReuseAddr(true);
        wss.start();

        Timer janitor = new Timer("janitor", true);
        janitor.schedule(new TimerTask() { @Override public void run() {
            long cutoff = System.currentTimeMillis() - 6 * 3600_000L;
            ROOMS.values().removeIf(r -> r.created < cutoff);
        }}, 600_000, 600_000);
        System.out.println("[forge-web] http :" + port + "  ws :" + wsPort + "  static " + staticDir);
    }
}
