package autos.riic.lite;

public final class EndfieldRoutesTest {
    public static void main(String[] args) {
        for (String path : new String[]{"", "/", "/manual", "/skills", "/skland", "/settings",
                "/docs", "/mobile", "/backup", "/changelog", "/roster", "/step"}) {
            assert EndfieldRoutes.page(path) : path;
            assert EndfieldRoutes.resource(path) == null;
        }
        for (String path : new String[]{null, "/login", "/api", "/api/auth/get-session",
                "/admin", "/manual/", "/settings?auth=signin", "/skills#admin", "/%73kills",
                "//dj.riic.autos/", "/./manual", "../manual", "/manual/..", "/skills%2f"}) {
            assert !EndfieldRoutes.page(path) : path;
            assert EndfieldRoutes.resource(path) == null;
        }

        for (String name : new String[]{"index-4yLYIwBj.js", "solver.worker-7_d3pRJK.js",
                "style-29.css", "_shared.s5.js", "barlow-latin-500-normal-BWGW.woff2"}) {
            String path = "/.riic-endfield/assets/" + name;
            assert EndfieldRoutes.resource(path).equals("assets/" + name);
            assert !EndfieldRoutes.page(path);
        }
        for (String path : new String[]{"/images/game/chars/avatar-id.png", "/images/game/room.webp",
                "/images/partners/rainyun-logo-white.png"}) {
            assert EndfieldRoutes.resource(path).equals(path.substring(1));
        }
        for (String path : new String[]{"/.riic-endfield/index.html", "/.riic-endfield/assets/", "/assets/main.js",
                "/.riic-endfield/assets/a/../../b.js", "/.riic-endfield/assets/..%2Fmain.js",
                "/.riic-endfield/assets/..\\other.js", "/.riic-endfield/assets/a.js.map",
                "/.riic-endfield/assets/a.js?x", "/.riic-endfield/assets/x.js\n",
                "/images/game/../private.json", "/images/partners/other.js", "/images/admin/a.png",
                "/images/game/skill/secret.svg", "/.riic-endfield/assets/" + new String(new char[330]).replace('\0', 'x') + ".js"}) {
            assert EndfieldRoutes.resource(path) == null : path;
        }
        assert EndfieldRoutes.mime("app.w.js").equals("application/javascript");
        assert EndfieldRoutes.mime("app.css").equals("text/css");
        assert EndfieldRoutes.mime("index.html").equals("text/html");
        assert EndfieldRoutes.mime("image.png").equals("image/png");
        assert EndfieldRoutes.mime("font.woff2").equals("font/woff2");
        try { EndfieldRoutes.mime("file"); throw new AssertionError(); }
        catch (IllegalArgumentException expected) {}

        for (String kind : new String[]{"roster", "workspace", "schedule", "storage-backup"}) {
            assert EndfieldRoutes.permitsExport("endfield-" + kind + ".json\ne30=");
        }
        String png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOor6//DwAFewJ94ITM6gAAAABJRU5ErkJggg==";
        assert EndfieldRoutes.permitsExport("endfield-schedule.png\n" + png);
        for (String name : new String[]{"endfield-roster.png", "endfield-workspace.png", "endfield-schedule.jpg",
                "endfield-schedule.PNG", "endfield-schedule-1.png", "../endfield-schedule.png", "endfield-schedule.png\r"}) {
            assert !EndfieldRoutes.permitsExport(name + "\n" + png) : name;
        }
        String[] json = {"application/json", ".json"};
        assert EndfieldRoutes.permitsImport("/backup", json);
        assert EndfieldRoutes.permitsImport("/backup", new String[]{"application/json"});
        assert !EndfieldRoutes.permitsImport("/skland", json);
        assert !EndfieldRoutes.permitsImport(null, json);
        assert !EndfieldRoutes.permitsImport("/backup", null);
        assert !EndfieldRoutes.permitsImport("/backup", new String[]{});
        assert !EndfieldRoutes.permitsImport("/backup", new String[]{"image/*", ".json"});
        assert !EndfieldRoutes.permitsImport("/backup", new String[]{"image/png"});
        assert !EndfieldRoutes.permitsImport("/backup", new String[]{"*/*"});
        assert EndfieldRoutes.permitsExport("!error");
        assert EndfieldRoutes.permitsExport("!size");
        for (String message : new String[]{null, "", "endfield-roster.json", "endfield-roster.json\n",
                "endfield-schedule.png", "endfield-schedule.png\n", "endfield-schedule.png\ne30=",
                "endfield-roster.json\r\ne30=", "endfield-unknown.json\ne30=", "endfield-roster.png\ne30=",
                "../endfield-roster.json\ne30=", "arknights-infra-schedule-maa.json\ne30=", "riic:theme:dark"}) {
            assert !EndfieldRoutes.permitsExport(message);
        }
    }
}
