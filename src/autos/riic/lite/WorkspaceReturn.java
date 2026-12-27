package autos.riic.lite;

/** Session-only return point. Never retain an arbitrary URL or replay an auth action. */
final class WorkspaceReturn {
    static final String ARK_MINE = "https://riic.autos/#riic-mobile-me";
    private static final String BASE = EndfieldRoutes.ORIGIN;
    private String lastReady;

    void mounted(String page) {
        // Input from the activity has already had query and fragment removed.
        lastReady = ARK_MINE.equals(page) || safePage(page) ? page : null;
    }

    private static boolean safePage(String page) {
        return page != null && page.startsWith(BASE + "/") &&
                EndfieldRoutes.page(page.substring(BASE.length()));
    }

    String fallback(boolean goingToEndfield) {
        if (lastReady == null || goingToEndfield == safePage(lastReady)) return null;
        return lastReady;
    }

    // A failed attempt may have added more than one document to WebView history.
    // Go directly to our last successful page. Ignore redirects and unknown data.
    boolean matches(String url) {
        return lastReady != null && (lastReady.equals(url) ||
                ((BASE + "/manual").equals(lastReady) && (BASE + "/manual?view=simulation").equals(url)));
    }

    static String browserTarget(String target) {
        if ((BASE + "/backup").equals(target)) return BASE + "/settings";
        if ((BASE + "/mobile").equals(target)) return BASE + "/changelog";
        return target;
    }
}
