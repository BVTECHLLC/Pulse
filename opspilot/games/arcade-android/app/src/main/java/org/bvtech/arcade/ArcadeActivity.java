package org.bvtech.arcade;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

/** Native game library and offline puzzle. Android Auto uses the parked subset of the phone library. */
public final class ArcadeActivity extends Activity {
    private static final int INK = 0xff091128;
    private static final int PAPER = 0xffebf5ff;
    private static final int DIM = 0xffb7cae8;
    private static final int MINT = 0xff79f4d5;
    private static final int[] COLORS = { MINT, 0xff84dfff, 0xffd1b5ff, 0xffffb2ce };
    private static final String[] FILTERS = { "All", "Learn", "Puzzle", "Action", "Saved" };

    private LinearLayout root;
    private SharedPreferences saves;
    private Catalog.Game selected;
    private int filter;
    private int scroll;
    private GameWindow window;
    private ScrollView list;
    private final Button[] tiles = new Button[Bloom.CELLS];
    private Bloom puzzle;
    private TextView status;
    private Button hint;
    private int marked = -1;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        saves = getSharedPreferences("arcade", MODE_PRIVATE);
        root = stack(LinearLayout.VERTICAL);
        root.setBackgroundColor(INK);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        if (state != null) {
            filter = state.getInt("filter");
            scroll = state.getInt("scroll");
        }
        String slug = state != null ? state.getString("selected") : saves.getString("active", null);
        Catalog.Game previous = Catalog.game(slug);
        if (!Catalog.available(previous, projected())) home(); else open(previous, true);
    }

    @Override public void onSaveInstanceState(Bundle state) {
        state.putInt("filter", filter);
        state.putInt("scroll", list == null ? scroll : list.getScrollY());
        state.putString("selected", selected == null ? null : selected.slug);
        super.onSaveInstanceState(state);
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        if (selected != null && !Catalog.available(selected, projected())) {
            home();
        } else if (selected == null) {
            scroll = list == null ? scroll : list.getScrollY();
            home();
        } else if (selected == Catalog.LOCAL) {
            open(Catalog.LOCAL, true);
        }
        root.requestApplyInsets();
    }

    // Legacy API 28–32 callback. API 33+ dispatches through the registered predictive-back callback.
    @SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { back(); }

    private void back() {
        if (selected != null) home();
        else if (filter != 0) { filter = scroll = 0; home(); }
        else finish();
    }

    @Override public void onPause() {
        if (window != null) window.pause();
        super.onPause();
    }

    @Override public void onDestroy() {
        closeWindow();
        super.onDestroy();
    }

    private void closeWindow() {
        if (window != null) {
            window.dispose();
            window = null;
        }
    }

    int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }

    LinearLayout stack(int orientation) {
        LinearLayout line = new LinearLayout(this);
        line.setOrientation(orientation);
        line.setGravity(Gravity.CENTER_VERTICAL);
        return line;
    }

    TextView label(String message, int size, int color) {
        TextView t = new TextView(this);
        t.setText(message);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        t.setGravity(Gravity.CENTER_VERTICAL);
        return t;
    }

    private GradientDrawable panel(int fill, int edge) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(14));
        d.setStroke(dp(2), edge);
        return d;
    }

    private void style(View v, int fill, int edge) {
        StateListDrawable d = new StateListDrawable();
        d.addState(new int[] { android.R.attr.state_pressed }, panel(fill, MINT));
        d.addState(new int[] { android.R.attr.state_focused }, panel(fill, Color.WHITE));
        d.addState(new int[] {}, panel(fill, edge));
        v.setBackground(d);
    }

    Button button(String text, View.OnClickListener click) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextColor(PAPER);
        b.setTextSize(16);
        b.setAllCaps(false);
        b.setMinWidth(dp(50));
        b.setMinimumWidth(dp(50));
        b.setMinHeight(dp(50));
        b.setMinimumHeight(dp(50));
        style(b, 0xff192a4d, 0xff30476c);
        b.setPadding(dp(12), dp(6), dp(12), dp(6));
        b.setOnClickListener(click);
        return b;
    }

    private LinearLayout.LayoutParams weighted() {
        return new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1);
    }
    private LinearLayout.LayoutParams fill() {
        return new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1);
    }

    private boolean projected() {
        return getIntent().hasCategory("android.intent.category.CAR_LAUNCHER")
            || getWindowManager().getDefaultDisplay().getDisplayId() != android.view.Display.DEFAULT_DISPLAY;
    }

    @Override public void onResume() {
        super.onResume();
        if (selected != null && !Catalog.available(selected, projected())) home();
    }

    private boolean saved(Catalog.Game game) {
        return saves.getBoolean("save_" + game.slug, false);
    }

    private void home() {
        closeWindow();
        selected = null;
        saves.edit().remove("active").apply();
        root.removeAllViews();
        list = new ScrollView(this);
        root.addView(list, fill());
        LinearLayout library = stack(LinearLayout.VERTICAL);
        library.setPadding(dp(16), dp(16), dp(16), dp(28));
        list.addView(library, MATCH_PARENT, WRAP_CONTENT);
        LinearLayout header = stack(LinearLayout.HORIZONTAL);
        header.addView(label("BVTech Arcade", 25, PAPER), weighted());
        header.addView(button("Exit", v -> finish()));
        library.addView(header, MATCH_PARENT, WRAP_CONTENT);
        TextView warning = label("Free skill games  ·  In a car, play only while parked.", 15, MINT);
        warning.setPadding(0, dp(6), 0, dp(14));
        library.addView(warning);

        HorizontalScrollView tabs = new HorizontalScrollView(this);
        LinearLayout row = stack(LinearLayout.HORIZONTAL);
        tabs.addView(row);
        library.addView(tabs, MATCH_PARENT, WRAP_CONTENT);
        for (int i = 0; i < FILTERS.length; i++) {
            final int index = i;
            Button tab = button(FILTERS[i], v -> {
                if (filter != index) { filter = index; scroll = 0; home(); }
            });
            if (filter == i) {
                tab.setSelected(true);
                style(tab, 0xff164657, MINT);
                tab.post(() -> tabs.scrollTo(Math.max(0, tab.getLeft() - dp(50)), 0));
            }
            row.addView(tab);
            ((LinearLayout.LayoutParams) tab.getLayoutParams()).setMarginEnd(dp(7));
        }

        List<Catalog.Game> games = new ArrayList<>();
        String recent = saves.getString("last", "");
        for (Catalog.Game game : Catalog.GAMES) {
            if (!Catalog.available(game, projected())) continue;
            if (filter == 0 || game.genre == filter || (filter == 4 && saved(game))) {
                if (game.slug.equals(recent)) games.add(0, game); else games.add(game);
            }
        }
        if (games.isEmpty()) {
            TextView empty = label("Open a game and tap the star to save it here.", 18, DIM);
            empty.setPadding(0, dp(24), 0, dp(24));
            library.addView(empty);
        }
        int cols = Math.max(1, Math.min(5, (getResources().getConfiguration().screenWidthDp - 24) / 215));
        for (int i = 0; i < games.size(); i += cols) {
            LinearLayout cards = stack(LinearLayout.HORIZONTAL);
            cards.setPadding(0, dp(10), 0, 0);
            for (int j = 0; j < cols; j++) {
                LinearLayout.LayoutParams item = weighted();
                if (j + 1 < cols) item.setMarginEnd(dp(10));
                if (i + j >= games.size()) { cards.addView(new View(this), item); continue; }
                Catalog.Game g = games.get(i + j);
                String tag = g == Catalog.LOCAL ? "Offline" : Catalog.GENRES[g.genre] + " · Online";
                if (recent.equals(g.slug)) tag = "Recent · " + tag;
                LinearLayout card = stack(LinearLayout.VERTICAL);
                style(card, 0xff121f40, g == Catalog.LOCAL ? 0xff347666 : 0xff273960);
                card.setPadding(dp(16), dp(12), dp(10), dp(12));
                card.setMinimumHeight(dp(94));
                card.addView(label(tag, 14, COLORS[g.genre]));
                TextView title = label((saved(g) ? "★ " : "") + g.title, 20, PAPER);
                title.setPadding(0, dp(4), 0, 0);
                card.addView(title);
                card.setFocusable(true);
                card.setContentDescription(g.title + ", " + tag + (saved(g) ? ", saved" : ""));
                card.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
                card.setOnClickListener(v -> open(g, false));
                cards.addView(card, item);
            }
            library.addView(cards, MATCH_PARENT, WRAP_CONTENT);
        }
        ScrollView current = list;
        current.post(() -> current.scrollTo(0, scroll));
    }

    private void updateStar(Button star, Catalog.Game game) {
        star.setText(saved(game) ? "★" : "☆");
        star.setTextColor(saved(game) ? 0xffffd384 : PAPER);
        star.setContentDescription((saved(game) ? "Remove from saved games, " : "Save game, ") + game.title);
    }

    private void open(Catalog.Game game, boolean restore) {
        if (!Catalog.available(game, projected())) { home(); return; }
        if (list != null) { scroll = list.getScrollY(); list = null; }
        closeWindow();
        selected = game;
        saves.edit().putString("active", game.slug).putString("last", game.slug).apply();
        root.removeAllViews();
        LinearLayout bar = stack(LinearLayout.HORIZONTAL);
        bar.setPadding(dp(7), dp(4), dp(7), dp(4));
        bar.addView(button("‹ Games", v -> home()));
        TextView title = label(game.title, 18, PAPER);
        title.setPadding(dp(10), 0, dp(6), 0);
        title.setSingleLine();
        title.setEllipsize(TextUtils.TruncateAt.END);
        bar.addView(title, weighted());
        Button star = button("", v -> {
            saves.edit().putBoolean("save_" + game.slug, !saved(game)).apply();
            updateStar((Button)v, game);
        });
        star.setTextSize(22);
        updateStar(star, game);
        bar.addView(star);
        root.addView(bar, MATCH_PARENT, WRAP_CONTENT);
        if (game == Catalog.LOCAL) {
            nativeGame();
        } else {
            window = new GameWindow(this, game, this::home);
            root.addView(window, fill());
            window.begin(restore);
        }
    }

    private void nativeGame() {
        puzzle = new Bloom(saves.getInt("stage", 1));
        puzzle.pending = saves.getInt("remaining", puzzle.pending) & Bloom.FULL;
        puzzle.moves = saves.getInt("moves", 0);
        marked = -1;
        boolean wide = getResources().getConfiguration().screenWidthDp >= 610;
        ScrollView pane = new ScrollView(this);
        pane.setFillViewport(true);
        root.addView(pane, fill());
        LinearLayout layout = stack(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setPadding(dp(8), dp(10), dp(8), dp(10));
        pane.addView(layout, MATCH_PARENT, WRAP_CONTENT);
        LinearLayout board = stack(LinearLayout.VERTICAL);
        int cell = dp(Math.max(52, Math.min(96,
            (wide ? Math.min(getResources().getConfiguration().screenWidthDp / 2,
                getResources().getConfiguration().screenHeightDp - 110)
                : getResources().getConfiguration().screenWidthDp - 24) / 4)));
        for (int r = 0; r < 4; r++) {
            LinearLayout row = stack(LinearLayout.HORIZONTAL);
            for (int k = 0; k < 4; k++) {
                int i = r * 4 + k;
                Button b = button("", v -> tap(i));
                b.setTextSize(23);
                b.setPadding(0,0,0,0);
                LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(cell - dp(6), cell - dp(6));
                size.setMargins(dp(3), dp(3), dp(3), dp(3));
                row.addView(b, size);
                tiles[i] = b;
            }
            board.addView(row);
        }
        layout.addView(board);
        LinearLayout guide = stack(LinearLayout.VERTICAL);
        guide.setPadding(dp(14), dp(12), dp(14), dp(12));
        status = label("", 20, MINT);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        guide.addView(status, MATCH_PARENT, WRAP_CONTENT);
        TextView rule = label("Light all 16 cells. A tap flips that cell and its neighbors above, below, left and right.", 16, PAPER);
        rule.setPadding(0,dp(9),0,dp(15));
        guide.addView(rule);
        LinearLayout tools = stack(LinearLayout.HORIZONTAL);
        tools.addView(button("Reset", v -> {
            marked = -1;
            puzzle = new Bloom(puzzle.stage);
            reflect();
        }), weighted());
        hint = button("", v -> {
            if (puzzle.lit() == Bloom.FULL) { puzzle = new Bloom(puzzle.stage + 1); marked = -1; }
            else marked = puzzle.hint();
            reflect();
        });
        LinearLayout.LayoutParams half = weighted();
        half.setMarginStart(dp(8));
        tools.addView(hint, half);
        guide.addView(tools, MATCH_PARENT, WRAP_CONTENT);
        if (wide) layout.addView(guide, weighted()); else layout.addView(guide, MATCH_PARENT, WRAP_CONTENT);
        reflect();
    }

    private void tap(int i) {
        puzzle.tap(i);
        marked = -1;
        reflect();
    }

    @SuppressLint("SetTextI18n")
    private void reflect() {
        int mask = puzzle.lit();
        boolean won = mask == Bloom.FULL;
        for (int i = 0; i < tiles.length; i++) {
            boolean on = (mask & (1 << i)) != 0;
            Button b = tiles[i];
            b.setText(i == marked ? "★" : on ? "✦" : "○");
            b.setTextColor(on ? INK : PAPER);
            b.setContentDescription("Row " + (1 + i / 4) + ", column " + (1 + i % 4)
                + (on ? ", lit" : ", dark") + (i == marked ? ", suggested move" : ""));
            style(b, on ? MINT : 0xff253962, i == marked ? 0xffffd567 : on ? 0xff3fb6aa : 0xff3d557f);
        }
        status.setText("Stage " + puzzle.stage + (won ? " complete" : " · " + Integer.bitCount(mask) + "/16 lit")
            + " · " + puzzle.moves + " moves" + (marked < 0 ? "" : "\nTry row " + (marked / 4 + 1) + ", column " + (marked % 4 + 1)));
        hint.setText(won ? "Next stage" : "Hint");
        saves.edit().putInt("stage", puzzle.stage).putInt("remaining", puzzle.pending)
            .putInt("moves", puzzle.moves).apply();
    }
}
