package autos.riic.lite;

import java.io.IOException;

public final class UsagePulseTest {
    public static void main(String[] args) throws Exception {
        String origin = args[0], version = "1.4.7";
        UsagePulse unconfigured = new UsagePulse("", version, "", null);
        assert !unconfigured.available();
        assert !new UsagePulse("http://example.org", version, "", null).available();
        assert !new UsagePulse(origin, "bad-version", "", null).available();
        UsagePulse pulse = new UsagePulse(origin, version, "", null);
        assert pulse.available() && !pulse.enabled();
        pulse.foreground(true);
        assert !pulse.send(0);
        String id = pulse.enable();
        assert pulse.matches(origin, id);
        assert !pulse.matches(origin, "different-id") && !pulse.matches("", id);
        assert !new UsagePulse(origin, version, "https://old.example", id).enabled();
        assert !new UsagePulse(origin, version, origin, "invalid").enabled();
        UsagePulse returning = new UsagePulse(origin, version, origin, id);
        returning.restore("", null);
        assert !returning.enabled();
        assert pulse.send(0);
        assert !pulse.send(1);
        pulse.foreground(false);
        assert !pulse.send(120_000);
        pulse.foreground(true);
        assert pulse.send(120_000);
        UsagePulse upgrade = new UsagePulse(origin, "1.4.8", origin, id);
        assert upgrade.enabled() && !upgrade.send(0);
        upgrade.foreground(true);
        assert upgrade.send(0);
        upgrade.disable();
        assert !upgrade.send(120_000);
        assert !id.equals(upgrade.enable());
        assert upgrade.send(120_000);
        try {
            upgrade.send(240_000);
            throw new AssertionError("Redirect was accepted");
        } catch (IOException expected) {
            assert !upgrade.send(240_001);
        }
    }
}
