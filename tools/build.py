"""Bundle the verified profile list and local assets, without firmware or external requests."""
from html import escape
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
if not __debug__:
    raise SystemExit("Build with Python assertions enabled")


def read(name):
    return (ROOT/name).read_text(encoding="utf8")


def check_profiles(profiles):
    facts = json.loads(read("docs/evidence.json"))
    assert len(profiles) == 79 == len({p["sha"] for p in profiles})
    assert len(profiles) == len({p["name"].casefold() for p in profiles})
    for p, report in zip(profiles, facts, strict=True):
        assert re.fullmatch("[0-9a-f]{64}", p["sha"])
        assert p["name"] == report["model"]
        assert not any(x in p["name"] for x in ('<', '>', '/', '\\', '..', ':', '*', '"', '?', '|'))
        assert p["tail"] == 0 or 0 < p["tail"] < p["size"] - 25
        assert 1 <= len(p["sites"]) <= 2
        occupied = set()
        for pos, kind in p["sites"]:
            assert pos % 2 == 0 and 0 < pos < (p["tail"] or p["size"]) - 4
            assert kind in ("pool", "movw") and occupied.isdisjoint(range(pos, pos+4))
            occupied.update(range(pos, pos+4))
        kept = [s for s in report["paths"] if s["table"] and s["table"][0] == "433"]
        sites = [[s["offset"], "pool" if s["kind"] == "pool" else "movw"]
                 for s in report["paths"] if s not in kept]
        assert p["sites"] == sites and p["preserve433"] == bool(kept)


def build():
    profiles = json.loads(read("profiles/devices.json"))
    check_profiles(profiles)
    doc = read("src/template.html")
    parts = {
        "CSS": read("src/style.css"),
        "CORE": read("src/analysis.js") + "\n" + read("src/firmware.js"),
        "PROFILES": "const PROFILES=" + json.dumps(profiles, ensure_ascii=False, separators=(",", ":")) + ";",
        "APP": read("src/app.js"),
    }
    for mark, code in parts.items():
        stub = "/* " + mark + " */"
        assert doc.count(stub) == 1 and "</script" not in code.lower()
        doc = doc.replace(stub, code)
    assert not re.search(r"(?i)(?:[a-z]:[\\/]+users|192\.168\.|https?://(?!www.w3.org)|<script\s+src|\.bin;base64)", doc)
    ids = re.findall(r'\bid="([a-zA-Z][a-zA-Z0-9-]*)"', doc)
    assert len(ids) == len(set(ids)), "Duplicate static ID in page or template"
    # Keep the complete license with copies of the standalone page, as inert text.
    assert doc.count("/* LICENSE */") == 1
    doc = doc.replace("/* LICENSE */", escape(read("LICENSE"), quote=False))
    out = ROOT/"SyncPilot.html"
    out.write_text(doc, encoding="utf8", newline="\n")
    print(out.name, out.stat().st_size, "bytes", len(profiles), "profiles")


if __name__ == "__main__":
    build()
