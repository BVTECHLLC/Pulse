package org.bvtech.arcade;

import android.annotation.SuppressLint;
import android.graphics.Bitmap;
import android.net.http.SslError;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayInputStream;
import java.util.Collections;

/** One allowlisted document per game session. This window never handles arbitrary browsing. */
// Programmatic only. Construction requires a reviewed game and an owner callback.
@SuppressLint("ViewConstructor")
final class GameWindow extends FrameLayout {
    private final ArcadeActivity host;
    private final Catalog.Game game;
    private final Runnable home;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private boolean background;
    private boolean showingCover;
    private View cover;
    private View progress;
    private final Runnable timeout = () -> problem("The game took too long to load. Check your connection.");

    GameWindow(ArcadeActivity activity, Catalog.Game game, Runnable home) {
        super(activity);
        this.host = activity;
        this.game = game;
        this.home = home;
        setBackgroundColor(0xff091128);
    }

    void begin(boolean restore) {
        if (restore) card("Play only while parked. Resume from your latest game save.", "Reopen", this::load);
        else load();
    }

    private void card(String text, String action, Runnable onClick) {
        if (cover != null) removeView(cover);
        if (progress != null) removeView(progress);
        LinearLayout panel = host.stack(LinearLayout.VERTICAL);
        panel.setBackgroundColor(0xff091128);
        panel.setGravity(Gravity.CENTER);
        panel.setPadding(host.dp(18),0,host.dp(18),0);
        TextView description = host.label(text, 17, 0xffd5e4ff);
        description.setGravity(Gravity.CENTER);
        description.setPadding(0, host.dp(8), 0, host.dp(15));
        description.setAccessibilityLiveRegion(ACCESSIBILITY_LIVE_REGION_POLITE);
        panel.addView(description);
        Button play = host.button(action, v -> onClick.run());
        panel.addView(play);
        cover = panel;
        showingCover = true;
        addView(panel, LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT);
        play.requestFocus();
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    private void load() {
        dispose();
        background = false;
        showingCover = false;
        if (WebView.getCurrentWebViewPackage() == null) {
            card("Update Android System WebView to play online. Circuit Bloom works offline.", "Games", home);
            return;
        }
        WebView next;
        try {
            next = new WebView(host);
        } catch (RuntimeException unavailable) {
            card("WebView is unavailable. Circuit Bloom works offline.", "Games", home);
            return;
        }
        web = next;
        next.setBackgroundColor(0xff091128);
        next.setSaveEnabled(false);
        next.setImportantForAutofill(IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        next.setContentDescription(game.title);
        WebSettings s = next.getSettings();
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(true);
        s.setGeolocationEnabled(false);
        s.setSafeBrowsingEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setDomStorageEnabled(true);
        // The reviewed first-party games use canvas, JavaScript and local high scores.
        // There is no JavaScript interface, client-supplied URL or script injection.
        s.setJavaScriptEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(next, false);
        next.setDownloadListener((a,b,c,d,e) -> blocked());
        next.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
            @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, Message result) {
                blocked();
                return false;
            }
        });
        next.setWebViewClient(new Guard());
        progress = new ProgressBar(host);
        addView(next, LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT);
        addView(progress, new LayoutParams(host.dp(52),host.dp(52), Gravity.CENTER));
        handler.postDelayed(timeout, 25000);
        next.loadUrl(game.url);
    }

    private void blocked() {
        if (!background) Toast.makeText(host, "Choose another game from Games.", Toast.LENGTH_SHORT).show();
    }

    void pause() {
        background = true;
        handler.removeCallbacks(timeout);
        if (web == null || showingCover) return;
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MUTE_AUDIO)) {
            WebViewCompat.setAudioMuted(web, true);
            web.onPause();
            web.setVisibility(GONE);
            card("Paused. Continue only while parked.", "Continue", this::resume);
        } else {
            // A provider that cannot enforce audio muting must relinquish the player.
            dispose();
            card("Game closed for safety. Reopen while parked.", "Reopen", this::load);
        }
    }

    private void resume() {
        if (web == null) return;
        background = false;
        showingCover = false;
        removeView(cover);
        cover = null;
        web.setVisibility(VISIBLE);
        web.onResume();
        if (WebViewFeature.isFeatureSupported(WebViewFeature.MUTE_AUDIO)) WebViewCompat.setAudioMuted(web, false);
        if (web.getProgress() < 100) handler.postDelayed(timeout, 25000);
        web.requestFocus();
    }

    private void problem(String reason) {
        if (web == null) return;
        dispose();
        card(reason + " You can also play Circuit Bloom offline.", "Retry", this::load);
    }

    void dispose() {
        handler.removeCallbacksAndMessages(null);
        WebView previous = web;
        web = null;
        removeAllViews();
        cover = progress = null;
        if (previous != null) previous.destroy();
    }

    private final class Guard extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
            if (v != web || !request.isForMainFrame()) return true;
            String url = request.getUrl().toString();
            if (request.getMethod().equals("GET") && Catalog.page(game, url)) return false;
            if (request.hasGesture() && (url.startsWith(Catalog.SITE + "/arcade/")
                || url.startsWith("https://arcade.bvtech.org/"))) {
                handler.post(home);
            } else blocked();
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            String method = request.getMethod();
            boolean allowed = request.isForMainFrame()
                ? method.equals("GET") && Catalog.page(game, url)
                : Catalog.resource(game, url, method);
            if (allowed) return null;
            return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public void onPageStarted(WebView v, String url, Bitmap favicon) {
            if (v != web || Catalog.page(game, url)) return;
            v.stopLoading();
            problem("Navigation outside the game was blocked.");
        }

        @Override public void onPageFinished(WebView v, String url) {
            if (v != web || !Catalog.page(game, url)) return;
            handler.removeCallbacks(timeout);
            if (progress != null) removeView(progress);
        }

        @Override public void onReceivedSslError(WebView v, SslErrorHandler ssl, SslError error) {
            ssl.cancel();
            if (v == web) problem("Could not verify the secure connection.");
        }

        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError error) {
            if (v == web && r.isForMainFrame()) problem("The game is unavailable.");
        }

        @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse response) {
            if (v == web && r.isForMainFrame()) problem("The server could not open this game.");
        }

        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
            if (v == web) problem("The game renderer stopped.");
            return true;
        }
    }
}
