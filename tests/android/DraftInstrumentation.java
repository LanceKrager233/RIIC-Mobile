package autos.riic.lite.backcheck;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.webkit.WebView;
import java.util.Locale;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

// This runner belongs only to a separately named, disposable emulator build.
// The original app, account and storage are outside its Android sandbox.
public final class DraftInstrumentation extends Instrumentation {
  private Activity activity;
  private WebView web;
  private static final String TEST = "autos.riic.lite.backcheck";
  private static final String KEY = "'riic:endfield:workspace:v1'";
  private static final String COUNT = "JSON.parse(localStorage.getItem(" + KEY + ")).operators.length";
  private static final String UPDATE = "window[Symbol.for('riic.endfield.ui')].canApplyUpdate()";
  private void progress(String state) {
    Bundle b = new Bundle();
    b.putString("stage", state);
    sendStatus(0, b);
  }
  private static void check(boolean pass, String message) {
    if (!pass) throw new AssertionError(message);
  }
  private int id(String name) {
    return activity.getResources().getIdentifier(name, "id", activity.getResources().getResourcePackageName(activity.getApplicationInfo().icon));
  }
  private String js(String expression) throws Exception {
    AtomicReference<String> result = new AtomicReference<>();
    CountDownLatch done = new CountDownLatch(1);
    runOnMainSync(() -> web.evaluateJavascript(expression, value -> { result.set(value); done.countDown(); }));
    check(done.await(6,TimeUnit.SECONDS), "WebView callback exceeded 6s");
    return result.get();
  }
  private void expect(String condition) throws Exception {
    for (int i=0; i<95; i++) {
      if ("true".equals(js("!!(" + condition + ")"))) return;
      SystemClock.sleep(115);
    }
    throw new AssertionError("Missing: " + condition);
  }
  private void choose(String name, String expectedLabel) throws Exception {
    for (int i=0; i<90; i++) {
      AtomicReference<Boolean> selected = new AtomicReference<>(false);
      runOnMainSync(() -> {
        android.widget.TextView item = activity.findViewById(id(name));
        if (item == null || !item.isShown() || !item.isEnabled()) return;
        if (!label(expectedLabel).contentEquals(item.getText())) return;
        selected.set(item.performClick());
      });
      if (selected.get()) return;
      SystemClock.sleep(120);
    }
    throw new AssertionError("Missing action: " + name + " / " + expectedLabel);
  }
  private void click(String selector) throws Exception {
    String target = "document.querySelector('" + selector + "')";
    expect(target + " && !" + target + ".disabled");
    js(target + ".click()");
    SystemClock.sleep(230);
  }
  private void openUpdates() throws Exception {
    tap("[data-endfield-mobile-navigation]");
    tap(".rm-drawer a[href=\"/mobile\"]");
    expect("document.querySelector('.rm-check a[aria-disabled=\"false\"]')");
    expect("!document.querySelector('.rm-notes')");
  }
  private void expectNotice(String name) throws Exception {
    String lang = js("document.documentElement.lang");
    android.content.res.Configuration cfg =
        new android.content.res.Configuration(activity.getResources().getConfiguration());
    cfg.setLocale(lang.contains("en") ? Locale.ENGLISH : lang.contains("TW") ?
        Locale.TRADITIONAL_CHINESE : Locale.SIMPLIFIED_CHINESE);
    int key = activity.getResources().getIdentifier(name, "string",
        activity.getResources().getResourcePackageName(activity.getApplicationInfo().icon));
    String expected = activity.createConfigurationContext(cfg).getString(key);
    expect("document.querySelector('.rm-check [role=status]')?.textContent === " + org.json.JSONObject.quote(expected));
  }
  // Exercise the real confirmation callback, without downloading an update
  // or exposing a test interface on the production Activity.
  private void blockedSwitch(String reason) throws Exception {
    java.lang.reflect.Method approve = activity.getClass().getDeclaredMethod("confirmUpdateSwitch", Runnable.class);
    approve.setAccessible(true);
    java.util.concurrent.atomic.AtomicBoolean applied = new java.util.concurrent.atomic.AtomicBoolean();
    runOnMainSync(() -> {
      try { approve.invoke(activity, (Runnable) () -> applied.set(true)); }
      catch (ReflectiveOperationException failure) { throw new AssertionError(failure); }
    });
    expectNotice(reason);
    check(!applied.get(), "Unsafe update callback ran");
    expect("location.pathname === '/mobile'");
  }
  private void tap(String selector) throws Exception {
    expect("document.querySelector('" + selector + "')?.getClientRects().length");
    js("document.querySelector('" + selector + "').scrollIntoView({block:'center'})");
    SystemClock.sleep(350);
    // WebView enforces hasGesture() for the protocol handler. Send a real
    // touch to the visible target in the isolated app, never a script click.
    String rect = js("(()=>{const a=document.querySelector('" + selector + "'), r=a.getBoundingClientRect(),"
      +"x=r.left+r.width/2,y=r.top+r.height/2;return a.contains(document.elementFromPoint(x,y))?"
      +"[x*devicePixelRatio,y*devicePixelRatio]:null})()");
    org.json.JSONArray point = new org.json.JSONArray(rect);
    int[] origin = new int[2];
    runOnMainSync(() -> web.getLocationOnScreen(origin));
    awaitForeground();
    long now = SystemClock.uptimeMillis();
    for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
      MotionEvent event = MotionEvent.obtain(now, SystemClock.uptimeMillis(), action,
        origin[0]+(float)point.getDouble(0), origin[1]+(float)point.getDouble(1), 0);
      try { sendPointerSync(event); } finally { event.recycle(); }
      SystemClock.sleep(65);
    }
    SystemClock.sleep(200);
  }
  private void offlineUpdate() throws Exception {
    openUpdates();
    blockedSwitch("update_no_network");
    js("(()=>{const s=document.querySelector('#rm-ef-source');s.value='site';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
    expect("document.querySelector('.rm-check a').href.endsWith('/site')");
    tap(".rm-view-notes");
    expect("document.querySelector('.rm-notes details[open]')");
    back();
    check(!activity.isFinishing(), "Android Back exited the changelog instead of returning");
    expect("document.querySelector('#rm-ef-source')?.value === 'site'");
    tap(".rm-check a");
    for (int i=0; i<35 && !"site".equals(activity.getSharedPreferences("updates",0)
        .getString("preferredSource","auto")); i++) SystemClock.sleep(110);
    check("site".equals(activity.getSharedPreferences("updates",0).getString("preferredSource","auto")),
        "The selected source never reached the native updater");
    expectNotice("update_no_network");
    expect("document.querySelector('.rm-check a[aria-disabled=\"false\"]')");
    back();
    expect("location.pathname === '/' && document.querySelector('[data-roster-edit]')");
  }
  private boolean ours(AccessibilityNodeInfo node) {
    return node != null && TEST.equals(String.valueOf(node.getPackageName()));
  }
  private String label(String name) {
    int resource = activity.getResources().getIdentifier(name, "string",
        activity.getResources().getResourcePackageName(activity.getApplicationInfo().icon));
    return activity.getString(resource);
  }
  private AccessibilityNodeInfo nativeButton(String id) {
    for (int i=0; i<35; i++) {
      AccessibilityNodeInfo root = getUiAutomation().getRootInActiveWindow();
      if (ours(root) && !root.findAccessibilityNodeInfosByText(label("exit_draft_title")).isEmpty()) {
        List<AccessibilityNodeInfo> nodes = root.findAccessibilityNodeInfosByViewId("android:id/" + id);
        String expected = label("button1".equals(id) ? "exit_draft_leave" : "exit_draft_stay");
        if (nodes.size() == 1 && ours(nodes.get(0)) &&
            expected.equalsIgnoreCase(String.valueOf(nodes.get(0).getText()))) return nodes.get(0);
      }
      SystemClock.sleep(120);
    }
    throw new AssertionError("Missing native dialog action: " + id);
  }
  private void awaitForeground() {
    // Accessibility can publish a null root during a window transition.
    // Never target a key event at the system UI or another application.
    for (int i=0; i<35; i++) {
      AccessibilityNodeInfo root = getUiAutomation().getRootInActiveWindow();
      if (ours(root)) return;
      SystemClock.sleep(100);
    }
    throw new AssertionError("Test window is not active");
  }
  private void back() {
    awaitForeground();
    sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
    SystemClock.sleep(700);
  }
  @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
  @Override public void onStart() {
    Bundle result = new Bundle();
    int code = Activity.RESULT_CANCELED;
    try {
      check(TEST.equals(getTargetContext().getPackageName()), "Isolation required");
      ConnectivityManager network = getTargetContext().getSystemService(ConnectivityManager.class);
      check(network != null && network.getActiveNetwork() == null, "An offline emulator is required");
      Intent intent = new Intent(Intent.ACTION_MAIN).setClassName(TEST, "autos.riic.lite.MainActivity")
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      activity = startActivitySync(intent);
      progress("launch");
      choose("game_arknights", "game_arknights");
      choose("change_game", "open_endfield_offline");
      progress("offline-switch");
      runOnMainSync(() -> web = activity.findViewById(id("web")));
      check(web!=null, "Missing WebView");
      expect("document.body?.dataset.appHydrated && document.querySelector('[data-roster-edit]')");
      expect(COUNT + " === 0");
      expect(UPDATE);
      SystemClock.sleep(800);
      progress("empty");
      offlineUpdate();
      progress("offline-update");
      check("true".equals(js("(()=>{const v='z'.repeat(12*1024*1024);let a=0,b=v.length,full=false;"
        + "while(b>a+1){const n=(a+b)>>1;try{localStorage.setItem('test:quota',v.slice(0,n));a=n}"
        + "catch(e){if(e.name!=='QuotaExceededError')throw e;full=true;b=n}}return full&&a>0})()")),
        "Storage did not reach quota");
      click("[data-roster-edit]");
      expect(UPDATE + " === false");
      click(".ef-roster-dialog button.ef-roster-own");
      SystemClock.sleep(620);
      check("0".equals(js(COUNT)), "Quota did not protect previous roster");
      back();
      expect("!document.querySelector('.ef-roster-dialog')");
      check(!activity.isFinishing(), "Back skipped the roster");
      progress("back-closed-editor");
      expect(UPDATE + " === false");
      check("0".equals(js(COUNT)), "Update changed the saved roster");
      expect("document.querySelector('.ef-roster-preview')");
      openUpdates();
      blockedSwitch("update_unsaved");
      back();
      expect("location.pathname === '/' && document.querySelector('.ef-roster-preview')");
      progress("unsaved-update-blocked");
      back();
      AccessibilityNodeInfo stay = nativeButton("button2");
      progress("draft-prompt");
      SystemClock.sleep(250);
      check(stay.performAction(AccessibilityNodeInfo.ACTION_CLICK),"Stay action");
      SystemClock.sleep(650);
      check(!activity.isFinishing() && "0".equals(js(COUNT)), "Stay caused a write/exit");
      expect("document.querySelector('.ef-roster-preview')");
      progress("stay-kept-draft");
      back();
      nativeButton("button1");
      back();
      check(!activity.isFinishing(),"Back accepted destructive action");
      expect("document.querySelector('.ef-roster-preview')");
      progress("back-cancelled-exit");
      back();
      check(nativeButton("button1").performAction(AccessibilityNodeInfo.ACTION_CLICK), "Leave action");
      for(int i=0;i<30&&!activity.isFinishing();i++) SystemClock.sleep(100);
      check(activity.isFinishing(), "Explicit leave did not exit");
      progress("explicit-leave");
      result.putString("status","PASSED");
      code = Activity.RESULT_OK;
    } catch (Throwable e) {
      result.putString("failure", android.util.Log.getStackTraceString(e));
    }
    finish(code,result);
  }
}
