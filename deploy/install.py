"""Stage the signed APK before switching the small, signed update pointer."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import struct
import tempfile
import urllib.request

SITE = "https://riic.autos/media/mobile/"
DEST = Path("/opt/arknights-infra/shared/mobile-updates")
ROOT = Path(__file__).resolve().parent
UI = "RIIC-Mobile.ui"
DOMAIN = b"autos.riic.lite\0mobile-ui\0v1\0"


def release(data):
    if not data.startswith(DOMAIN) or len(data) > 524288:
        raise ValueError("Invalid UI header")
    code, minimum, length = struct.unpack_from(">iii", data, len(DOMAIN))
    pos = len(DOMAIN) + 12
    version = data[pos:pos + length].decode("ascii")
    if not (1 <= minimum <= code and 0 < length <= 32 and len(version) == length
            and re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", version)):
        raise ValueError("Invalid version in UI header")
    return code, version


def digest(data):
    return hashlib.sha256(data).hexdigest()


def assets():
    ui = (ROOT / "mobile" / UI).read_bytes()
    code, version = release(ui)
    apk = "RIIC-Mobile-v" + version + ".apk"
    files = [(apk, (ROOT / "mobile" / apk).read_bytes()), (UI, ui)]
    if not 0 < len(files[0][1]) <= 64 * 1024 * 1024:
        raise ValueError("Invalid APK size")
    expected = [digest(data) + "  mobile/" + name for name, data in files]
    if expected != (ROOT / "SHA256SUMS.txt").read_text("ascii").splitlines():
        raise ValueError("Release checksum mismatch")
    return code, files


def publish(dest, code, files):
    dest.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=str(dest), prefix=".stage-") as tmp:
        for name, data in files:
            path = Path(tmp) / name
            path.write_bytes(data)
            path.chmod(0o644)
            if digest(path.read_bytes()) != digest(data):
                raise IOError("Staged file mismatch")
        # Never replace an existing version with different bytes, even on concurrent publishes.
        with (dest / ".publish.lock").open("a+b") as lock:
            if os.name == "nt":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX)
            for name, data in files:
                current = dest / name
                if current.is_symlink():
                    raise ValueError("Unexpected symbolic link")
                if not current.exists():
                    continue
                previous = current.read_bytes()
                if previous != data and (name != UI or release(previous)[0] >= code):
                    raise ValueError("Rejecting a stale or conflicting release")
            for name, data in files:
                current = dest / name
                if not current.exists() or current.read_bytes() != data:
                    os.replace(Path(tmp) / name, current)
                print("Published", name, digest(data))


class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Expected a direct HTTPS download")


def verify(files):
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), Direct())
    for name, data in files:
        request = urllib.request.Request(SITE + name, headers={"Cache-Control": "no-cache"})
        with client.open(request, timeout=25) as response:
            if response.status != 200 or response.read(len(data) + 1) != data:
                raise ValueError("Site file mismatch: " + name)
        print("Verified", SITE + name, digest(data))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="Check local files without writing")
    mode.add_argument("--publish", action="store_true", help="Publish on the site host")
    mode.add_argument("--verify", action="store_true", help="Compare both public HTTPS downloads")
    parser.add_argument("--directory", type=Path, default=DEST)
    args = parser.parse_args()
    code, files = assets()
    if args.publish:
        if os.name == "nt" and args.directory == DEST:
            parser.error("On Windows, specify --directory with the site directory")
        publish(args.directory, code, files)
    elif args.verify:
        verify(files)
    else:
        print("Local checksums OK", files[0][0], code)


if __name__ == "__main__":
    main()
