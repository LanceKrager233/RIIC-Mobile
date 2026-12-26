package autos.riic.lite;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Localize the site's generated names only. Preserve custom poster titles and data filenames. */
final class ExportNames {
    private static final Pattern SHIFT = Pattern.compile("arknights-infra-schedule-shift-([1-9][0-9]*)[.]png");
    private static final Pattern GACHA = Pattern.compile(
            "riic-gacha-([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3})Z[.]png");

    private ExportNames() {}

    static String localized(String name, String shiftFormat, String gachaLabel) {
        Matcher shift = SHIFT.matcher(name);
        if (shift.matches()) return String.format(Locale.ROOT, shiftFormat, shift.group(1)) + ".png";
        Matcher gacha = GACHA.matcher(name);
        if (gacha.matches()) return gachaLabel + " " + gacha.group(1) + " " + gacha.group(2) + ".png";
        return name;
    }

    static String caption(String name) {
        int dot = name.lastIndexOf('.');
        return dot > 0 ? name.substring(0, dot) : name;
    }
}
