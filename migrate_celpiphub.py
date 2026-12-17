import json
import re
from pathlib import Path
from urllib.parse import urlparse
import urllib.request

OLD_PREFIX = "https://www.celpiphub.com/storage/"
# آدرس عمومی باکت جدیدت در Cloudflare R2 یا Supabase را اینجا بگذار (با اسلش انتهایی)
NEW_BASE_URL = "[https://pub-1a382c5ecd57435885110c40971d7d33.r2.dev/](https://pub-1a382c5ecd57435885110c40971d7d33.r2.dev/)"

DOWNLOAD_FILES = False       # اگر فقط می‌خوای URLها عوض بشن بذار False
REPLACE_URLS = True        # اول بذار False تا دانلود انجام شه، بعد از آپلود بذار True

TARGET_FILES = list(Path("data/celpip-mocks").glob("*.json"))
extra = Path("data/celpip_s5_enriched.json")
if extra.exists():
    TARGET_FILES.append(extra)

URL_RE = re.compile(r"https://www\.celpiphub\.com/storage/[^\s\"'\\]+")
EXPORT_DIR = Path("media_export")

found_urls = set()
for fp in TARGET_FILES:
    text = fp.read_text(encoding="utf-8")
    found_urls.update(URL_RE.findall(text))

print(f"Found {len(found_urls)} unique celpiphub URLs in {len(TARGET_FILES)} files.")

if DOWNLOAD_FILES:
    for url in sorted(found_urls):
        rel_path = url.replace(OLD_PREFIX, "", 1).split("?")[0]
        out_path = EXPORT_DIR / rel_path
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if not out_path.exists():
            try:
                urllib.request.urlretrieve(url, out_path)
                print(f"Downloaded: {rel_path}")
            except Exception as e:
                print(f"FAILED {url}: {e}")

if REPLACE_URLS:
    assert "YOUR-BUCKET-DOMAIN.com" not in NEW_BASE_URL, "Set NEW_BASE_URL first!"
    for fp in TARGET_FILES:
        text = fp.read_text(encoding="utf-8")
        new_text = text.replace(OLD_PREFIX, NEW_BASE_URL)
        if new_text != text:
            fp.write_text(new_text, encoding="utf-8")
            print(f"Updated URLs in: {fp}")
