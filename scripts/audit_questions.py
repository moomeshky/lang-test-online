#!/usr/bin/env python3
"""
Automated Quality Assurance, Quarantine, and Curation Pipeline
For question banks across all exams: PTE Core, CELPIP, TCF Canada, TEF Canada.
Target Supabase Table: `exam_questions`
"""

import os
import re
import sys
import json
from typing import Dict, Any, List, Tuple

# Regular expressions for heuristics
SCRAPER_ARTIFACTS = re.compile(
    r"(404 Not Found|Access Denied|Cloudflare|Enable JavaScript|Cookie Policy|Sign In to View|captcha|\[object Object\]|\bundefined\b|\bnull\b|please enable cookies|turn on javascript|bot detection|forbidden 403)",
    re.IGNORECASE,
)
HTML_TAGS = re.compile(
    r"<\/?(?:div|span|script|style|p|table|tbody|tr|td|th|a|img|ul|li|iframe|button|form|input)\b[^>]*>",
    re.IGNORECASE,
)
BROKEN_PLACEHOLDERS = re.compile(
    r"\{\{(?!\d+\}\})\s*\}\}|\[[^\]]*\]\(\s*\)|\{\{blank\}\}",
    re.IGNORECASE,
)


def audit_question(q: Dict[str, Any]) -> Dict[str, Any]:
    """Audits a single question record returning status, tier, score, and notes."""
    violations = []
    recommendations = []
    quality_score = 100

    exam_type = str(q.get("exam_type", "")).lower()
    is_pte = exam_type in ("pte", "pte-core")
    task_code = str(q.get("task_code", "")).lower()
    skill = str(q.get("skill", "")).lower()

    content = q.get("content") or {}
    prompt = str(content.get("prompt_text") or "").strip()
    passage = str(content.get("passage_text") or "").strip()
    script = str(content.get("audio_script") or "").strip()
    sample_answer = str(content.get("sample_answer") or "").strip()
    title = str(q.get("title") or "").strip()
    options = content.get("options") or []

    main_text = passage or prompt or script

    # Check 1: Content Completeness
    if not main_text:
        violations.append("Empty prompt/passage content")
        quality_score -= 50
    elif len(main_text) < 30:
        violations.append(f"Prompt text too short ({len(main_text)} chars; min 30 required)")
        quality_score -= 35

    if SCRAPER_ARTIFACTS.search(prompt) or SCRAPER_ARTIFACTS.search(passage) or SCRAPER_ARTIFACTS.search(title):
        violations.append("Detected crawler/scraper artifacts or HTTP error text")
        quality_score -= 40

    if HTML_TAGS.search(prompt) or HTML_TAGS.search(passage):
        violations.append("Detected raw HTML tags or script injection")
        quality_score -= 25

    if BROKEN_PLACEHOLDERS.search(prompt) or BROKEN_PLACEHOLDERS.search(passage):
        violations.append("Detected broken cloze placeholders or empty link brackets")
        quality_score -= 20

    # Check 2: Task Integrity
    is_mcq = skill in ("reading", "listening") or "mcq" in task_code or "mcm" in task_code or len(options) > 0
    if is_mcq:
        valid_opts = [str(o).strip() for o in options if str(o).strip()]
        if len(valid_opts) < 3:
            violations.append(f"Incomplete options array ({len(valid_opts)} valid options; min 3 required)")
            quality_score -= 35

    # Picture Speaking Tasks
    is_picture = (
        (exam_type == "celpip" and ("s3" in task_code or "s4" in task_code or task_code in ("3", "4")))
        or (is_pte and ("di" in task_code or "describe_image" in task_code))
    )
    if is_picture:
        has_img = bool(content.get("image_url") or (q.get("metadata") or {}).get("image_url"))
        has_chart = bool(content.get("chart_data"))
        if not has_img and not has_chart:
            violations.append("Picture speaking task missing image_url or chart_data")
            quality_score -= 30

    # Scoring & Auto-Tagging
    if not sample_answer:
        recommendations.append("Missing high-scoring model answer")
        quality_score -= 10

    quality_score = max(0, min(100, quality_score))
    is_faulty = len(violations) > 0 or quality_score < 70

    status = "quarantined" if is_faulty else "published"
    if q.get("status") == "archived":
        status = "archived"

    is_pred = bool(q.get("is_prediction") or (q.get("metadata") or {}).get("is_prediction"))
    curation_tier = "Standard"
    if not is_faulty:
        if is_pte and is_pred:
            curation_tier = "Predicted"
        elif quality_score >= 85 and len(sample_answer) > 40 and len(main_text) >= 70:
            curation_tier = "Official Replica"

    audit_notes = (
        f"❌ Quarantine: {'; '.join(violations)}"
        if is_faulty
        else f"✅ Approved ({curation_tier}) - Quality: {quality_score}/100"
    )

    return {
        "id": q.get("id"),
        "title": title,
        "exam_type": exam_type,
        "skill": skill,
        "task_code": task_code,
        "status": status,
        "curation_tier": curation_tier,
        "quality_score": quality_score,
        "audit_notes": audit_notes,
        "violations": violations,
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    print("=" * 70)
    print("  AUTOMATED QA, QUARANTINE & CURATION PIPELINE  ")
    print("  Target Table: exam_questions  ")
    print("=" * 70)

    # Check mock data file as reference testbed
    mock_file = os.path.join(os.path.dirname(__file__), "..", "src", "data", "mock-questions.json")
    if not os.path.exists(mock_file):
        print(f"Error: Reference questions file not found at {mock_file}")
        sys.exit(1)

    with open(mock_file, "r", encoding="utf-8") as f:
        questions = json.load(f)

    print(f"Loaded {len(questions)} question items for QA analysis.\n")

    results = [audit_question(q) for q in questions]

    published = [r for r in results if r["status"] == "published"]
    quarantined = [r for r in results if r["status"] == "quarantined"]
    replicas = [r for r in results if r["curation_tier"] == "Official Replica"]
    predicted = [r for r in results if r["curation_tier"] == "Predicted"]

    print("📊 Audit Summary:")
    print(f"  • Total Evaluated:     {len(results)}")
    print(f"  • Published (Passed):  {len(published)} ({len(published)/len(results)*100:.1f}%)")
    print(f"  • Quarantined (Held):  {len(quarantined)} ({len(quarantined)/len(results)*100:.1f}%)")
    print(f"  • Official Replicas:   {len(replicas)}")
    print(f"  • Predicted (PTE):     {len(predicted)}")

    if quarantined:
        print("\n⚠️ Quarantined Items Sample (Top 5):")
        for q in quarantined[:5]:
            print(f"  - [{q['exam_type'].upper()}:{q['skill']}] {q['title']} (#{q['id']})")
            print(f"    Notes: {q['audit_notes']}")

    print("\n✅ QA Pipeline execution completed successfully.")


if __name__ == "__main__":
    main()
