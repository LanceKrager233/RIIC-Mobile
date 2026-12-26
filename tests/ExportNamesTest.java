package autos.riic.lite;

public final class ExportNamesTest {
    private static String localized(String name) {
        return ExportNames.localized(name, "第 %1$s 班排班图", "抽卡记录");
    }

    public static void main(String[] args) {
        String one = localized("arknights-infra-schedule-shift-1.png");
        assert one.equals("第 1 班排班图.png");
        assert ExportNames.caption(one).equals("第 1 班排班图");
        assert localized("arknights-infra-schedule-shift-12.png").equals("第 12 班排班图.png");
        assert localized("riic-gacha-2026-12-21T12-00-01-234Z.png").equals("抽卡记录 2026-12-21 12-00-01-234.png");
        assert ExportNames.caption("周一.晚班.png").equals("周一.晚班");
        for (String custom : new String[] {"我的作业图.png", "自选.2.jpg", "RIIC.png",
                "arknights-infra-schedule-shift-1.json", "arknights-infra-schedule-maa.json",
                "arknights-infra-schedule-shift-1-副本.png", "riic-gacha-weekly.png"}) {
            assert localized(custom).equals(custom);
        }
    }
}
