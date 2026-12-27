package autos.riic.lite;

public final class WorkspaceReturnTest {
    public static void main(String[] args) {
        WorkspaceReturn pages = new WorkspaceReturn();
        String base = EndfieldRoutes.ORIGIN;
        String profile = WorkspaceReturn.ARK_MINE;
        assert pages.fallback(true) == null && pages.fallback(false) == null;
        assert !pages.matches(null);
        for (String path : new String[] {"/", "/manual", "/skills", "/backup", "/mobile", "/settings", "/docs"}) {
            pages.mounted(base + path);
            assert pages.fallback(true) == null;
            assert (base + path).equals(pages.fallback(false));
            assert pages.matches(base + path);
            assert !pages.matches(profile);
            assert !pages.matches(base + path + "?session=private");
            assert !pages.matches(base + path + "#account");
            assert pages.matches(base + "/manual?view=simulation") == path.equals("/manual");
        }
        pages.mounted(profile);
        assert pages.fallback(false) == null;
        assert profile.equals(pages.fallback(true));
        assert pages.matches(profile);
        assert !pages.matches("https://riic.autos/?auth=signin");
        for (String invalid : new String[]{null, "", base + "/api/auth", base + "/backup#secret",
                base + "/mobile?notes=true", base + ".invalid/manual", base + "/../manual",
                profile + "?code=other", "https://riic.autos/"}) {
            pages.mounted(invalid);
            assert pages.fallback(false) == null && pages.fallback(true) == null;
            assert !pages.matches(invalid);
        }
        assert WorkspaceReturn.browserTarget(base + "/backup").equals(base + "/settings");
        assert WorkspaceReturn.browserTarget(base + "/mobile").equals(base + "/changelog");
        assert WorkspaceReturn.browserTarget(base + "/manual").equals(base + "/manual");
        assert WorkspaceReturn.browserTarget(profile).equals(profile);
    }
}
