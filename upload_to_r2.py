import mimetypes
import os
from pathlib import Path
import boto3
from botocore.exceptions import ClientError

ACCOUNT_ID = "71ef0ca807e0c7e85762ce8bb6d7bed4"
ACCESS_KEY_ID = "951f22418996a00cf8ee420cfd4f07f6"
SECRET_ACCESS_KEY = "6c7f8c15c94066c39459adc2f48a1a2a39a49f3f6f18c1fc26663f34e57d5e8c"
BUCKET_NAME = "lang-test-media"
SOURCE_DIR = Path("media_export")

# آدرس عمومی باکت (با اسلش انتهایی) برای نمایش لینک تست
PUBLIC_BASE_URL = "https://pub-1a382c5ecd57435885110c40971d7d33.r2.dev/"

endpoint_url = f"https://{ACCOUNT_ID}.r2.cloudflarestorage.com"

s3 = boto3.client(
    "s3",
    endpoint_url=endpoint_url,
    aws_access_key_id=ACCESS_KEY_ID,
    aws_secret_access_key=SECRET_ACCESS_KEY,
    region_name="auto",
)

# نگاشت پسوندهای رایج برای اطمینان از Content-Type صحیح
EXTRA_TYPES = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

def get_content_type(file_path: Path) -> str:
    ext = file_path.suffix.lower()
    if ext in EXTRA_TYPES:
        return EXTRA_TYPES[ext]
    guessed, _ = mimetypes.guess_type(str(file_path))
    return guessed or "application/octet-stream"

def object_exists(key: str) -> bool:
    try:
        s3.head_object(Bucket=BUCKET_NAME, Key=key)
        return True
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "NoSuchKey"):
            return False
        raise

files = [p for p in SOURCE_DIR.rglob("*") if p.is_file()]
print(f"Total files found in {SOURCE_DIR}: {len(files)}")

uploaded = 0
skipped = 0
failed = 0

for idx, file_path in enumerate(files, start=1):
    # تبدیل مسیر ویندوزی به کلید استاندارد S3/R2 با /
    key = file_path.relative_to(SOURCE_DIR).as_posix()
    content_type = get_content_type(file_path)

    if object_exists(key):
        skipped += 1
        continue

    try:
        s3.upload_file(
            Filename=str(file_path),
            Bucket=BUCKET_NAME,
            Key=key,
            ExtraArgs={"ContentType": content_type},
        )
        uploaded += 1
        if uploaded % 25 == 0 or idx == len(files):
            print(f"[{idx}/{len(files)}] Uploaded: {key}")
    except Exception as e:
        failed += 1
        print(f"FAILED uploading {key}: {e}")

print(f"Done. Uploaded: {uploaded}, Skipped (already exists): {skipped}, Failed: {failed}")
if files:
    sample_key = files[0].relative_to(SOURCE_DIR).as_posix()
    print(f"Sample URL: {PUBLIC_BASE_URL.rstrip('/')}/{sample_key}")