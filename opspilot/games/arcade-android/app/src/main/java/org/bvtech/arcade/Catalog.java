package org.bvtech.arcade;

import java.net.URI;
import java.util.List;
import java.util.regex.Pattern;

/** Only a fixed play route can open as the top-level document. */
final class Catalog {
    static final int OFFLINE = 0, LEARN = 1, PUZZLE = 2, ACTION = 3;
    static final String[] GENRES = {"On device", "Learn", "Puzzle", "Action"};
    static final String SITE = "https://bvtech.org";
    static final String KART = "https://portal.bvtech.org/kart/";
    static final class Game {
        final String slug, title, url;
        final int genre;
        Game(String slug, String title, int genre) {
            this.slug = slug;
            this.title = title;
            this.genre = genre;
            this.url = genre == OFFLINE ? null : slug.equals("kart") ? KART : SITE + "/arcade/" + slug + "/";
        }
    }

    static final Game LOCAL = new Game("circuit-bloom", "Circuit Bloom", OFFLINE);
    static final List<Game> GAMES = java.util.Arrays.asList(
        LOCAL,
        new Game("kart", "Volt Rush", ACTION),
        new Game("rover-logic", "Rover Logic", LEARN),
        new Game("starfall", "Starfall Rescue", PUZZLE),
        new Game("orbit-weave", "Orbit Weave", PUZZLE),
        new Game("bit-harbor", "Bit Harbor", LEARN),
        new Game("fiber-grove", "Fiber Grove", LEARN),
        new Game("atlas-dash", "Atlas Dash", LEARN),
        new Game("tidal-courier", "Tidal Courier", LEARN),
        new Game("lantern-house", "Lantern House", PUZZLE),
        new Game("rune-caravan", "Rune Caravan", PUZZLE),
        new Game("bloom-bakery", "Bloom Bakery", PUZZLE),
        new Game("cliffside", "Cliffside", ACTION),
        new Game("moonwake", "Moonwake", ACTION),
        new Game("star-choir", "Star Choir", ACTION),
        new Game("echo-beat", "Echo Beat", ACTION),
        new Game("neon-breach", "Neon Breach", ACTION),
        new Game("connect4", "Volt Connect 4", PUZZLE),
        new Game("2048", "2048 Volt", PUZZLE),
        new Game("match", "Volt Match", PUZZLE),
        new Game("minesweeper", "Volt Mines", PUZZLE),
        new Game("simon", "Volt Memory", PUZZLE),
        new Game("skywire", "Skywire", ACTION),
        new Game("frostline", "Frostline", ACTION),
        new Game("prism-rally", "Prism Rally", ACTION),
        new Game("reef-wardens", "Reef Wardens", ACTION),
        new Game("mosslight", "Mosslight", ACTION),
        new Game("snake", "Neon Snake", ACTION),
        new Game("pong", "Volt Pong", ACTION),
        new Game("breakout", "Brick Volt", ACTION),
        new Game("flappy", "Flappy Volt", ACTION),
        new Game("rocks", "Volt Rocks", ACTION),
        new Game("tetris", "Volt Blocks", ACTION),
        new Game("invaders", "Volt Invaders", ACTION)
    );

    // The projected catalog is intentionally smaller. Recheck on restore and display changes.
    static boolean available(Game game, boolean projected) {
        if (game == null) return false;
        return !projected || game == LOCAL || java.util.Arrays.asList(
            "rover-logic", "bit-harbor", "starfall", "atlas-dash", "orbit-weave",
            "fiber-grove", "lantern-house", "kart", "2048", "match", "simon"
        ).contains(game.slug);
    }

    static Game game(String slug) {
        for (Game game : GAMES) if (game.slug.equals(slug)) return game;
        return null;
    }

    static boolean page(Game game, String url) {
        return game != null && game.url != null && game.url.equals(url);
    }

    private static final Pattern SHARED = Pattern.compile(
        "/(?:arcade/(?:arcade|arcade-audio|arcade-live|action|brain|field-v1|field-cards-v1)|assets/css/(?:bv-mobile|sections-v1))\\.(?:css|js)");
    private static final Pattern ASSET = Pattern.compile(
        "/[A-Za-z0-9_./ -]+\\.(?:js|mjs|css|json|png|jpg|jpeg|webp|svg|wasm|glb|gltf|bin|woff2?|ttf|ogg|mp3|wav|ktx2|ico|webmanifest)");

    static boolean resource(Game game, String url, String method) {
        if (game == null || game.url == null || url == null) return false;
        final URI uri;
        try { uri = URI.create(url); } catch (IllegalArgumentException e) { return false; }
        String path = uri.getRawPath();
        if (!"https".equals(uri.getScheme()) || path == null || path.contains("%") ||
            path.contains("//") || path.contains("..") || path.contains("/./")) return false;
        if (game.url.equals(KART)) {
            return "portal.bvtech.org".equals(uri.getRawAuthority()) && method.equals("GET")
                && path.startsWith("/kart/") && ASSET.matcher(path).matches();
        }
        if (!"bvtech.org".equals(uri.getRawAuthority())) return false;
        if (game.slug.equals("connect4") && method.equals("GET") &&
            (path.equals("/arcade/profanity.js") || path.equals("/arcade/mp.js"))) return true;
        if (game.slug.equals("neon-breach") && method.equals("GET") &&
            path.equals("/api/arcade/mp/neon/today")) return true;
        if (path.equals("/api/arcade/mp/stats/beat")) return method.equals("POST");
        if (path.equals("/api/arcade/mp/stats/overview")) return method.equals("GET");
        // No score publishing, user accounts, forms, offsite fonts, ads or table resources.
        if (!method.equals("GET")) return false;
        return SHARED.matcher(path).matches() || path.equals("/favicon.ico")
            || ((path.startsWith("/arcade/" + game.slug + "/") || path.startsWith("/arcade/art/"))
                && ASSET.matcher(path).matches());
    }
    private Catalog() {}
}
