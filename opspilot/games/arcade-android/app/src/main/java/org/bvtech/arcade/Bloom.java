package org.bvtech.arcade;

import java.util.Random;

/** Each tap switches a cell and its orthogonal neighbors. Every initial board comes from legal moves. */
final class Bloom {
    static final int CELLS = 16;
    static final int FULL = (1 << CELLS) - 1;
    final int stage;
    int moves;
    int pending;

    Bloom(int stage) {
        this.stage = Math.max(1, stage);
        Random random = new Random(7351L * this.stage);
        int taps = Math.min(11, 1 + this.stage / 2);
        do {
            pending = 0;
            while (Integer.bitCount(pending) < taps) pending |= 1 << random.nextInt(CELLS);
        } while (lit() == FULL);
    }

    static int neighbors(int i) {
        int taps = 1 << i;
        if (i % 4 > 0) taps |= 1 << (i - 1);
        if (i % 4 < 3) taps |= 1 << (i + 1);
        if (i >= 4) taps |= 1 << (i - 4);
        if (i < 12) taps |= 1 << (i + 4);
        return taps;
    }

    int lit() {
        int mask = FULL;
        for (int i = 0; i < CELLS; i++) if ((pending & (1 << i)) != 0) mask ^= neighbors(i);
        return mask;
    }
    int hint() { return lit() == FULL ? -1 : Integer.numberOfTrailingZeros(pending); }

    void tap(int i) {
        if (i < 0 || i >= CELLS || lit() == FULL) return;
        pending ^= 1 << i;
        moves++;
    }
}
