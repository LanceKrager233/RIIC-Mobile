package autos.riic.lite.backcheck;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.WebView;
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
  private void click(String selector) throws Exception {
    String target = "document.querySelector('" + selector + "')";
    expect(target + " && !" + target + ".disabled");
    js(target + ".click()");
    SystemClock.sleep(230);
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
  private void back() {
    // Accessibility can publish a null root during a window transition.
    // Never target a key event at the system UI or another application.
    for (int i=0; i<35; i++) {
      AccessibilityNodeInfo root = getUiAutomation().getRootInActiveWindow();
      if (ours(root)) {
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        SystemClock.sleep(700);
        return;
      }
      SystemClock.sleep(100);
    }
    throw new AssertionError("Test window is not active");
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
      for (int i=0; i<60 && web==null; i++) {
        SystemClock.sleep(150);
        runOnMainSync(() -> {
          View choose = activity.findViewById(id("game_endfield"));
          if (choose!=null && choose.isShown()) choose.performClick();
          web = activity.findViewById(id("web"));
        });
      }
      check(web!=null, "Missing WebView");
      expect("document.body?.dataset.appHydrated && document.querySelector('[data-roster-edit]')");
      expect(COUNT + " === 0");
      SystemClock.sleep(800);
      progress("empty");
      check("true".equals(js("(()=>{const v='z'.repeat(12*1024*1024);let a=0,b=v.length,full=false;"
        + "while(b>a+1){const n=(a+b)>>1;try{localStorage.setItem('test:quota',v.slice(0,n));a=n}"
        + "catch(e){if(e.name!=='QuotaExceededError')throw e;full=true;b=n}}return full&&a>0})()")),
        "Storage did not reach quota");
      click("[data-roster-edit]");
      click(".ef-roster-dialog button.ef-roster-own");
      SystemClock.sleep(620);
      check("0".equals(js(COUNT)), "Quota did not protect previous roster");
      back();
      expect("!document.querySelector('.ef-roster-dialog')");
      check(!activity.isFinishing(), "Back skipped the roster");
      progress("back-closed-editor");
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
