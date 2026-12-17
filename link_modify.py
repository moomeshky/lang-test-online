from pathlib import Path

bad = "[https://pub-1a382c5ecd57435885110c40971d7d33.r2.dev/](https://pub-1a382c5ecd57435885110c40971d7d33.r2.dev/)"
good = "https://pub-1a382c5ecd57435885110c40971d7d33.r2.dev/"

for p in Path("data").rglob("*.json"):
    t = p.read_text(encoding="utf-8")
    if bad in t:
        p.write_text(t.replace(bad, good), encoding="utf-8")
        print("Fixed:", p)