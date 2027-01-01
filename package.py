"""Build browser-specific archives from the Chromium extension directory."""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
NAME = "MAL-Poster-Gallery"


def build():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    if manifest["manifest_version"] != 3 or manifest["background"] != {"service_worker": "toolbar.js"}:
        raise ValueError("The Chromium manifest must use only the toolbar service worker.")
    gecko = {
        "id": "anime-sahne@mal-gallery.local",
        "data_collection_permissions": {"required": ["none"]},
    }
    firefox = {**manifest, "background": {"scripts": ["toolbar.js"]},
               "browser_specific_settings": {"gecko": gecko}}
    shared = ["MAL-Poster-Gallery.user.js", "startup.css", "profile.js", "toolbar.js"]
    shared += [f"icons/mask-{size}.png" for size in (16, 24, 32, 48, 64, 128)]
    payload = {name: (ROOT / name).read_bytes() for name in shared}
    for suffix, config in [("", manifest), ("-Firefox", firefox)]:
        path = ROOT.parent / (NAME + suffix + ".zip")
        data = (ROOT / "manifest.json").read_bytes() if not suffix else (
            json.dumps(config, indent=2) + "\n").encode()
        with ZipFile(path, "w", ZIP_DEFLATED, compresslevel=9) as archive:
            archive.writestr("manifest.json", data)
            for name, content in payload.items():
                archive.writestr(name, content)
        print(path.name, config["version"])


if __name__ == "__main__":
    build()
