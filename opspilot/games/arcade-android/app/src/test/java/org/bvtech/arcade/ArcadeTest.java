package org.bvtech.arcade;

import java.util.HashSet;
import java.util.Set;
import org.junit.Test;
import static org.junit.Assert.*;

public class ArcadeTest {
    private final Catalog.Game rover = Catalog.game("rover-logic");
    private final Catalog.Game kart = Catalog.game("kart");

    @Test public void curatedLauncherOnly() {
        Set<String> ids = new HashSet<>();
        for (Catalog.Game game : Catalog.GAMES) {
            assertTrue(ids.add(game.slug));
            assertSame(game, Catalog.game(game.slug));
            if (game == Catalog.LOCAL) assertNull(game.url);
            else {
                assertTrue(Catalog.page(game, game.url));
                assertTrue(game.url.equals(Catalog.KART) || game.url.matches("https://bvtech[.]org/arcade/[a-z0-9-]+/"));
            }
        }
        for (String id : new String[] {"blackjack","poker","holdem","roulette","plinko","slots","multiplayer","",null}) {
            assertNull(Catalog.game(id));
        }
        assertFalse(Catalog.page(Catalog.LOCAL, null));
        assertFalse(Catalog.page(null, rover.url));
    }

    @Test public void projectedLibraryIsFixedAndSmaller() {
        assertEquals(34, Catalog.GAMES.size());
        assertEquals(12, Catalog.GAMES.stream().filter(g -> Catalog.available(g, true)).count());
        assertTrue(Catalog.available(Catalog.LOCAL, true));
        assertTrue(Catalog.available(rover, true));
        assertFalse(Catalog.available(Catalog.game("connect4"), true));
        assertTrue(Catalog.available(Catalog.game("connect4"), false));
        assertFalse(Catalog.available(null, false));
    }

    @Test public void mainFrameHasExactlyOneDestination() {
        for (String bad : new String[] {
            "https://bvtech.org/arcade/", "https://bvtech.org/arcade/slots/",
            "https://bvtech.org/arcade/rover-logic/../slots/", rover.url+"?next=slots", rover.url+"#slots",
            "https://bvtech.org@elsewhere.invalid/arcade/rover-logic/",
            "https://bvtech.org.elsewhere.invalid/arcade/rover-logic/",
            "https://bvtech.org:444/arcade/rover-logic/", "http://bvtech.org/arcade/rover-logic/",
            "file:///arcade/rover-logic/", "javascript:void(0)", "intent://other", "data:text/plain,x",
            "content://example", Catalog.KART, null
        }) assertFalse(Catalog.page(rover, bad));
    }

    @Test public void assetsAreLimitedByGameAndHost() {
        assertTrue(Catalog.resource(rover, rover.url+"rover.js?v=27", "GET"));
        assertTrue(Catalog.resource(rover, Catalog.SITE+"/arcade/arcade-audio.js?v=27", "GET"));
        assertTrue(Catalog.resource(kart, Catalog.KART+"assets/index-ab12.js", "GET"));
        assertTrue(Catalog.resource(rover, Catalog.SITE+"/api/arcade/mp/stats/beat", "POST"));
        for (String bad : new String[] {
            "https://elsewhere.invalid/arcade/rover-logic/game.js",
            "https://bvtech.org@elsewhere.invalid/arcade/rover-logic/game.js",
            "https://bvtech.org:443/arcade/rover-logic/game.js",
            Catalog.SITE+"/arcade/slots/slot.js", Catalog.SITE+"/arcade/table-room.js",
            Catalog.SITE+"/api/arcade/mp/stats/score", Catalog.SITE+"/api/account",
            rover.url+"frame.html", rover.url+"../tables.js", rover.url+"%2e%2e/slot.js",
            rover.url+"app%2f..%2fslot.js", "file:///local.js", "javascript:void(0)",
            "data:text/html,hi", "not a url", Catalog.KART+"assets/index-ab12.js", null
        }) assertFalse(Catalog.resource(rover, bad, "GET"));
        assertFalse(Catalog.resource(kart, rover.url+"rover.css", "GET"));
        assertFalse(Catalog.resource(rover, rover.url+"rover.js", "POST"));
        assertFalse(Catalog.resource(rover, Catalog.SITE+"/api/arcade/mp/stats/score", "POST"));
    }

    @Test public void switchingNeverWrapsAcrossRowsAndCanBeUndone() {
        assertEquals(3, Integer.bitCount(Bloom.neighbors(0)));
        assertEquals(5, Integer.bitCount(Bloom.neighbors(5)));
        assertEquals(0, Bloom.neighbors(3) & (1 << 4));
        assertEquals(0, Bloom.neighbors(4) & (1 << 3));
        Bloom b = new Bloom(12);
        int start = b.lit();
        b.tap(3);
        b.tap(3);
        assertEquals(start, b.lit());
        b.tap(-1);
        b.tap(16);
        assertEquals(2, b.moves);
    }

    @Test public void offlinePuzzleHintsAlwaysLeadToAWin() {
        for (int stage = 1; stage <= 1000; stage++) {
            Bloom b = new Bloom(stage);
            assertNotEquals(Bloom.FULL, b.lit());
            assertEquals(b.lit(), new Bloom(stage).lit());
            for (int i = 0; i < 5; i++) b.tap((stage + i * 3) % Bloom.CELLS);
            for (int i = 0; i < Bloom.CELLS && b.hint() >= 0; i++) b.tap(b.hint());
            assertEquals(Bloom.FULL, b.lit());
            assertEquals(-1, b.hint());
        }
    }
}
