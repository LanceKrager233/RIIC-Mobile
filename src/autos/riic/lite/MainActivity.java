package autos.riic.lite;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final Uri ORIGIN = Uri.parse("https://riic.autos");
    // The site waits for its session check before deciding whether to open sign-in.
    private static final String START = ORIGIN + "/?auth=signin";
    private WebView web;
    private View cover;
    private boolean coverDark, pageDark;
    private ProgressBar progress;
    private TextView percentage;
    private AlertDialog connectionHelp;
    private Documents files;
    private MobileUpdates updates;
    private UsageReporting usage;
    private OfflineIcons offlineIcons;
    private boolean resumed, pageReady;
    private int navigation;
    private boolean checkedThisLaunch;
    private WebMessagePort port;
    private String exportScript;
    private String mobileScript;
    private String version;
    private boolean keyboardOpen;
    private static final String MOBILE = "window[Symbol.for('riic.mobile.ui')]";
    private boolean failed;
    private final Runnable timeout = this::showError;

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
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
        progress = findViewById(R.id.progress);
        percentage = findViewById(R.id.percentage);
        findViewById(R.id.retry).setOnClickListener(v -> startTerminal());
        findViewById(R.id.browser).setOnClickListener(v -> openOutside(Uri.parse(START)));
        findViewById(R.id.connection_help).setOnClickListener(v -> {
            if (connectionHelp != null || isFinishing()) return;
            connectionHelp = newPrompt().setTitle(R.string.connection_help)
                    .setMessage(R.string.connection_steps)
                    .setPositiveButton(android.R.string.ok, null)
                    .setOnDismissListener(dialog -> connectionHelp = null)
                    .show();
        });
        files = new Documents(this);
        web = findViewById(R.id.web);
        coverDark = !getResources().getBoolean(R.bool.light_bars);
        applyBarTheme(coverDark);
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
                if (trusted(view.getUrl()) && !failed) files.pick(callback, params);
                else callback.onReceiveValue(null);
                return true;
            }
        });
        web.setDownloadListener((url, agent, header, type, length) -> {
            Uri uri = Uri.parse(url);
            if ("https".equals(uri.getScheme())) openOutside(uri);
            else Toast.makeText(this, R.string.save_error, Toast.LENGTH_LONG).show();
        });
        String appVersion = "";
        try {
            appVersion = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            version = org.json.JSONObject.quote(appVersion);
            exportScript = asset("export.js");
            mobileScript = "(" + asset("mobile.js") + ")(" +
                    org.json.JSONObject.quote(asset("mobile.css")) + ",";
        } catch (IOException | android.content.pm.PackageManager.NameNotFoundException e) {
            Toast.makeText(this, R.string.save_error, Toast.LENGTH_LONG).show();
        }
        usage = new UsageReporting(this, appVersion);
        updates = new MobileUpdates(this);
        offlineIcons = new OfflineIcons(this);
        offlineIcons.prepare(() -> updates.prepare(this::startTerminal));
    }

    private String asset(String name) throws IOException {
        try (InputStream input = getAssets().open(name);
             java.util.Scanner reader = new java.util.Scanner(input, StandardCharsets.UTF_8.name())) {
            return reader.useDelimiter("\\A").next();
        }
    }

    // API 30+ draws the padded root behind both system bars. Keep those insets
    // for the cutout, gesture area and keyboard, changing only the surface.
    @SuppressWarnings("deprecation")
    private void applyBarTheme(boolean dark) {
        pageDark = dark;
        int paper = getColor(dark ? R.color.paper_dark : R.color.paper_light);
        findViewById(R.id.root).setBackgroundColor(paper);
        web.setBackgroundColor(paper);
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
        if (web != null && !isDestroyed() && trusted(web.getUrl())) {
            web.evaluateJavascript(MOBILE + "?.keyboard(" + visible + ")", null);
        }
    }

    // The site's selected theme can differ from the Android system theme.
    // Resolve the panel and its action colors from the same palette.
    AlertDialog.Builder newPrompt() {
        return new AlertDialog.Builder(this, pageDark ? R.style.PromptDark : R.style.PromptLight);
    }

    private void setLoadingProgress(int value) {
        progress.setProgress(value);
        percentage.setText(value + "%");
    }

    private void showCover(boolean error) {
        cover.animate().cancel();
        cover.setAlpha(1f);
        cover.setVisibility(View.VISIBLE);
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        findViewById(R.id.loading_panel).setVisibility(error ? View.GONE : View.VISIBLE);
        findViewById(R.id.actions).setVisibility(error ? View.VISIBLE : View.GONE);
    }

    private void startTerminal() {
        navigation++;
        pageReady = false;
        usage.foreground(false);
        offlineIcons.foreground(false);
        failed = false;
        showCover(false);
        setLoadingProgress(0);
        progress.setContentDescription(getString(R.string.loading));
        ((TextView) findViewById(R.id.message)).setText(R.string.loading);
        web.removeCallbacks(timeout);
        web.postDelayed(timeout, 30000);
        web.loadUrl(START);
    }

    private void showError() {
        if (failed || isDestroyed()) return;
        failed = true;
        pageReady = false;
        usage.foreground(false);
        offlineIcons.foreground(false);
        web.removeCallbacks(timeout);
        web.stopLoading();
        applyBarTheme(coverDark);
        showCover(true);
        if (updates.applying()) updates.trialFinished(false);
    }

    void reloadInterface() {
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

    private void installInterface() {
        UiBundle ui = updates.selected();
        String script = ui == null ? mobileScript :
                "(" + ui.js + ")(" + org.json.JSONObject.quote(ui.css) + ",";
        String uiVersion = ui == null ? version : org.json.JSONObject.quote(ui.versionName);
        if (script == null) { showError(); return; }
        web.evaluateJavascript(script + keyboardOpen + "," + version + "," + uiVersion + ",'" +
                usage.status() + "','" + offlineIcons.status() + "')", null);
        if (updates.testing() || cover.getVisibility() == View.VISIBLE) {
            checkInterface(navigation, uiVersion, 24);
        } else {
            interfaceReady();
        }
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
                else showError();
            } else web.postDelayed(() -> checkInterface(page, expected, remaining - 1), 500);
        });
    }

    private void interfaceReady() {
        web.removeCallbacks(timeout);
        pageReady = true;
        usage.foreground(resumed);
        offlineIcons.foreground(resumed);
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
        attachExports();
        checkForUpdatesOnce();
        askOfflineIconsSoon();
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

    private void attachExports() {
        if (exportScript == null) return;
        web.evaluateJavascript(exportScript, result -> {
            if (!"true".equals(result) || failed || isDestroyed() || !trusted(web.getUrl())) return;
            disconnect();
            WebMessagePort[] pair = web.createWebMessageChannel();
            port = pair[0];
            port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort from, WebMessage message) {
                    if (from != port || failed || isDestroyed() || !trusted(web.getUrl())) return;
                    String data = message.getData();
                    if ("riic:theme:dark".equals(data)) applyBarTheme(true);
                    else if ("riic:theme:light".equals(data)) applyBarTheme(false);
                    else files.offer(data);
                }
            });
            web.postWebMessage(new WebMessage("riic:export", new WebMessagePort[]{pair[1]}), ORIGIN);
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
            return new WebResourceResponse("image/png", null, 200, "OK",
                    java.util.Collections.singletonMap("Cache-Control", "no-store"),
                    getAssets().open("guide/" + file));
        } catch (IOException unavailable) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private final class TerminalClient extends WebViewClient {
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
            if (MobileUpdates.CHECK.equals(req.getUrl().toString())) {
                if (req.isForMainFrame() && req.hasGesture() && !failed && trusted(view.getUrl()))
                    updates.check(true);
                return true;
            }
            if (!req.isForMainFrame() || trusted(req.getUrl().toString())) return false;
            if (req.hasGesture()) openOutside(req.getUrl());
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            // POST navigations may bypass shouldOverrideUrlLoading.
            if (req.isForMainFrame() && !trusted(req.getUrl().toString()))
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
            navigation++;
            pageReady = false;
            usage.foreground(false);
            offlineIcons.foreground(false);
            disconnect();
            if (!trusted(url)) showError();
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (failed || !trusted(url) || !trusted(view.getUrl())) return;
            updates.pageLoaded();
            if (cover.getVisibility() == View.VISIBLE) {
                ((TextView) findViewById(R.id.message)).setText(R.string.opening);
                progress.setContentDescription(getString(R.string.opening));
            }
            installInterface();
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error) {
            if (req.isForMainFrame()) showError();
        }

        @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
            if (req.isForMainFrame() && res.getStatusCode() >= 400) showError();
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        files.result(code, result == RESULT_OK ? data : null);
    }

    private void goBack() {
        if (failed || !trusted(web.getUrl())) { finish(); return; }
        // Close only the active UI layer. Escape can cancel a running schedule.
        web.evaluateJavascript(MOBILE + "?.back()", handled -> {
            if (isDestroyed() || isFinishing() || "true".equals(handled)) return;
            if (web.canGoBack()) web.goBack();
            else finish();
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
                offlineIcons.maybeAsk(this::reflectOfflineIcons, updates.hasPrompt() || usage.hasPrompt());
            }
        }, 650);
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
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
        usage.foreground(false);
        offlineIcons.foreground(false);
        updates.foreground(false);
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onDestroy() {
        if (connectionHelp != null) connectionHelp.dismiss();
        usage.close();
        offlineIcons.close();
        updates.close();
        web.removeCallbacks(timeout);
        disconnect();
        files.release();
        ((android.view.ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
