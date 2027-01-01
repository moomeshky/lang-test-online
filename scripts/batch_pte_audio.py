#!/usr/bin/env python3
"""
Resumable PTE Core edge-tts MP3 batch generator.

Reuses `generate_pte_audio(row)` from `scripts/media_studio.py` to synthesize and
upload missing MP3s for published `exam_type = 'pte'` audio tasks:
  rs, rts, asq, sst, mcm_l, fib_l, mcs_l, smw, hiw, wfd

Defaults to --dry-run (read-only). Pass --apply to generate & upload missing MP3s.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

from media_studio import (  # noqa: E402
    ENV,
    PTE_AUDIO_TASKS,
    generate_pte_audio,
)

SUPABASE_URL = str(ENV.get("NEXT_PUBLIC_SUPABASE_URL") or ENV.get("SUPABASE_URL") or "").rstrip("/")
SUPABASE_KEY = str(ENV.get("SUPABASE_SERVICE_ROLE_KEY") or "")

ORDERED_PTE_AUDIO_TASKS = [
    "rs",
    "rts",
    "asq",
    "sst",
    "mcm_l",
    "fib_l",
    "mcs_l",
    "smw",
    "hiw",
    "wfd",
]


def has_valid_https_audio(content: dict | None) -> bool:
    if not isinstance(content, dict):
        return False
    url = str(content.get("audio_url") or "").strip()
    return url.startswith("https://") and len(url) > 12


def fetch_published_pte_audio_rows(task_filter: str) -> list[dict]:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise RuntimeError(
            "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
        )

    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Accept": "application/json",
    }

    rows: list[dict] = []
    page_size = 1000
    offset = 0
    while True:
        params = [
            ("select", "id,exam_type,task_code,title,status,content"),
            ("exam_type", "eq.pte"),
            ("status", "eq.published"),
            ("order", "id.asc"),
            ("limit", str(page_size)),
            ("offset", str(offset)),
        ]
        if task_filter != "all":
            params.append(("task_code", f"eq.{task_filter}"))

        qs = urllib.parse.urlencode(params)
        url = f"{SUPABASE_URL}/rest/v1/exam_questions?{qs}"
        req = urllib.request.Request(url, headers=headers, method="GET")
        with urllib.request.urlopen(req, timeout=30) as resp:
            batch = json.loads(resp.read().decode("utf-8"))

        if not isinstance(batch, list) or not batch:
            break

        for r in batch:
            tc = str(r.get("task_code") or "").strip().lower()
            if tc in PTE_AUDIO_TASKS:
                rows.append(r)

        if len(batch) < page_size:
            break
        offset += page_size

    return rows


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Resumable batch edge-tts MP3 generator for published PTE Core audio tasks."
    )
    parser.add_argument(
        "--task",
        default="all",
        help=f"Single PTE audio task_code ({', '.join(ORDERED_PTE_AUDIO_TASKS)}) or 'all' (default).",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Max number of missing rows to process (0 = no limit).",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Actually generate MP3s and update Supabase (default is --dry-run).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Read-only report of missing audio counts (default when --apply is omitted).",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=0.35,
        help="Delay in seconds between synthesis calls during --apply (default: 0.35).",
    )

    args = parser.parse_args()
    task_filter = str(args.task or "all").strip().lower().replace("-", "_")
    if task_filter != "all" and task_filter not in PTE_AUDIO_TASKS:
        print(
            f"Error: unsupported --task '{task_filter}'. Choose 'all' or one of: {', '.join(ORDERED_PTE_AUDIO_TASKS)}",
            file=sys.stderr,
        )
        return 2

    apply_mode = bool(args.apply) and not bool(args.dry_run)

    print(
        f"[batch_pte_audio] mode={'APPLY' if apply_mode else 'DRY-RUN'} | task={task_filter} | limit={args.limit or 'none'}"
    )
    all_rows = fetch_published_pte_audio_rows(task_filter)

    total_by_task: Counter[str] = Counter()
    existing_by_task: Counter[str] = Counter()
    missing_by_task: Counter[str] = Counter()
    missing_rows: list[dict] = []

    for row in all_rows:
        tc = str(row.get("task_code") or "").strip().lower()
        total_by_task[tc] += 1
        if has_valid_https_audio(row.get("content")):
            existing_by_task[tc] += 1
        else:
            missing_by_task[tc] += 1
            missing_rows.append(row)

    print("\nPublished PTE Core Audio Task Breakdown:")
    print(f"{'task_code':<10} {'total':>7} {'has_mp3':>9} {'missing':>9}")
    print("-" * 39)
    tasks_to_show = (
        ORDERED_PTE_AUDIO_TASKS if task_filter == "all" else [task_filter]
    )
    for tc in tasks_to_show:
        print(
            f"{tc:<10} {total_by_task[tc]:>7} {existing_by_task[tc]:>9} {missing_by_task[tc]:>9}"
        )
    print("-" * 39)
    print(
        f"{'TOTAL':<10} {sum(total_by_task.values()):>7} {sum(existing_by_task.values()):>9} {len(missing_rows):>9}"
    )

    if not apply_mode:
        print("\nDry-run complete. Re-run with --apply (and optional --task / --limit) to generate missing MP3s.")
        return 0

    targets = missing_rows[: args.limit] if args.limit and args.limit > 0 else missing_rows
    if not targets:
        print("\nNo missing audio rows to process.")
        return 0

    ok_count = 0
    err_count = 0
    for idx, row in enumerate(targets, start=1):
        qid = str(row.get("id") or "")
        tc = str(row.get("task_code") or "").lower()
        try:
            res = generate_pte_audio(row)
            ok_count += 1
            print(
                f"[{idx}/{len(targets)}] OK   {tc:<6} {qid} -> {res.get('voice', '')} | {res.get('audio_url', '')}"
            )
        except Exception as exc:
            err_count += 1
            print(f"[{idx}/{len(targets)}] ERR  {tc:<6} {qid} -> {exc}", file=sys.stderr)
        if args.delay > 0 and idx < len(targets):
            time.sleep(args.delay)

    print(f"\nDone: {ok_count} generated, {err_count} errors (out of {len(targets)} attempted).")
    return 0 if err_count == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
