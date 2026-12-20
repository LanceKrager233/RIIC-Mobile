package autos.riic.lite;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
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
    private ProgressBar progress;
    private Documents files;
    private WebMessagePort port;
    private String exportScript;
    private String mobileScript;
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
        findViewById(R.id.retry).setOnClickListener(v -> startTerminal());
        findViewById(R.id.browser).setOnClickListener(v -> openOutside(Uri.parse(START)));
        files = new Documents(this);
        web = findViewById(R.id.web);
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
                progress.setProgress(value);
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
        try {
            exportScript = asset("export.js");
            mobileScript = "(" + asset("mobile.js") + ")(" +
                    org.json.JSONObject.quote(asset("mobile.css")) + ",";
        } catch (IOException e) {
            Toast.makeText(this, R.string.save_error, Toast.LENGTH_LONG).show();
        }
        startTerminal();
    }

    private String asset(String name) throws IOException {
        try (InputStream input = getAssets().open(name);
             java.util.Scanner reader = new java.util.Scanner(input, StandardCharsets.UTF_8.name())) {
            return reader.useDelimiter("\\A").next();
        }
    }

    private void onKeyboard(boolean visible) {
        if (visible == keyboardOpen) return;
        keyboardOpen = visible;
        if (web != null && !isDestroyed() && trusted(web.getUrl())) {
            web.evaluateJavascript(MOBILE + "?.keyboard(" + visible + ")", null);
        }
    }

    private void startTerminal() {
        failed = false;
        cover.setVisibility(View.VISIBLE);
        progress.setVisibility(View.VISIBLE);
        progress.setProgress(5);
        findViewById(R.id.actions).setVisibility(View.GONE);
        ((TextView) findViewById(R.id.message)).setText(R.string.loading);
        web.removeCallbacks(timeout);
        web.postDelayed(timeout, 30000);
        web.loadUrl(START);
    }

    private void showError() {
        if (failed || isDestroyed()) return;
        failed = true;
        web.removeCallbacks(timeout);
        web.stopLoading();
        cover.setVisibility(View.VISIBLE);
        progress.setVisibility(View.GONE);
        findViewById(R.id.actions).setVisibility(View.VISIBLE);
        ((TextView) findViewById(R.id.message)).setText(R.string.failed);
    }

    private static boolean trusted(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        String authority = uri.getEncodedAuthority();
        return "https".equals(uri.getScheme()) &&
                ("riic.autos".equalsIgnoreCase(authority) || "riic.autos:443".equalsIgnoreCase(authority));
    }

    private void openOutside(Uri uri) {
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
                    if (from == port && !failed && trusted(web.getUrl())) files.offer(message.getData());
                }
            });
            web.postWebMessage(new WebMessage("riic:export", new WebMessagePort[]{pair[1]}), ORIGIN);
        });
    }

    private final class TerminalClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            if (!req.isForMainFrame() || trusted(req.getUrl().toString())) return false;
            if (req.hasGesture()) openOutside(req.getUrl());
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            // POST navigations may bypass shouldOverrideUrlLoading.
            if (req.isForMainFrame() && !trusted(req.getUrl().toString()))
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked",
                        null, new ByteArrayInputStream(new byte[0]));
            return null;
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
            disconnect();
            if (!trusted(url)) showError();
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (failed || !trusted(url) || !trusted(view.getUrl())) return;
            view.removeCallbacks(timeout);
            cover.setVisibility(View.GONE);
            if (mobileScript != null) view.evaluateJavascript(mobileScript + keyboardOpen + ")", null);
            attachExports();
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

    @Override protected void onPause() {
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onDestroy() {
        web.removeCallbacks(timeout);
        disconnect();
        files.release();
        ((android.view.ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
