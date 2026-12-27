package autos.riic.lite;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewStub;
import android.view.ViewTreeObserver;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final Uri ORIGIN = Uri.parse("https://riic.autos");
    // The site waits for its session check before deciding whether to open sign-in.
    private static final String START = ORIGIN + "/?auth=signin";
    private static final String OFFLINE_GUIDE = "file:///android_asset/offline-guide.html";
    private static final String GAME_PREF = "last_workspace";
    private static final String END_HOME = EndfieldRoutes.ORIGIN + "/";
    private String terminal = START;
    private final WorkspaceReturn previous = new WorkspaceReturn();
    private boolean resetFailedHistory;
    private boolean choosingGame;
    private WebView web;
    private DeviceState device;
    private boolean rendererRestarted, retryEligible, retried;
    private final Runnable reconnect = () -> {
        if (!retryEligible || retried || !this.failed || !this.resumed || this.guide != null ||
                this.connectionHelp != null || this.updates.hasPrompt() || !device.connected() ||
                isFinishing() || isDestroyed()) return;
        retried = true;
        startTerminal();
    };

    private View cover;
    private boolean coverDark, pageDark;
    private ProgressBar progress;
    private TextView percentage;
    private AlertDialog connectionHelp, unsavedDraft;
    private boolean checkingEndfieldBack;
    private WebView guide;
    private Documents files;
    private MobileUpdates updates;
    private UsageReporting usage;
    private OfflineIcons offlineIcons;
    private boolean resumed, pageReady;
    // The browser, packaged interface and cached update all
    // report readiness on the main thread before the first navigation.
    private int startupPending;
    private int navigation;
    private boolean checkedThisLaunch;
    private WebMessagePort port;
    private String exportScript, workspaceProbe;
    private int mountingPage = -1;
    private String mobileScript;
    private String version;
    private boolean keyboardOpen;
    private static final String ENDFIELD = "window[Symbol.for('riic.endfield.ui')]";
    private static final String MOBILE = "window[Symbol.for('riic.mobile.ui')]";
    private boolean failed, openingWorkspace;
    private final Runnable timeout = () -> showError(endfield(terminal) ? R.string.failed_endfield : openingWorkspace ?
            R.string.failed_workspace : R.string.failed_timeout);

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String last = getPreferences(MODE_PRIVATE).getString(GAME_PREF, "");
        choosingGame = last.isEmpty();
        if ("endfield".equals(last)) terminal = END_HOME;
        if (state != null) {
            choosingGame = state.getBoolean("chooseGame", choosingGame);
            String saved = state.getString("endfieldPage");
            if (endfield(saved)) terminal = EndfieldAssets.resumeUrl(saved);
        }
        setContentView(R.layout.main);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            View root = findViewById(R.id.root);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                onKeyboard(insets.isVisible(WindowInsets.Type.ime()));
                return WindowInsets.CONSUMED;
            });
            root.requestApplyInsets();
        } else {
            View root = findViewById(R.id.root);
            root.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
                android.graphics.Rect visible = new android.graphics.Rect();
                root.getWindowVisibleDisplayFrame(visible);
                onKeyboard(root.getRootView().getHeight() - visible.bottom >
                        120 * getResources().getDisplayMetrics().density);
            });
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        cover = findViewById(R.id.cover);
        cover.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> fitCover(r - l, b - t));
        TextView title = findViewById(R.id.cover_title);
        View marker = findViewById(R.id.cover_marker);
        title.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            // Keep the accent next to the text when a large font wraps the centered title.
            android.text.Layout lines = title.getLayout();
            if (lines == null) return;
            float start = lines.getLineLeft(0);
            for (int i = 1; i < lines.getLineCount(); i++) start = Math.min(start, lines.getLineLeft(i));
            marker.setTranslationX(start);
            marker.setScaleY(lines.getLineCount() > 1 ? 2f : 1f);
        });
        progress = findViewById(R.id.progress);
        percentage = findViewById(R.id.percentage);
        setLoadingProgress(0);
        findViewById(R.id.retry).setOnClickListener(v -> {
            retried = false;
            if (mobileScript != null) startTerminal();
            else prepareAssets(1);
        });
        findViewById(R.id.game_endfield).setOnClickListener(v -> chooseGame(END_HOME));
        findViewById(R.id.game_arknights).setOnClickListener(v -> chooseGame(START));
        findViewById(R.id.change_game).setOnClickListener(v -> {
            if (!failed || returnFromFailedSwitch()) return;
            // No previous page on a cold start. Open the other game directly
            // and don't let Back bring the user into an error loop.
            resetFailedHistory = true;
            terminal = endfield(terminal) ? START : END_HOME;
            retried = false;
            startTerminal();
        });
        findViewById(R.id.browser).setOnClickListener(v ->
                openOutside(Uri.parse(WorkspaceReturn.browserTarget(terminal))));
        findViewById(R.id.guide_open).setOnClickListener(v -> openGuide());
        findViewById(R.id.connection_help).setOnClickListener(v -> showConnectionHelp(null));
        files = new Documents(this);
        files.restoreState(state);
        coverDark = !getResources().getBoolean(R.bool.light_bars);
        applyBarTheme(coverDark);
        String appVersion = "";
        try {
            appVersion = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            Toast.makeText(this, R.string.save_error, Toast.LENGTH_LONG).show();
        }
        version = org.json.JSONObject.quote(appVersion);
        usage = new UsageReporting(this, appVersion);
        updates = new MobileUpdates(this);
        updates.restoreState(state);
        offlineIcons = new OfflineIcons(this);
        device = new DeviceState(this);
        prepareAssets(3);
        // Do not make first navigation wait for the optional icon index.
        offlineIcons.prepare(() -> {
            reflectOfflineIcons();
            if (pageReady && resumed) askOfflineIconsSoon();
        });
        updates.prepare(this::prepared);

        // Submit the first progress frame before loading the system WebView.
        cover.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override public boolean onPreDraw() {
                cover.getViewTreeObserver().removeOnPreDrawListener(this);
                cover.post(MainActivity.this::prepareBrowser);
                return true;
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void prepareBrowser() {
        if (isDestroyed() || isFinishing()) return;
        web = (WebView) ((ViewStub) findViewById(R.id.web_slot)).inflate();
        configureBrowser();
        prepared();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureBrowser() {
        web.setBackgroundColor(getColor(coverDark ? R.color.paper_dark : R.color.paper_light));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUseWideViewPort(true);
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new TerminalClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                if (!failed && cover.getVisibility() == View.VISIBLE && value > progress.getProgress()) {
                    // Reserve completion for the mounted phone UI, not the initial HTML.
                    setLoadingProgress(Math.min(99, value));
                }
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                boolean importSetup = endfield(view.getUrl()) && pageReady &&
                        params.getMode() == FileChooserParams.MODE_OPEN && !params.isCaptureEnabled() &&
                        EndfieldRoutes.permitsImport(Uri.parse(view.getUrl()).getEncodedPath(), params.getAcceptTypes());
                if (view == web && (trusted(view.getUrl()) || importSetup) && !failed) files.pick(callback, params);
                else callback.onReceiveValue(null);
                return true;
            }
        });
        web.setDownloadListener((url, agent, header, type, length) -> {
            Uri uri = Uri.parse(url);
            if ("https".equals(uri.getScheme())) openOutside(uri);
            else Toast.makeText(this, R.string.save_error, Toast.LENGTH_LONG).show();
        });
    }

    private void prepareAssets(int pending) {
        startupPending = pending;
        failed = false;
        showCover(false);
        new Thread(this::readInterface, "riic-interface").start();
    }

    private void prepared() {
        if (isDestroyed() || isFinishing()) return;
        if (--startupPending != 0) return;
        if (mobileScript == null) showError(R.string.failed_assets);
        else if (choosingGame) showGameChoices();
        else startTerminal();
    }

    private void readInterface() {
        try {
            String exports = asset("export.js");
            String probe = asset("workspace-ready.js");
            String phone = "(" + asset("mobile.js") + ")(" +
                    org.json.JSONObject.quote(asset("mobile.css")) + ",";
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                exportScript = exports;
                workspaceProbe = probe;
                mobileScript = phone;
                prepared();
            });
        } catch (IOException e) {
            runOnUiThread(this::prepared);
        }
    }

    private String asset(String name) throws IOException {
        try (InputStream input = getAssets().open(name)) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream(input.available());
            byte[] buf = new byte[16384];
            for (int n; (n = input.read(buf)) != -1;) bytes.write(buf, 0, n);
            return bytes.toString(StandardCharsets.UTF_8.name());
        }
    }

    // API 30+ draws the padded root behind both system bars. Keep those insets
    // for the cutout, gesture area and keyboard, changing only the surface.
    @SuppressWarnings("deprecation")
    private void applyBarTheme(boolean dark) {
        pageDark = dark;
        int paper = getColor(dark ? R.color.paper_dark : R.color.paper_light);
        findViewById(R.id.root).setBackgroundColor(paper);
        if (web != null) web.setBackgroundColor(paper);
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= 29) {
            window.setNavigationBarContrastEnforced(false);
            window.setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT < 35) {
            int bar = Build.VERSION.SDK_INT >= 30 ? Color.TRANSPARENT : paper;
            window.setStatusBarColor(bar);
            window.setNavigationBarColor(bar);
            if (Build.VERSION.SDK_INT >= 28) window.setNavigationBarDividerColor(Color.TRANSPARENT);
        }
        WindowInsetsController controller = Build.VERSION.SDK_INT >= 30 ? window.getInsetsController() : null;
        if (controller != null) {
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            controller.setSystemBarsAppearance(dark ? 0 : mask, mask);
        } else {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            int mask = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility(dark ? flags & ~mask : flags | mask);
        }
    }

    private void onKeyboard(boolean visible) {
        if (visible == keyboardOpen) return;
        keyboardOpen = visible;
        if (web != null && !isDestroyed() && workspace(web.getUrl())) {
            String ui = endfield(web.getUrl()) ? ENDFIELD : MOBILE;
            web.evaluateJavascript(ui + "?.keyboard?.(" + visible + ")", null);
        }
    }

    // The site's selected theme can differ from the Android system theme.
    // Resolve the panel and its action colors from the same palette.
    AlertDialog.Builder newPrompt() {
        return new AlertDialog.Builder(this, pageDark ? R.style.PromptDark : R.style.PromptLight);
    }

    private void showConnectionHelp(Bundle state) {
        if (connectionHelp != null || isFinishing()) return;
        connectionHelp = newPrompt().setTitle(R.string.connection_help)
                .setMessage(R.string.connection_steps)
                .setPositiveButton(android.R.string.ok, null)
                .setOnDismissListener(dialog -> {
                    if (connectionHelp == dialog) {
                        connectionHelp = null;
                        networkChanged();
                    }
                })
                .show();
        if (state != null) connectionHelp.onRestoreInstanceState(state);
    }

    // uiMode is handled in place. Only the cover and local reader follow Android
    // directly. The live workbench may have an explicit light or dark preference.
    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        boolean dark = !getResources().getBoolean(R.bool.light_bars);
        if (coverDark == dark || cover == null) return;
        coverDark = dark;
        int paper = getColor(R.color.plate);
        int ink = getColor(R.color.ink);
        cover.setBackgroundColor(paper);
        for (int id : new int[]{R.id.cover_title, R.id.percentage, R.id.browser, R.id.guide_open, R.id.change_game, R.id.game_arknights}) {
            ((TextView) findViewById(id)).setTextColor(ink);
        }
        for (int id : new int[]{R.id.message, R.id.failure, R.id.connection_help, R.id.game_hint}) {
            ((TextView) findViewById(id)).setTextColor(getColor(R.color.muted));
        }
        TextView retry = findViewById(R.id.retry);
        retry.setTextColor(paper);
        retry.setBackgroundTintList(ColorStateList.valueOf(ink));
        progress.setProgressBackgroundTintList(ColorStateList.valueOf(getColor(R.color.track)));
        if (pageReady || cover.getVisibility() != View.VISIBLE) return;
        applyBarTheme(dark);
        if (guide != null) {
            ((View) guide.getParent()).setBackgroundColor(paper);
            ((TextView) findViewById(R.id.guide_close)).setTextColor(ink);
            guide.setBackgroundColor(paper);
            if (OFFLINE_GUIDE.equals(guide.getUrl())) guide.evaluateJavascript(guideTheme(), null);
        }
        if (connectionHelp != null && connectionHelp.isShowing()) {
            Bundle state = connectionHelp.onSaveInstanceState();
            connectionHelp.dismiss();
            connectionHelp = null;
            showConnectionHelp(state);
        }
    }

    private String guideTheme() {
        return "document.documentElement.classList.toggle('dark'," + coverDark + ");";
    }

    // Rotation is handled in-place to preserve the site and any open draft.
    // In a short window keep the actions beside the brand instead of below it.
    private void fitCover(int width, int height) {
        float density = getResources().getDisplayMetrics().density;
        boolean wide = width >= 548 * density && height < 440 * density;
        LinearLayout help = findViewById(R.id.cover_help);
        boolean stackHelp = getResources().getConfiguration().fontScale >= 1.2f ||
                (wide ? width / 2f : width) < 350 * density;
        int orientation = stackHelp ? LinearLayout.VERTICAL : LinearLayout.HORIZONTAL;
        if (help.getOrientation() != orientation) help.setOrientation(orientation);
        LinearLayout content = findViewById(R.id.cover_content);
        if (wide == (content.getOrientation() == LinearLayout.HORIZONTAL)) return;
        content.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        int pad = Math.round((wide ? 12 : 24) * density);
        content.setPadding(pad, pad, pad, pad);
        for (int id : new int[]{R.id.identity, R.id.loading_panel, R.id.actions, R.id.game_choices}) {
            View child = findViewById(id);
            LinearLayout.LayoutParams params = (LinearLayout.LayoutParams) child.getLayoutParams();
            if (id != R.id.loading_panel) {
                params.width = wide ? 0 : LinearLayout.LayoutParams.MATCH_PARENT;
                params.weight = wide ? 1f : 0f;
            }
            if (id != R.id.identity) {
                params.topMargin = wide ? 0 : Math.round((id == R.id.loading_panel ? 22 : 20) * density);
                params.setMarginStart(wide ? pad : 0);
            }
            child.setLayoutParams(params);
        }
    }

    private void setLoadingProgress(int value) {
        progress.setProgress(value);
        percentage.setText(value + "%");
    }

    private void showCover(boolean error) {
        cover.animate().cancel();
        cover.setAlpha(1f);
        cover.setVisibility(View.VISIBLE);
        cover.scrollTo(0, 0);
        if (web != null) web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        findViewById(R.id.game_choices).setVisibility(View.GONE);
        findViewById(R.id.loading_panel).setVisibility(error ? View.GONE : View.VISIBLE);
        findViewById(R.id.actions).setVisibility(error ? View.VISIBLE : View.GONE);
    }

    private void showGameChoices() {
        choosingGame = true;
        retryEligible = false;
        cover.removeCallbacks(reconnect);
        showCover(false);
        findViewById(R.id.loading_panel).setVisibility(View.GONE);
        findViewById(R.id.game_choices).setVisibility(View.VISIBLE);
    }

    private void chooseGame(String url) {
        if (!choosingGame) return;
        choosingGame = false;
        terminal = url;
        retried = false;
        if (mobileScript == null) prepareAssets(1);
        else startTerminal();
    }

    private boolean returnFromFailedSwitch() {
        if (!failed || web == null) return false;
        String destination = previous.fallback(endfield(terminal));
        if (destination == null) return false;
        WebBackForwardList history = web.copyBackForwardList();
        int current = history.getCurrentIndex();
        for (int i = current - 1; i >= 0; --i) {
            WebHistoryItem item = history.getItemAtIndex(i);
            if (item != null && previous.matches(item.getUrl()) &&
                    previous.matches(item.getOriginalUrl()) && web.canGoBackOrForward(i - current)) {
                terminal = destination;
                loadTerminal(i - current);
                return true;
            }
        }
        // No replayable entry (e.g. a non-public search parameter). Reload
        // only a sanitized path, then remove the failed branch from history.
        terminal = destination;
        resetFailedHistory = true;
        startTerminal();
        return true;
    }

    private void startTerminal() {
        loadTerminal(0);
    }

    private void loadTerminal(int historyOffset) {
        choosingGame = false;
        retryEligible = false;
        cover.removeCallbacks(reconnect);
        closeGuide();
        navigation++;
        pageReady = false;
        openingWorkspace = false;
        usage.foreground(false);
        offlineIcons.foreground(false);
        failed = false;
        showCover(false);
        setLoadingProgress(0);
        progress.setContentDescription(getString(R.string.loading));
        ((TextView) findViewById(R.id.message)).setText(endfield(terminal) ? R.string.loading_endfield :
                retried ? R.string.retry_read : R.string.loading);
        web.removeCallbacks(timeout);
        if (historyOffset == 0 && trusted(terminal) && web.getUrl() == null && device.offline()) {
            showError(R.string.failed_offline);
            return;
        }
        web.postDelayed(timeout, 30000);
        if (historyOffset < 0) web.goBackOrForward(historyOffset);
        else web.loadUrl(terminal);
    }

    private void showError(int message, Object... arguments) {
        if (failed || isDestroyed()) return;
        failed = true;
        pageReady = false;
        usage.foreground(false);
        offlineIcons.foreground(false);
        web.removeCallbacks(timeout);
        web.stopLoading();
        applyBarTheme(coverDark);
        ((TextView) findViewById(R.id.failure)).setText(getString(message, arguments));
        TextView change = findViewById(R.id.change_game);
        String fallback = previous.fallback(endfield(terminal));
        change.setText(fallback == null ? (endfield(terminal) ? R.string.open_arknights : R.string.open_endfield_offline) :
                endfield(fallback) ? R.string.back_endfield : R.string.back_arknights);
        change.setVisibility(mobileScript == null ? View.GONE : View.VISIBLE);
        findViewById(R.id.guide_open).setVisibility(mobileScript == null ? View.GONE : View.VISIBLE);
        showCover(true);
        retryEligible = !retried && !updates.applying() && (message == R.string.failed_timeout ||
                message == R.string.failed_network || message == R.string.failed_service || message == R.string.failed_offline);
        if (retryEligible) cover.postDelayed(reconnect, 3500);
        updates.pageUnavailable();
        // The native updater can still work while the workspace backend is unavailable.
        if (startupPending == 0) checkForUpdatesOnce();
        updates.showOffer();
    }

    boolean canPresentUpdate() {
        return !choosingGame && (pageReady || failed) && guide == null &&
                connectionHelp == null && unsavedDraft == null && !checkingEndfieldBack &&
                !isDestroyed() && !isFinishing();
    }

    boolean onEndfield() {
        return web != null && endfield(web.getUrl());
    }

    // Check the live draft after the user accepts the native dialog. A check
    // made before the network request could miss a newer edit or a full disk.
    void confirmUpdateSwitch(Runnable apply) {
        final String url = web.getUrl();
        final int page = navigation;
        if (!pageReady || !endfield(url)) {
            reportCheck(null, R.string.update_screen_changed);
            return;
        }
        web.evaluateJavascript(ENDFIELD + "?.canApplyUpdate?.()", allowed -> {
            if (!sameEndfieldPage(page, url) || !resumed || !canPresentUpdate()) {
                checkToast(getString(R.string.update_screen_changed));
            } else if (!"true".equals(allowed)) {
                reportCheck(null, R.string.update_unsaved);
            } else if (offline()) {
                // A prompt can outlive the connection used for the check.
                reportCheck(null, R.string.update_no_network);
            } else {
                apply.run();
            }
        });
    }

    void reloadInterface() {
        // The confirmation for a UI-only update explains this explicit switch.
        if (updates.applying() && onEndfield()) terminal = START;
        navigation++;
        if (failed || !trusted(web.getUrl())) startTerminal();
        else {
            web.removeCallbacks(timeout);
            web.postDelayed(timeout, 30000);
            web.reload();
        }
    }

    private void checkForUpdatesOnce() {
        if (!checkedThisLaunch && !updates.testing()) {
            checkedThisLaunch = true;
            updates.check(false);
        }
    }

    private void waitForWorkspace(int page) {
        if (isDestroyed() || failed || page != navigation || !trusted(web.getUrl())) return;
        if (!updates.testing()) { installInterface(); return; }
        // Neither a slow website nor its network error is evidence against a
        // signed interface. Start its own watchdog only after site hydration.
        web.evaluateJavascript(workspaceProbe, ready -> {
            if (isDestroyed() || failed || page != navigation || !trusted(web.getUrl())) return;
            if ("true".equals(ready)) {
                web.removeCallbacks(timeout);
                updates.workspaceReady();
                installInterface();
            } else {
                web.postDelayed(() -> waitForWorkspace(page), 250);
            }
        });
    }

    private void installInterface() {
        UiBundle ui = updates.selected();
        String script = ui == null ? mobileScript :
                "(" + ui.js + ")(" + org.json.JSONObject.quote(ui.css) + ",";
        String uiVersion = ui == null ? version : org.json.JSONObject.quote(ui.versionName);
        if (script == null) { showError(R.string.failed_assets); return; }
        web.evaluateJavascript(textLayout(web, false) + script + keyboardOpen + "," + version + "," + uiVersion + ",'" +
                usage.status() + "','" + offlineIcons.status() + "',false," + Documents.supportsAlbum() + "," + device.wifi() +
                ",'" + updates.preferredSource() + "')", null);
        checkInterface(navigation, uiVersion, updates.testing() ? 24 : 60);
    }

    // The page can finish loading before its workbench is hydrated. Verify
    // that the new version actually mounted, not just that evaluation started.
    private void checkInterface(int page, String expected, int remaining) {
        if (isDestroyed() || failed || page != navigation || !trusted(web.getUrl())) return;
        web.evaluateJavascript(MOBILE + "?.uiVersion === " + expected +
                " && !!document.getElementById('rm-nav')", ready -> {
            if (isDestroyed() || failed || page != navigation || !trusted(web.getUrl())) return;
            if ("true".equals(ready)) {
                if (updates.testing()) updates.trialFinished(true);
                interfaceReady();
            } else if (remaining == 0) {
                if (updates.testing()) updates.trialFinished(false);
                else showError(R.string.failed_workspace);
            } else web.postDelayed(() -> checkInterface(page, expected, remaining - 1), 500);
        });
    }

    // Keep WebView's system zoom. Both games adapt the density of controls.
    private String textLayout(WebView view, boolean endfield) {
        int zoom = Math.max(view.getSettings().getTextZoom(),
                Math.round(getResources().getConfiguration().fontScale * 100));
        if (zoom < 125) return "";
        return "document.documentElement.dataset." + (endfield ? "efText" : "rmText") +
                "='" + (zoom >= 170 ? "extra" : "large") + "';";
    }

    private void checkEndfield(int page, int remaining) {
        if (failed || isDestroyed() || page != navigation || !endfield(web.getUrl())) return;
        web.evaluateJavascript(textLayout(web, true) + "document.body?.dataset.appHydrated === 'true' && " +
                "!!document.querySelector('#rm-ef-nav, #rm-ef-recovery, #rm-ef-conflict')",
                ready -> {
                    if (failed || isDestroyed() || page != navigation || !endfield(web.getUrl())) return;
                    if ("true".equals(ready)) interfaceReady();
                    else if (remaining == 0) showError(R.string.failed_endfield);
                    else web.postDelayed(() -> checkEndfield(page, remaining - 1), 160);
                });
    }

    private void interfaceReady() {
        web.removeCallbacks(timeout);
        pageReady = true;
        boolean ef = endfield(web.getUrl());
        if (resetFailedHistory) {
            web.clearHistory();
            resetFailedHistory = false;
        }
        previous.mounted(ef ? EndfieldAssets.resumeUrl(web.getUrl()) : WorkspaceReturn.ARK_MINE);
        getPreferences(MODE_PRIVATE).edit().putString(GAME_PREF, ef ? "endfield" : "arknights").apply();
        reflectOfflineIcons();
        retried = false;
        retryEligible = false;
        networkChanged();
        usage.foreground(resumed && !ef);
        offlineIcons.foreground(resumed && !ef);
        if (cover.getVisibility() == View.VISIBLE) {
            setLoadingProgress(100);
            int page = navigation;
            Runnable reveal = () -> {
                if (isDestroyed() || failed || page != navigation) return;
                cover.setVisibility(View.GONE);
                web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
            };
            if (android.animation.ValueAnimator.areAnimatorsEnabled()) {
                cover.animate().alpha(0f).setStartDelay(90).setDuration(160).withEndAction(reveal).start();
            } else {
                reveal.run();
            }
        }
        attachExports(ef);
        if (ef) web.evaluateJavascript(ENDFIELD + "?.updates?.('" + updates.preferredSource() + "')", null);
        checkForUpdatesOnce();
        updates.showOffer();
        if (!ef) askOfflineIconsSoon();
    }

    static boolean isTrustedUri(Uri uri) {
        if (uri == null) return false;
        String authority = uri.getEncodedAuthority();
        return "https".equals(uri.getScheme()) &&
                ("riic.autos".equalsIgnoreCase(authority) || "riic.autos:443".equalsIgnoreCase(authority));
    }

    private static boolean trusted(String url) {
        return url != null && isTrustedUri(Uri.parse(url));
    }

    private static boolean endfield(String url) {
        return EndfieldAssets.page(url);
    }

    private static boolean workspace(String url) {
        return trusted(url) || endfield(url);
    }

    void openOutside(Uri uri) {
        if (!"https".equals(uri.getScheme()) && !"skland".equals(uri.getScheme())) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(this, R.string.unavailable, Toast.LENGTH_SHORT).show();
        }
    }

    private void disconnect() {
        if (port != null) port.close();
        port = null;
    }

    private boolean sameDocument(int page, boolean ef) {
        return !isDestroyed() && !failed && pageReady && page == navigation && web != null
                && (ef ? endfield(web.getUrl()) : trusted(web.getUrl()));
    }

    private void attachExports(boolean ef) {
        int page = navigation;
        if (exportScript == null) return;
        web.evaluateJavascript(exportScript, result -> {
            if (!"true".equals(result) || !sameDocument(page, ef)) return;
            disconnect();
            WebMessagePort[] pair = web.createWebMessageChannel();
            port = pair[0];
            port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort from, WebMessage message) {
                    if (from != port || !sameDocument(page, ef)) return;
                    String data = message.getData();
                    if ("riic:theme:dark".equals(data)) applyBarTheme(true);
                    else if ("riic:theme:light".equals(data)) applyBarTheme(false);
                    else if (!ef || EndfieldRoutes.permitsExport(data)) files.offer(data);
                }
            });
            web.postWebMessage(new WebMessage("riic:export", new WebMessagePort[]{pair[1]}), ef ? EndfieldAssets.ORIGIN : ORIGIN);
        });
    }

    // Guide screenshots are bundled even if the optional game icons are off.
    // Never pass a request URL or a decoded user path to AssetManager.
    private WebResourceResponse guideImage(WebResourceRequest request) {
        Uri uri = request.getUrl();
        String path = uri.getEncodedPath();
        String prefix = "/.riic-mobile/guide/";
        if (path == null || !path.startsWith(prefix) || !isTrustedUri(uri) ||
                !"GET".equals(request.getMethod()) || uri.getEncodedQuery() != null) return null;
        String file = path.substring(prefix.length());
        if (!file.matches("[a-z][a-z0-9-]{0,39}\\.png")) return null;
        try {
            // Keep the trusted .png endpoint for old signed interfaces. Only
            // the on-disk representation changed, never accept a free path.
            String asset = "guide/" + file.substring(0, file.length() - 4) + ".webp";
            return new WebResourceResponse("image/webp", null, 200, "OK",
                    java.util.Collections.singletonMap("Cache-Control", "no-store"),
                    getAssets().open(asset));
        } catch (IOException unavailable) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    null, new ByteArrayInputStream(new byte[0]));
        }
    }

    void networkChanged() {
        if (isDestroyed() || isFinishing()) return;
        if (resumed && checkedThisLaunch && updates.waitingForNetwork() && device.connected()) updates.check(false);
        scheduleReconnect();
        if (pageReady && !failed && web != null && trusted(web.getUrl()))
            web.evaluateJavascript(MOBILE + "?.network?.(" + device.wifi() + ")", null);
    }

    private void scheduleReconnect() {
        if (!retryEligible || !failed || !resumed || !device.connected() || isFinishing() || isDestroyed()) return;
        cover.removeCallbacks(reconnect);
        cover.postDelayed(reconnect, 1200);
    }

    boolean offline() { return device.offline(); }

    void cacheCleared() {
        if (pageReady && !failed && web != null && trusted(web.getUrl())) {
            web.clearCache(true);
            web.evaluateJavascript(MOBILE + "?.clearIconHistory?.()", null);
            Toast.makeText(this, R.string.cache_cleared, Toast.LENGTH_SHORT).show();
        }
    }

    private String translated(int id, java.util.Locale locale) {
        Configuration config = new Configuration(getResources().getConfiguration());
        config.setLocale(locale);
        return createConfigurationContext(config).getString(id);
    }

    private void checkToast(String status) {
        if (resumed && !isFinishing() && !isDestroyed()) {
            Toast.makeText(this, status, Toast.LENGTH_SHORT).show();
        }
    }

    void reportCheck(UpdateClient.Check result, int message) {
        String status = getString(message);
        if (!pageReady || failed || web == null || !workspace(web.getUrl())) {
            checkToast(status);
            return;
        }
        // Website language can differ from Android. Older signed interfaces
        // continue to receive the system text in the original first parameter.
        org.json.JSONArray languages = new org.json.JSONArray()
                .put(translated(message, java.util.Locale.SIMPLIFIED_CHINESE))
                .put(translated(message, java.util.Locale.TRADITIONAL_CHINESE))
                .put(translated(message, java.util.Locale.ENGLISH));
        String source = result == null || result.source == null ? "" : result.source.name();
        String latest = result == null || result.latest == null ? "" : result.latest;
        web.evaluateJavascript((onEndfield() ? ENDFIELD : MOBILE) + "?.updateResult?.(" + org.json.JSONObject.quote(status) + "," +
                org.json.JSONObject.quote(latest) + "," + org.json.JSONObject.quote(source) + "," + languages + ")",
                shown -> { if (!"true".equals(shown)) checkToast(status); });
    }

    private final class TerminalClient extends WebViewClient {
        @Override public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
            if (view != web || isDestroyed()) return true;
            navigation++;
            pageReady = false;
            disconnect();
            view.removeCallbacks(timeout);
            android.view.ViewGroup parent = (android.view.ViewGroup) view.getParent();
            parent.removeView(view);
            view.destroy();
            web = (WebView) getLayoutInflater().inflate(R.layout.terminal, parent, false);
            parent.addView(web, 0);
            configureBrowser();
            if (choosingGame) {
                showGameChoices();
                return true;
            }
            if (updates.verifyingMount()) {
                // A renderer crash after injection is a failed trial, including
                // a cached UI. Do not relaunch that UI on the recovery page.
                updates.trialFinished(false);
                return true;
            }
            updates.pageUnavailable();
            if (rendererRestarted || guide != null || !resumed) {
                failed = false;
                showError(R.string.render_failed);
            } else {
                rendererRestarted = true;
                Toast.makeText(MainActivity.this, R.string.render_restart, Toast.LENGTH_LONG).show();
                startTerminal();
            }
            return true;
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            if (UsageReporting.SETTINGS.equals(req.getUrl().toString())) {
                if (req.isForMainFrame() && req.hasGesture() && !failed && trusted(view.getUrl())) {
                    usage.show(MainActivity.this::reflectUsage);
                }
                return true;
            }
            if (OfflineIcons.SETTINGS.equals(req.getUrl().toString())) {
                if (req.isForMainFrame() && req.hasGesture() && !failed && trusted(view.getUrl())) {
                    offlineIcons.show(MainActivity.this::reflectOfflineIcons);
                }
                return true;
            }
            String action = req.getUrl().toString();
            if (MobileUpdates.CHECK.equals(action) || (MobileUpdates.CHECK + "/github").equals(action)
                    || (MobileUpdates.CHECK + "/site").equals(action) || DeviceState.CACHE.equals(action)) {
                boolean checkOnly = !DeviceState.CACHE.equals(action) && endfield(view.getUrl()) &&
                        "/mobile".equals(Uri.parse(view.getUrl()).getEncodedPath());
                if (view == web && pageReady && req.isForMainFrame() && req.hasGesture() && !failed &&
                        (trusted(view.getUrl()) || checkOnly)) {
                    if (DeviceState.CACHE.equals(action)) device.showCache();
                    else updates.check(true, action.endsWith("/site") ? UpdateSource.SITE :
                            action.endsWith("/github") ? UpdateSource.GITHUB : null);
                }
                return true;
            }
            if (!req.isForMainFrame() || workspace(req.getUrl().toString())) return false;
            if (req.hasGesture()) openOutside(req.getUrl());
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            WebResourceResponse local = EndfieldAssets.intercept(getAssets(), req);
            if (local != null) return local;
            // POST navigations may bypass shouldOverrideUrlLoading.
            if (req.isForMainFrame() && !workspace(req.getUrl().toString()))
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked",
                        null, new ByteArrayInputStream(new byte[0]));
            if (!req.isForMainFrame()) {
                WebResourceResponse guide = guideImage(req);
                if (guide != null) return guide;
                WebResourceResponse icon = offlineIcons.intercept(req);
                if (icon != null) return icon;
            }
            return null;
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
            if (view != web) return;
            if (endfield(url)) {
                terminal = EndfieldAssets.resumeUrl(url);
                updates.pageUnavailable();
            } else if (trusted(url)) {
                // A retry from the game switch must return to Mine, without
                // reconstructing a sign-in or retaining arbitrary parameters.
                terminal = WorkspaceReturn.ARK_MINE.equals(url) || WorkspaceReturn.ARK_MINE.equals(terminal)
                        ? WorkspaceReturn.ARK_MINE : START;
                updates.pageStarting();
            }
            web.removeCallbacks(timeout);
            web.postDelayed(timeout, 30000);
            navigation++;
            pageReady = false;
            openingWorkspace = false;
            usage.foreground(false);
            offlineIcons.foreground(false);
            disconnect();
            if (!workspace(url)) showError(R.string.failed);
        }

        @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
            if (view == web && !failed && endfield(url)) {
                terminal = EndfieldAssets.resumeUrl(url);
                if (pageReady) previous.mounted(terminal);
            }
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (view != web || failed || mountingPage == navigation) return;
            if (endfield(url) && endfield(view.getUrl())) {
                mountingPage = navigation;
                openingWorkspace = true;
                checkEndfield(navigation, 120);
                return;
            }
            if (!trusted(url) || !trusted(view.getUrl())) return;
            mountingPage = navigation;
            openingWorkspace = true;
            if (cover.getVisibility() == View.VISIBLE) {
                ((TextView) findViewById(R.id.message)).setText(R.string.opening);
                progress.setContentDescription(getString(R.string.opening));
            }
            waitForWorkspace(navigation);
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error) {
            if (view != web || !req.isForMainFrame()) return;
            switch (error.getErrorCode()) {
                case ERROR_TIMEOUT: showError(R.string.failed_timeout); break;
                case ERROR_FAILED_SSL_HANDSHAKE: showError(R.string.failed_secure); break;
                case ERROR_HOST_LOOKUP:
                case ERROR_CONNECT:
                case ERROR_IO: showError(R.string.failed_network); break;
                default: showError(R.string.failed);
            }
        }

        @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
            if (view != web || !req.isForMainFrame()) return;
            int status = res.getStatusCode();
            if (status == 429) showError(R.string.failed_busy);
            else if (status >= 500) showError(R.string.failed_service, status);
            else if (status >= 400) showError(R.string.failed_http, status);
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        updates.result(code, result == RESULT_OK ? data : null);
        files.result(code, result == RESULT_OK ? data : null);
    }

    // This reader has no network, file picker, downloads, web messages or
    // account handlers. Only the APK's own guide and screenshots are used.
    @SuppressLint("SetJavaScriptEnabled")
    private void openGuide() {
        if (!failed || guide != null || mobileScript == null || isFinishing()) return;
        android.view.ViewGroup root = findViewById(R.id.root);
        View panel = getLayoutInflater().inflate(R.layout.guide, root, false);
        WebView viewer = panel.findViewById(R.id.guide_view);
        guide = viewer;
        panel.findViewById(R.id.guide_close).setOnClickListener(v -> closeGuide());
        panel.findViewById(R.id.guide_retry).setOnClickListener(v -> startTerminal());
        viewer.setBackgroundColor(getColor(R.color.plate));
        WebSettings settings = viewer.getSettings();
        settings.setBlockNetworkLoads(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(false);
        settings.setJavaScriptEnabled(true);
        viewer.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                if (view == guide) closeGuide();
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override public void onPageFinished(WebView view, String loaded) {
                if (guide != view || isDestroyed()) return;
                if (!OFFLINE_GUIDE.equals(loaded) || !OFFLINE_GUIDE.equals(view.getUrl())) {
                    guideError(view);
                    return;
                }
                String language = getResources().getConfiguration().getLocales().get(0).toLanguageTag();
                String setup = "document.documentElement.lang=" + org.json.JSONObject.quote(language) + ";" + guideTheme();
                view.evaluateJavascript(setup + textLayout(view, false) + mobileScript + "false," + version + "," + version +
                        ",'unavailable','off',true," + Documents.supportsAlbum() + ")", ready -> {
                    if (!"true".equals(ready)) guideError(view);
                });
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) guideError(view);
            }
        });
        cover.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        root.addView(panel);
        viewer.requestFocus();
        viewer.loadUrl(OFFLINE_GUIDE);
    }

    private void guideError(WebView viewer) {
        viewer.post(() -> {
            if (guide != viewer || isDestroyed()) return;
            closeGuide();
            Toast.makeText(this, R.string.guide_error, Toast.LENGTH_LONG).show();
        });
    }

    private void closeGuide() {
        if (guide == null) return;
        WebView viewer = guide;
        guide = null;
        android.view.ViewGroup panel = (android.view.ViewGroup) viewer.getParent();
        panel.removeView(viewer);
        ((android.view.ViewGroup) panel.getParent()).removeView(panel);
        viewer.destroy();
        networkChanged();
        cover.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
    }

    // Back may close a local layer, traverse a SPA entry, switch games or
    // finish this activity. Loading another document can lose an unsaved draft.
    private void backFromEndfield() {
        if (checkingEndfieldBack || unsavedDraft != null) return;
        final String url = web.getUrl();
        final int page = navigation;
        WebBackForwardList history = web.copyBackForwardList();
        int index = history.getCurrentIndex();
        WebHistoryItem prior = index > 0 ? history.getItemAtIndex(index - 1) : null;
        boolean local = prior != null && endfield(prior.getUrl());
        checkingEndfieldBack = true;
        web.evaluateJavascript(ENDFIELD + "?.back?.(" + local + ")", handled -> {
            checkingEndfieldBack = false;
            if (!sameEndfieldPage(page, url)) return;
            if ("true".equals(handled)) {
                // Closing an HTML layer doesn't change Android window focus.
                // A manual check may have finished during this Back call.
                updates.showOffer();
                return;
            }
            if ("\"unsaved\"".equals(handled)) {
                unsavedDraft = newPrompt().setTitle(R.string.exit_draft_title)
                        .setMessage(R.string.exit_draft_detail)
                        .setNegativeButton(R.string.exit_draft_stay, null)
                        .setPositiveButton(R.string.exit_draft_leave, (dialog, which) -> {
                            if (sameEndfieldPage(page, url)) leavePage();
                        })
                        .setOnDismissListener(dialog -> {
                            if (unsavedDraft == dialog) unsavedDraft = null;
                        }).show();
                return;
            }
            leavePage();
        });
    }

    private boolean sameEndfieldPage(int page, String url) {
        return page == navigation && !isDestroyed() && !isFinishing() && !failed &&
                web != null && url != null && url.equals(web.getUrl()) && endfield(url);
    }

    private void leavePage() {
        if (web.canGoBack()) web.goBack();
        else finish();
    }

    private void goBack() {
        if (guide != null) {
            WebView viewer = guide;
            viewer.evaluateJavascript(MOBILE + "?.back()", handled -> {
                if (guide == viewer && !"true".equals(handled)) closeGuide();
            });
            return;
        }
        if (choosingGame) { finish(); return; }
        if (returnFromFailedSwitch()) return;
        if (web != null && !failed && endfield(web.getUrl())) {
            backFromEndfield();
            return;
        }
        if (web == null || failed || !trusted(web.getUrl())) { finish(); return; }
        // Close only the active UI layer. Escape can cancel a running schedule.
        int page = navigation;
        web.evaluateJavascript(MOBILE + "?.back()", handled -> {
            if (page != navigation || isDestroyed() || isFinishing() || "true".equals(handled)) return;
            leavePage();
        });
    }

    @Override public void onBackPressed() { goBack(); }

    private void reflectUsage() {
        if (pageReady && !isDestroyed() && !failed && trusted(web.getUrl()))
            web.evaluateJavascript(MOBILE + "?.usage?.('" + usage.status() + "')", null);
    }

    private void reflectOfflineIcons() {
        if (pageReady && !isDestroyed() && !failed && trusted(web.getUrl()))
            web.evaluateJavascript(MOBILE + "?.offlineIcons?.('" + offlineIcons.status() + "')", null);
    }

    private void askOfflineIconsSoon() {
        web.postDelayed(() -> {
            if (pageReady && resumed && !isDestroyed() && !failed && trusted(web.getUrl())) {
                offlineIcons.maybeAsk(this::reflectOfflineIcons, updates.hasPrompt() || usage.hasPrompt() || files.hasPrompt());
            }
        }, 650);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && updates != null) {
            updates.showOffer();
            // A prompt may have blocked the sole network callback. The
            // delayed runnable still checks all dialogs and retries once.
            scheduleReconnect();
        }
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        device.start();
        files.foreground(true);
        boolean ready = pageReady && !failed && trusted(web.getUrl());
        usage.foreground(ready);
        offlineIcons.foreground(ready);
        reflectUsage();
        reflectOfflineIcons();
        updates.foreground(true);
        if (checkedThisLaunch && !failed) updates.check(false);
        if (ready) askOfflineIconsSoon();
    }

    @Override protected void onPause() {
        resumed = false;
        device.stop();
        files.foreground(false);
        usage.foreground(false);
        offlineIcons.foreground(false);
        updates.foreground(false);
        if (web != null) CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean("chooseGame", choosingGame);
        if (web != null && endfield(web.getUrl())) out.putString("endfieldPage", EndfieldAssets.resumeUrl(web.getUrl()));
        if (files != null) files.saveState(out);
        if (updates != null) updates.saveState(out);
    }

    @Override protected void onDestroy() {
        closeGuide();
        if (connectionHelp != null) connectionHelp.dismiss();
        if (unsavedDraft != null) unsavedDraft.dismiss();
        cover.removeCallbacks(reconnect);
        device.close();
        usage.close();
        offlineIcons.close();
        updates.close();
        disconnect();
        files.release();
        if (web != null) {
            web.removeCallbacks(timeout);
            ((android.view.ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
