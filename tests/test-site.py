"""Check the actual -SitePackage archive in a fresh, non-public directory."""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile


def check(condition, detail):
    if not condition:
        raise AssertionError(detail)


def run(archive):
    with tempfile.TemporaryDirectory() as scratch:
        base = Path(scratch)
        target = base / "published"
        stage = base / "incoming"
        with zipfile.ZipFile(archive) as package:
            files = package.namelist()
            apk_name = archive.stem.replace("-site-", "-") + ".apk"
            expected = {"SHA256SUMS.txt", "install.py", "README.md", "mobile.nginx.conf",
                        "mobile/RIIC-Mobile.ui", "mobile/" + apk_name}
            check(len(files) == len(expected) and set(files) == expected, files)
            package.extractall(stage)

        def invoke(mode, ok=True):
            result = subprocess.run([sys.executable, "-B", str(stage / "install.py"), mode,
                                     "--directory", str(target)], capture_output=True)
            check((result.returncode == 0) == ok, (mode, result.stdout, result.stderr))

        def snapshot():
            return {path.name: (path.stat().st_mtime_ns, hashlib.sha256(path.read_bytes()).digest())
                    for path in target.iterdir() if path.name != ".publish.lock"}

        invoke("--check")
        check(not target.exists(), "local check must not publish")
        invoke("--publish")
        prior = snapshot()
        check(set(prior) == {"RIIC-Mobile.ui", apk_name}, "unexpected public files")
        for name, (_, checksum) in prior.items():
            check(hashlib.sha256((stage / "mobile" / name).read_bytes()).digest() == checksum, name)
        invoke("--publish")
        check(snapshot() == prior, "repeated publication must be idempotent")
        # Corrupt input, a version conflict and a newer installed UI must all fail closed.
        incoming = stage / "mobile" / apk_name
        original = incoming.read_bytes()
        incoming.write_bytes(original[:1024])
        invoke("--publish", False)
        check(snapshot() == prior, "published corrupt input")
        incoming.write_bytes(original)
        existing = target / apk_name
        existing.write_bytes(b"another APK already published")
        before = snapshot()
        invoke("--publish", False)
        check(snapshot() == before, "overwrote immutable APK")
        existing.unlink()
        ui = target / "RIIC-Mobile.ui"
        newer = bytearray(ui.read_bytes())
        offset = len(b"autos.riic.lite\0mobile-ui\0v1\0")
        newer[offset:offset + 4] = (int.from_bytes(newer[offset:offset + 4], "big") + 1).to_bytes(4, "big")
        ui.write_bytes(newer)
        before = snapshot()
        invoke("--publish", False)
        check(snapshot() == before, "stale update changed the published directory")
        print("Site archive passed: contents, checksums, republish, corruption, conflicts and rollback guard")


if __name__ == "__main__":
    run(Path(sys.argv[1]))
