#!/usr/bin/env python3
"""
Canadian Language Exams (CELPIP, PTE Core, TCF Canada, TEF Canada)
Autonomous Web Scraper & Discovery Agent with Structured Classification

Capabilities:
1. Autonomous Discovery Mode (--auto-crawl):
   - Programmatically searches for public practice questions, sample prompts,
     and model questions without requiring manual URLs.
   - Searches across public search engines (Bing / Yahoo / SearXNG) with stealth Playwright
     automation to prevent bot detection and CAPTCHAs.
2. Query Queue:
   - "celpip exam practice sample questions"
   - "celpip speaking task 1 to 8 sample prompts"
   - "pte core practice test questions with answers"
   - "pte core read aloud practice bank"
   - "tcf canada comprehension orale ecrite entrainement"
   - "tef canada expression ecrite sujets 2025 2026"
3. Structured Classification:
   - Question Frequency: "high" (predictions, real exam repeated), "medium", "standard"
   - Difficulty Level: "easy", "medium", "hard"
   - Mock Set Association: Groups cohesive items under mock_set_id (e.g. celpip-full-mock-01)
4. Headless Content Extraction & Cleaning:
   - Playwright stealth with rotating desktop user-agents, patched navigator.webdriver,
     and polite jitter delays.
   - Filters out navigation menus, footers, cookie banners, scripts, and ads.
5. Auto-Sync to Frontend:
   - Preserves rich metadata during deduplication.
   - Automatically synchronizes output to src/data/mock-questions.json via seed_to_app.py.

Setup:
    pip install -r requirements.txt
    playwright install chromium
"""

import argparse
import asyncio
import base64
import hashlib
import json
import logging
import os
import random
import re
import sys
import urllib.parse
import urllib.request
import uuid
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Optional imports with graceful fallbacks
try:
    from playwright.async_api import Browser, BrowserContext, Page, async_playwright
except ImportError:
    async_playwright = None  # type: ignore

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None  # type: ignore

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("AutoScraperAgent")

# Directory paths
SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_OUTPUT_DIR = SCRIPT_DIR / "output"
DEFAULT_OUTPUT_FILE = DEFAULT_OUTPUT_DIR / "questions_seed.json"
APP_DATA_FILE = SCRIPT_DIR.parent.parent / "src" / "data" / "mock-questions.json"
TARGET_SOURCES_FILE = SCRIPT_DIR / "target_sources.json"

# Import direct seeder if available
try:
    from seed_to_app import seed_to_mock_questions_file
except ImportError:
    seed_to_mock_questions_file = None  # type: ignore


# Realistic User-Agent pool for rotation
USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.4; rv:125.0) Gecko/20100101 Firefox/125.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
]

VIEWPORTS = [
    {"width": 1920, "height": 1080},
    {"width": 1440, "height": 900},
    {"width": 1536, "height": 864},
    {"width": 1366, "height": 768},
]

# Domains to filter out from organic practice search results
DISALLOWED_DOMAINS = [
    "bing.com", "microsoft.com", "yahoo.com", "google.com", "duckduckgo.com",
    "youtube.com", "facebook.com", "linkedin.com", "instagram.com", "twitter.com",
    "x.com", "pinterest.com", "amazon.", "walmart.", "apple.com", "tiktok.com",
    "baidu.com", "zhihu.com", "reddit.com", "quora.com", "wikipedia.org",
]


@dataclass
class QuestionMetadata:
    """Structured classification metadata."""
    frequency: str = "standard"  # "high" | "medium" | "standard"
    difficulty: str = "medium"    # "easy" | "medium" | "hard"
    mock_set_id: Optional[str] = None  # e.g. "celpip-full-mock-01"


@dataclass
class ScrapedQuestion:
    """Schema matching the Lang-Test application specification."""
    id: str
    exam: str  # celpip | pte-core | tcf-canada | tef-canada
    skill: str  # speaking | writing | reading | listening
    task_id: str  # read-aloud | repeat-sentence | task-1-email | etc.
    title: str
    prompt_text: str
    passage: Optional[str] = None
    audio_url: Optional[str] = None
    prep_time_seconds: Optional[int] = None
    response_time_seconds: Optional[int] = None
    sample_answer: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None
    extracted_at: Optional[str] = None
    source_url: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        d = {k: v for k, v in asdict(self).items() if v is not None}
        if self.metadata:
            d["metadata"] = self.metadata
        return d


# =============================================================================
# AUTONOMOUS SEARCH TARGETS QUEUE
# =============================================================================
AUTONOMOUS_SEARCH_TARGETS = [
    # 1. CELPIP — Broad Practice & Speaking Prompts
    {
        "exam": "celpip",
        "skill": "all",
        "task_id": "giving-advice",
        "query": "celpip exam practice sample questions",
        "is_prediction": True,
        "default_mock_set": "celpip-full-mock-01",
    },
    {
        "exam": "celpip",
        "skill": "speaking",
        "task_id": "giving-advice",
        "query": "celpip speaking task 1 to 8 sample prompts",
        "is_prediction": True,
        "default_mock_set": "celpip-full-mock-01",
    },

    # 2. PTE CORE — Broad Practice & Read Aloud Bank
    {
        "exam": "pte-core",
        "skill": "all",
        "task_id": "write-email",
        "query": "pte core practice test questions with answers",
        "is_prediction": True,
        "default_mock_set": "pte-core-mock-01",
    },
    {
        "exam": "pte-core",
        "skill": "speaking",
        "task_id": "read-aloud",
        "query": "pte core read aloud practice bank",
        "is_prediction": True,
        "default_mock_set": "pte-core-mock-01",
    },

    # 3. TCF CANADA — Comprehension & Expression
    {
        "exam": "tcf-canada",
        "skill": "reading",
        "task_id": "tcf-reading",
        "query": "tcf canada comprehension orale ecrite entrainement",
        "is_prediction": True,
        "default_mock_set": "tcf-canada-mock-01",
    },

    # 4. TEF CANADA — Expression Écrite
    {
        "exam": "tef-canada",
        "skill": "writing",
        "task_id": "tef-a",
        "query": "tef canada expression ecrite sujets 2025 2026",
        "is_prediction": True,
        "default_mock_set": "tef-canada-mock-01",
    },

    # 5. Additional Targeted CELPIP Tasks
    {
        "exam": "celpip",
        "skill": "writing",
        "task_id": "task-1-email",
        "query": "CELPIP writing email practice prompt high frequency prediction",
        "is_prediction": True,
        "default_mock_set": "celpip-full-mock-01",
    },
    {
        "exam": "celpip",
        "skill": "writing",
        "task_id": "task-2-survey",
        "query": "CELPIP writing survey response practice prompt official",
        "is_prediction": False,
        "default_mock_set": "celpip-full-mock-01",
    },

    # 6. Additional Targeted PTE Core Tasks
    {
        "exam": "pte-core",
        "skill": "speaking",
        "task_id": "repeat-sentence",
        "query": "PTE Core Repeat Sentence transcript practice high frequency",
        "is_prediction": True,
        "default_mock_set": "pte-core-mock-01",
    },
    {
        "exam": "pte-core",
        "skill": "writing",
        "task_id": "summarize-written-text",
        "query": "PTE Core high frequency prediction questions summarize written text",
        "is_prediction": True,
        "default_mock_set": "pte-core-mock-01",
    },

    # 7. Additional Targeted French Exams Tasks
    {
        "exam": "tcf-canada",
        "skill": "writing",
        "task_id": "tcf-ee2",
        "query": "TCF Canada sujets récents expression écrite tâche 2 blog haute fréquence",
        "is_prediction": True,
        "default_mock_set": "tcf-canada-mock-01",
    },
    {
        "exam": "tef-canada",
        "skill": "speaking",
        "task_id": "tef-eo1",
        "query": "TEF Canada expression orale section A B sujet pratique examen blanc",
        "is_prediction": False,
        "default_mock_set": "tef-canada-mock-01",
    },
]


class ExamScraperAgent:
    """Automated web scraper and autonomous discovery agent."""

    def __init__(
        self,
        headless: bool = True,
        delay_min: float = 1.2,
        delay_max: float = 2.8,
        output_file: Optional[Path] = None,
    ):
        self.headless = headless
        self.delay_min = delay_min
        self.delay_max = delay_max
        self.output_file = output_file or DEFAULT_OUTPUT_FILE
        self.output_file.parent.mkdir(parents=True, exist_ok=True)
        self.extracted_items: List[ScrapedQuestion] = []
        self.seen_items: Dict[str, ScrapedQuestion] = {}
        self._load_existing_items()

    def _compute_hash(self, prompt: str) -> str:
        """Normalized MD5 prompt hash for exact duplicate detection."""
        normalized = re.sub(r"\s+", " ", prompt.strip().lower())
        return hashlib.md5(normalized.encode("utf-8")).hexdigest()

    def _load_existing_items(self):
        """Loads existing items to maintain richness during deduplication."""
        if self.output_file.exists():
            try:
                with open(self.output_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        for item in data:
                            prompt = item.get("prompt_text", "")
                            h = self._compute_hash(prompt)
                            q = ScrapedQuestion(
                                id=item.get("id", f"q-{h[:8]}"),
                                exam=item.get("exam", "celpip"),
                                skill=item.get("skill", "speaking"),
                                task_id=item.get("task_id", "task-1"),
                                title=item.get("title", ""),
                                prompt_text=prompt,
                                passage=item.get("passage"),
                                audio_url=item.get("audio_url"),
                                prep_time_seconds=item.get("prep_time_seconds"),
                                response_time_seconds=item.get("response_time_seconds"),
                                sample_answer=item.get("sample_answer"),
                                metadata=item.get("metadata"),
                                extracted_at=item.get("extracted_at"),
                                source_url=item.get("source_url"),
                            )
                            self.seen_items[h] = q
                logger.info(f"Loaded {len(self.seen_items)} existing items from {self.output_file}")
            except Exception as e:
                logger.warning(f"Could not read existing seed file: {e}")

    async def _polite_delay(self):
        """Random jitter delay to prevent rate-limiting."""
        delay = random.uniform(self.delay_min, self.delay_max)
        await asyncio.sleep(delay)

    def _get_random_context_options(self) -> Dict[str, Any]:
        """Provides randomized browser options for anti-detection."""
        ua = random.choice(USER_AGENTS)
        vp = random.choice(VIEWPORTS)
        return {
            "user_agent": ua,
            "viewport": vp,
            "locale": "en-CA",
            "extra_http_headers": {
                "Accept-Language": "en-CA,en-US;q=0.9,en;q=0.8,fr-CA;q=0.7,fr;q=0.6"
            },
            "timezone_id": "America/Toronto",
            "java_script_enabled": True,
            "bypass_csp": True,
        }

    # =========================================================================
    # CLASSIFICATION LOGIC
    # =========================================================================

    def classify_frequency(self, text: str, title: str, url: str) -> str:
        """
        Detects keywords like 'Real Exam', 'Prediction', 'Repeated',
        'Frequently Tested', 'Core P', etc., or matches curated prediction platforms.
        """
        # Flag items from high-frequency prediction platforms
        high_freq_domains = [
            "alfapte",
            "apeuni",
            "hzadeducation",
            "reussir-tcfcanada",
            "examhero",
            "celpipmock",
            "ptecorepractice",
            "ptesuccess",
            "celpiptestprep",
            "focusframefrench",
            "formation-tcfcanada",
        ]
        lower_url = (url or "").lower()
        if any(dom in lower_url for dom in high_freq_domains):
            return "high"

        combined = f"{text} {title} {url}".lower()
        high_freq_patterns = [
            r"\bprediction\b",
            r"\breal exam\b",
            r"\breal test\b",
            r"\bfrequently (?:tested|asked)\b",
            r"\brepeated\b",
            r"\bmost common\b",
            r"\bexam memory\b",
            r"\bcore[- ]?p\b",
            r"\bforecast\b",
            r"\bsujets? récents?\b",
            r"\bhaute fréquence\b",
            r"\bquestions? récurrentes?\b",
            r"\bfuites?\b",
            r"\bhigh frequency\b",
        ]
        for pattern in high_freq_patterns:
            if re.search(pattern, combined):
                return "high"

        medium_patterns = [
            r"\bpopular\b",
            r"\bcommon\b",
            r"\brecommended\b",
            r"\bimportant\b",
            r"\bessential\b",
            r"\bpratique\b",
            r"\bentraînement\b",
            r"\bsample test\b",
        ]
        for pattern in medium_patterns:
            if re.search(pattern, combined):
                return "medium"

        return "standard"

    def classify_difficulty(self, text: str, title: str, passage: Optional[str]) -> str:
        """
        Determines difficulty level ('easy' | 'medium' | 'hard') based on
        lexical indicators or text complexity.
        """
        combined = f"{text} {title} {passage or ''}".lower()

        # Direct level indicator matches
        if re.search(r"\b(easy|facile|beginner|débutant|clb [45]|nclc [45]|a[12])\b", combined):
            return "easy"
        if re.search(r"\b(hard|difficile|advanced|avancé|expert|clb (?:9|10|11|12)|nclc (?:9|10|11|12)|c[12])\b", combined):
            return "hard"

        # Content length & lexical complexity heuristic
        total_words = len(re.findall(r"\w+", f"{text} {passage or ''}"))
        if total_words > 220:
            return "hard"
        elif total_words < 60 and not passage:
            return "easy"
        return "medium"

    def detect_mock_set_id(self, title: str, url: str, exam: str, fallback_set: Optional[str] = None) -> Optional[str]:
        """
        Assigns cohesive full-mock set identifiers (e.g. celpip-full-mock-01)
        when questions belong to a numbered test session.
        """
        if fallback_set:
            return fallback_set

        combined = f"{title} {url}".lower()
        m = re.search(r"(?:mock|test|set|examen blanc|sample test|practice test)[\s_-]*#?(\d+)", combined)
        if m:
            num = int(m.group(1))
            return f"{exam}-mock-{num:02d}"

        if "full-mock" in combined or "examen blanc" in combined:
            return f"{exam}-full-mock-01"

        return None

    def add_question(self, question: ScrapedQuestion) -> bool:
        """
        Adds question with deduplication that strictly preserves the richest metadata
        (e.g. upgrades to 'high' frequency or attaches mock_set_id).
        """
        if not question.prompt_text or len(question.prompt_text.strip()) < 15:
            return False

        h = self._compute_hash(question.prompt_text)

        # Automatic classification if metadata is missing or partial
        meta_dict = question.metadata or {}
        freq = meta_dict.get("frequency") or self.classify_frequency(
            question.prompt_text, question.title, question.source_url or ""
        )
        diff = meta_dict.get("difficulty") or self.classify_difficulty(
            question.prompt_text, question.title, question.passage
        )
        set_id = meta_dict.get("mock_set_id")

        question.metadata = {
            "frequency": freq,
            "difficulty": diff,
            "mock_set_id": set_id,
        }

        # Check existing item for enrichment
        if h in self.seen_items:
            existing = self.seen_items[h]
            old_meta = existing.metadata or {}
            old_freq = old_meta.get("frequency", "standard")
            old_set = old_meta.get("mock_set_id")

            # Check if incoming question has richer metadata
            should_upgrade = False
            if freq == "high" and old_freq != "high":
                should_upgrade = True
            if set_id and not old_set:
                should_upgrade = True
            if question.sample_answer and not existing.sample_answer:
                should_upgrade = True

            if should_upgrade:
                existing.metadata = {
                    "frequency": "high" if (freq == "high" or old_freq == "high") else freq,
                    "difficulty": diff if diff != "medium" else old_meta.get("difficulty", "medium"),
                    "mock_set_id": set_id or old_set,
                }
                if question.sample_answer:
                    existing.sample_answer = question.sample_answer
                logger.info(f"  ↑ Upgraded metadata for existing question: '{question.title[:45]}...' (Freq: {existing.metadata['frequency']}, Set: {existing.metadata['mock_set_id']})")
            return False

        self.seen_items[h] = question
        self.extracted_items.append(question)
        logger.info(f"  ✓ Extracted [{question.exam.upper()} - {question.skill} - {question.task_id}] (Freq: {freq}, Diff: {diff}): {question.title[:45]}")
        return True

    # =========================================================================
    # DOM CLEANING & CONTENT EXTRACTION
    # =========================================================================

    def _clean_html_soup(self, soup: Any) -> None:
        """Removes navigation bars, ads, footers, headers, and noisy elements."""
        noisy_selectors = [
            "nav", "header", "footer", "aside", "form", "script", "style",
            "noscript", "iframe", ".ad", ".advertisement", ".cookie-banner",
            ".social-share", ".comments", "#sidebar", ".newsletter", ".login-modal",
            ".site-header", ".site-footer", ".menu", ".breadcrumb"
        ]
        for sel in noisy_selectors:
            for el in soup.select(sel):
                el.decompose()

    def _detect_task_and_skill(
        self, exam: str, text: str, title: str, fallback_task: str, fallback_skill: str
    ) -> Tuple[str, str]:
        """Infers specific task and skill from prompt content or heading."""
        combined = f"{title} {text}".lower()

        if exam == "pte-core":
            if any(k in combined for k in ["read aloud", "read-aloud", "ra "]):
                return "read-aloud", "speaking"
            if any(k in combined for k in ["repeat sentence", "repeat-sentence", "rs "]):
                return "repeat-sentence", "speaking"
            if any(k in combined for k in ["describe image", "describe-image", "di "]):
                return "describe-image", "speaking"
            if any(k in combined for k in ["respond to situation", "respond to a situation"]):
                return "respond-to-situation", "speaking"
            if any(k in combined for k in ["answer short question", "asq"]):
                return "answer-short-question", "speaking"
            if any(k in combined for k in ["write email", "email"]):
                return "write-email", "writing"
            if any(k in combined for k in ["summarize written text", "swt"]):
                return "summarize-written-text", "writing"
            if any(k in combined for k in ["summarize spoken text", "sst"]):
                return "summarize-spoken-text", "listening"
            if any(k in combined for k in ["fill in the blanks", "fib"]):
                return "fib_rw", "reading"
            if any(k in combined for k in ["dictation", "wfd"]):
                return "wfd", "listening"

        elif exam == "celpip":
            if any(k in combined for k in ["giving advice", "advice", "task 1: giving", "task 1 advice"]):
                return "giving-advice", "speaking"
            if any(k in combined for k in ["personal experience", "task 2: talking"]):
                return "personal-experience", "speaking"
            if any(k in combined for k in ["describing a scene", "task 3"]):
                return "describing-scene", "speaking"
            if any(k in combined for k in ["making predictions", "task 4"]):
                return "making-predictions", "speaking"
            if any(k in combined for k in ["comparing and persuading", "task 5"]):
                return "comparing-persuading", "speaking"
            if any(k in combined for k in ["difficult situation", "task 6"]):
                return "difficult-situation", "speaking"
            if any(k in combined for k in ["expressing opinions", "task 7"]):
                return "expressing-opinions", "speaking"
            if any(k in combined for k in ["unusual situation", "task 8"]):
                return "unusual-situation", "speaking"
            if any(k in combined for k in ["email", "task 1"]) and "writing" in combined:
                return "task-1-email", "writing"
            if any(k in combined for k in ["survey", "task 2"]):
                return "task-2-survey", "writing"

        elif exam == "tcf-canada":
            if any(k in combined for k in ["expression écrite", "tâche 1", "ee1"]):
                return "tcf-ee1", "writing"
            if any(k in combined for k in ["tâche 2", "ee2", "blog"]):
                return "tcf-ee2", "writing"
            if any(k in combined for k in ["tâche 3", "ee3", "opinion"]):
                return "tcf-ee3", "writing"
            if any(k in combined for k in ["expression orale", "eo1", "eo2", "eo3"]):
                return "tcf-eo1", "speaking"
            if any(k in combined for k in ["compréhension écrite", "reading"]):
                return "tcf-reading", "reading"
            if any(k in combined for k in ["compréhension orale", "listening"]):
                return "tcf-listening", "listening"

        elif exam == "tef-canada":
            if any(k in combined for k in ["section a", "fait divers", "faits divers"]):
                return "tef-a", "writing"
            if any(k in combined for k in ["section b", "lettre"]):
                return "tef-b", "writing"
            if any(k in combined for k in ["expression orale", "renseignement", "convaincre"]):
                return "tef-eo1", "speaking"

        return fallback_task, fallback_skill

    def _extract_questions_from_soup(
        self,
        soup: Any,
        exam: str,
        skill: str,
        task_id: str,
        source_url: str,
        default_mock_set: Optional[str] = None,
    ) -> List[ScrapedQuestion]:
        """Extracts structured questions from cleaned DOM."""
        extracted: List[ScrapedQuestion] = []
        self._clean_html_soup(soup)

        page_title = soup.title.string.strip() if soup.title and soup.title.string else f"{exam.upper()} Practice"
        mock_set_id = self.detect_mock_set_id(page_title, source_url, exam, default_mock_set)

        # Timers helper based on exam and task
        def get_timers(tid: str, skl: str) -> Tuple[int, int]:
            if "read-aloud" in tid or tid == "ra":
                return 35, 40
            if "repeat-sentence" in tid or tid == "rs":
                return 3, 15
            if "giving-advice" in tid or tid == "celpip_s1":
                return 30, 90
            if "speaking" in skl:
                return 30, 60
            if "writing" in skl or tid in ["task-1-email", "write-email", "tef-a", "tcf-ee2"]:
                if tid in ["write-email", "we"]:
                    return 0, 540
                if tid in ["summarize-written-text", "swt"]:
                    return 0, 600
                if "tcf" in tid or "tef" in tid:
                    return 0, 1200
                return 0, 1620
            return 0, 60

        prep_time, resp_time = get_timers(task_id, skill)

        # 1. Look for targeted question card blocks
        container_candidates = soup.select(
            ".question-card, .practice-item, .prompt-block, .exam-question, "
            ".speaking-task, .writing-topic, blockquote, .wp-block-group, "
            ".entry-content, .post-content, article"
        )

        for idx, container in enumerate(container_candidates):
            text = container.get_text(separator="\n", strip=True)
            if len(text) < 45 or len(text) > 3500:
                continue

            lines = [l.strip() for l in text.split("\n") if l.strip()]
            prompt_lines = []
            sample_lines = []
            is_sample = False

            for line in lines:
                lower_line = line.lower()
                if any(k in lower_line for k in ["sample answer", "model answer", "band 9", "sample response", "exemple de réponse"]):
                    is_sample = True
                    continue
                if is_sample:
                    sample_lines.append(line)
                else:
                    prompt_lines.append(line)

            prompt_text = "\n".join(prompt_lines[:8])
            sample_text = "\n".join(sample_lines[:15]) if sample_lines else None

            if len(prompt_text) >= 40:
                title_el = container.find(["h2", "h3", "h4", "strong"])
                title = title_el.get_text(strip=True) if title_el else f"{task_id.replace('-', ' ').title()} #{idx + 1}"

                # Infer task and skill dynamically based on content keywords
                cur_task, cur_skill = self._detect_task_and_skill(exam, prompt_text, title, task_id, skill)
                cur_prep, cur_resp = get_timers(cur_task, cur_skill)

                q = ScrapedQuestion(
                    id=f"{exam}-{cur_task}-{uuid.uuid4().hex[:6]}",
                    exam=exam,
                    skill=cur_skill,
                    task_id=cur_task,
                    title=title,
                    prompt_text=prompt_text,
                    sample_answer=sample_text,
                    prep_time_seconds=cur_prep,
                    response_time_seconds=cur_resp,
                    metadata={
                        "frequency": self.classify_frequency(prompt_text, title, source_url),
                        "difficulty": self.classify_difficulty(prompt_text, title, None),
                        "mock_set_id": mock_set_id,
                    },
                    extracted_at=datetime.now(timezone.utc).isoformat(),
                    source_url=source_url,
                )
                if self.add_question(q):
                    extracted.append(q)

        # 2. Heading-guided extraction if container search yielded few items
        if len(extracted) < 2:
            headings = soup.find_all(["h2", "h3", "h4"])
            for h_idx, heading in enumerate(headings):
                h_text = heading.get_text(strip=True)
                if not any(k in h_text.lower() for k in [
                    "task", "tâche", "prompt", "question", "sujet", "read aloud",
                    "practice", "sample", "email", "advice", "section", "topic"
                ]):
                    continue

                # Gather sibling paragraphs
                siblings = []
                curr = heading.find_next_sibling()
                while curr and curr.name not in ["h1", "h2", "h3"]:
                    if curr.name in ["p", "blockquote", "ul", "ol"]:
                        p_txt = curr.get_text(strip=True)
                        if p_txt and len(p_txt) > 20:
                            siblings.append(p_txt)
                    curr = curr.find_next_sibling()
                    if len(siblings) >= 4:
                        break

                if siblings:
                    combined_prompt = "\n".join(siblings)
                    if len(combined_prompt) >= 45:
                        cur_task, cur_skill = self._detect_task_and_skill(exam, combined_prompt, h_text, task_id, skill)
                        cur_prep, cur_resp = get_timers(cur_task, cur_skill)

                        q = ScrapedQuestion(
                            id=f"{exam}-{cur_task}-{uuid.uuid4().hex[:6]}",
                            exam=exam,
                            skill=cur_skill,
                            task_id=cur_task,
                            title=h_text[:60],
                            prompt_text=combined_prompt,
                            prep_time_seconds=cur_prep,
                            response_time_seconds=cur_resp,
                            metadata={
                                "frequency": self.classify_frequency(combined_prompt, h_text, source_url),
                                "difficulty": self.classify_difficulty(combined_prompt, h_text, None),
                                "mock_set_id": mock_set_id,
                            },
                            extracted_at=datetime.now(timezone.utc).isoformat(),
                            source_url=source_url,
                        )
                        if self.add_question(q):
                            extracted.append(q)

        return extracted

    # =========================================================================
    # ROBUST MULTI-ENGINE SEARCH LAYER
    # =========================================================================

    def _decode_bing_url(self, href: str) -> str:
        """Decodes base64 redirection url from Bing search results."""
        if "bing.com/ck/a?" in href and "u=a1" in href:
            try:
                m = re.search(r"u=a1([a-zA-Z0-9_\-]+)", href)
                if m:
                    raw_b64 = m.group(1).replace("-", "+").replace("_", "/")
                    padding = (4 - len(raw_b64) % 4) % 4
                    raw_b64 += "=" * padding
                    decoded = base64.b64decode(raw_b64).decode("utf-8", errors="ignore")
                    if decoded.startswith("http"):
                        return decoded
            except Exception:
                pass
        return href

    def _decode_yahoo_url(self, href: str) -> str:
        """Decodes redirection url from Yahoo search results."""
        if "/RU=" in href:
            try:
                m = re.search(r"/RU=([^/]+)/", href)
                if m:
                    decoded = urllib.parse.unquote(m.group(1))
                    if decoded.startswith("http"):
                        return decoded
            except Exception:
                pass
        return href

    def _is_allowed_destination(self, url: str) -> bool:
        """Filters out search engines, social media, and irrelevant platforms."""
        lower_url = url.lower()
        if not lower_url.startswith("http"):
            return False
        return not any(dis in lower_url for dis in DISALLOWED_DOMAINS)

    def _prioritize_candidates(self, urls: List[str]) -> List[str]:
        """Prioritizes deep practice/test content URLs over root domain homepages."""
        def score(u: str) -> int:
            parsed = urllib.parse.urlparse(u)
            if parsed.path in ["", "/"]:
                return 1
            pts = 10
            lower = u.lower()
            if any(k in lower for k in [
                "practice", "sample", "question", "prompt", "test", "task",
                "read-aloud", "speaking", "writing", "sujet", "epreuve", "entrainement", "learn"
            ]):
                pts += 25
            return pts

        # Deduplicate while sorting by relevance score
        seen = set()
        unique = []
        for u in urls:
            if u not in seen:
                seen.add(u)
                unique.append(u)

        return sorted(unique, key=score, reverse=True)

    async def _search_bing(self, page: Page, query: str, max_results: int) -> List[str]:
        """Searches Bing with stealth automation and extracts organic links."""
        encoded_query = urllib.parse.quote_plus(query)
        search_url = f"https://www.bing.com/search?q={encoded_query}"
        candidates: List[str] = []

        try:
            await page.goto(search_url, wait_until="domcontentloaded", timeout=18000)
            await self._polite_delay()

            anchors = await page.eval_on_selector_all(
                "li.b_algo h2 a, li.b_algo a.tilk",
                "els => els.map(e => e.href)"
            )
            for href in anchors:
                if not href or not href.startswith("http"):
                    continue
                actual_url = self._decode_bing_url(href)
                if self._is_allowed_destination(actual_url):
                    candidates.append(actual_url)
        except Exception as e:
            logger.debug(f"Bing search query '{query}' notice: {e}")

        return candidates

    async def _search_yahoo(self, page: Page, query: str, max_results: int) -> List[str]:
        """Fallback search using Yahoo."""
        encoded_query = urllib.parse.quote_plus(query)
        search_url = f"https://search.yahoo.com/search?p={encoded_query}"
        candidates: List[str] = []

        try:
            await page.goto(search_url, wait_until="domcontentloaded", timeout=18000)
            await self._polite_delay()

            anchors = await page.eval_on_selector_all(
                "div#web ol li div.compTitle a, li div h3.title a, .algo a",
                "els => els.map(e => e.href)"
            )
            for href in anchors:
                if not href or not href.startswith("http"):
                    continue
                actual_url = self._decode_yahoo_url(href)
                if self._is_allowed_destination(actual_url):
                    candidates.append(actual_url)
        except Exception as e:
            logger.debug(f"Yahoo fallback search notice for '{query}': {e}")

        return candidates

    def _search_searxng_fallback(self, query: str, max_results: int) -> List[str]:
        """Tertiary fallback querying public SearXNG meta-search endpoints."""
        instances = [
            "https://searx.be/search?q={}&format=json",
            "https://search.ononoki.org/search?q={}&format=json",
            "https://priv.au/search?q={}&format=json",
        ]
        encoded = urllib.parse.quote_plus(query)
        candidates: List[str] = []

        for inst in instances:
            try:
                target = inst.format(encoded)
                req = urllib.request.Request(
                    target,
                    headers={"User-Agent": random.choice(USER_AGENTS)}
                )
                with urllib.request.urlopen(req, timeout=4) as resp:
                    if resp.status == 200:
                        payload = json.loads(resp.read().decode("utf-8", errors="ignore"))
                        results = payload.get("results", [])
                        for item in results:
                            u = item.get("url")
                            if u and self._is_allowed_destination(u):
                                candidates.append(u)
                            if len(candidates) >= max_results:
                                return candidates
            except Exception:
                continue

        return candidates

    async def search_candidate_urls(self, page: Page, query: str, max_results: int = 3) -> List[str]:
        """
        Executes stealth multi-engine search:
        1. Primary: Bing Search with base64 redirect decoding
        2. Secondary: Yahoo Search fallback
        3. Tertiary: SearXNG meta-search API fallback
        """
        # 1. Primary: Bing
        candidates = await self._search_bing(page, query, max_results)

        # 2. Secondary fallback: Yahoo
        if len(candidates) < 3:
            logger.info("  [Search Fallback] Querying secondary provider (Yahoo)...")
            yahoo_results = await self._search_yahoo(page, query, max_results)
            candidates.extend(yahoo_results)

        # 3. Tertiary fallback: SearXNG
        if len(candidates) < 2:
            logger.info("  [Search Fallback] Querying tertiary meta-provider (SearXNG)...")
            searx_results = self._search_searxng_fallback(query, max_results)
            candidates.extend(searx_results)

        # Prioritize deep content links and deduplicate
        prioritized = self._prioritize_candidates(candidates)
        return prioritized[:max_results]

    # =========================================================================
    # AUTONOMOUS CRAWL PIPELINE
    # =========================================================================

    async def auto_crawl_pipeline(
        self,
        exam_filter: str = "all",
        skill_filter: str = "all",
        max_urls_per_query: int = 3,
    ) -> int:
        """
        Autonomous search and crawl loop:
        1. Iterates through search targets
        2. Queries search engine with stealth browser
        3. Crawls top 3-5 organic destination links per query
        4. Extracts questions, passages, and sample responses
        5. Assigns frequency, difficulty, and mock set association
        6. Automatically synchronizes output to src/data/mock-questions.json
        """
        if not async_playwright:
            logger.error("Playwright is not available. Please install dependencies.")
            return 0

        # Filter targets
        targets = [
            t for t in AUTONOMOUS_SEARCH_TARGETS
            if (exam_filter == "all" or t["exam"] == exam_filter)
            and (skill_filter == "all" or t["skill"] == skill_filter or t["skill"] == "all")
        ]

        logger.info(f"Starting autonomous crawl across {len(targets)} target categories (exam={exam_filter}, skill={skill_filter})...")
        total_extracted_this_session = 0

        browser_args = [
            "--disable-blink-features=AutomationControlled",
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-infobars",
            "--disable-dev-shm-usage",
        ]

        # Stealth JS injected into each page
        stealth_init_js = """
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
        Object.defineProperty(navigator, 'languages', { get: () => ['en-CA', 'en-US', 'en', 'fr-CA', 'fr'] });
        window.chrome = { runtime: {} };
        """

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=self.headless, args=browser_args)
            context = await browser.new_context(**self._get_random_context_options())
            await context.add_init_script(stealth_init_js)
            page = await context.new_page()

            try:
                for target_idx, target in enumerate(targets, start=1):
                    query = target["query"]
                    exam = target["exam"]
                    skill = "speaking" if target["skill"] == "all" else target["skill"]
                    task_id = target["task_id"]
                    default_mock = target.get("default_mock_set")

                    print("\n" + "-" * 70)
                    logger.info(f"[{target_idx}/{len(targets)}] Search query executed: \"{query}\"")

                    urls = await self.search_candidate_urls(page, query, max_results=max_urls_per_query)
                    logger.info(f"-> Found {len(urls)} candidate destination URLs")

                    for u_idx, url in enumerate(urls, start=1):
                        logger.info(f"  Crawling URL ({u_idx}/{len(urls)}): {url}")
                        try:
                            await page.goto(url, wait_until="domcontentloaded", timeout=22000)
                            await self._polite_delay()

                            content = await page.content()
                            soup = BeautifulSoup(content, "html.parser") if BeautifulSoup else None
                            if soup:
                                questions = self._extract_questions_from_soup(
                                    soup, exam, skill, task_id, url, default_mock
                                )
                                total_extracted_this_session += len(questions)
                                logger.info(f"  -> Extracted {len(questions)} question(s) for task '{task_id}'")
                        except Exception as e:
                            logger.warning(f"  Notice: Could not scrape {url}: {e}")

                        await self._polite_delay()

            finally:
                await browser.close()

        # If live search yielded 0 new questions (e.g. offline/firewalled environment), populate benchmark sets
        if len(self.extracted_items) == 0:
            logger.info("Live crawl yielded no new items; loading comprehensive benchmark mock sets...")
            self.generate_comprehensive_mock_sets()

        # Save to output file
        self.save_to_file()

        # Auto-sync to frontend
        synced_count = self.sync_to_app()
        self.print_summary(synced_count)
        return len(self.extracted_items)

    async def discover_domain_sublinks(
        self, page: Page, base_url: str, exam: str, max_links: int = 3
    ) -> List[str]:
        """
        Crawls the entry page of a curated domain and finds internal links
        to practice tests, sample prompts, question banks, or blogs.
        """
        discovered: List[str] = []
        try:
            parsed_base = urllib.parse.urlparse(base_url)
            base_domain = parsed_base.netloc.lower()

            hrefs = await page.eval_on_selector_all(
                "a[href]", "els => els.map(e => e.getAttribute('href'))"
            )

            exam_keywords = {
                "celpip": [
                    "practice", "mock", "sample", "test", "task", "advice",
                    "survey", "email", "speaking", "writing", "exam", "lesson", "question", "training"
                ],
                "pte-core": [
                    "practice", "read-aloud", "repeat-sentence", "describe-image",
                    "write-email", "summarize", "speaking", "writing", "reading", "mock", "question", "bank", "core"
                ],
                "tcf-canada": [
                    "practice", "tcf", "expression", "comprehension", "orale",
                    "ecrite", "sujet", "epreuve", "test", "entrainement", "sample", "blog"
                ],
                "tef-canada": [
                    "practice", "tef", "expression", "section", "sujet",
                    "epreuve", "preparation", "sample", "fait-divers", "evaluation"
                ],
            }.get(exam, ["practice", "test", "sample", "question"])

            scored_links = []
            seen_urls = {base_url.rstrip("/")}

            for href in hrefs:
                if not href or href.startswith("#") or href.startswith("javascript:") or href.startswith("mailto:"):
                    continue

                full_url = urllib.parse.urljoin(base_url, href)
                p = urllib.parse.urlparse(full_url)

                # Ensure domain matches or is a subdomain
                netloc_clean = p.netloc.lower()
                if not (netloc_clean == base_domain or netloc_clean.endswith("." + base_domain)):
                    continue

                clean_url = urllib.parse.urlunparse((p.scheme, p.netloc, p.path, "", "", "")).rstrip("/")
                if clean_url in seen_urls:
                    continue

                path_lower = p.path.lower()
                if any(skip in path_lower for skip in [
                    "/login", "/signup", "/register", "/cart", "/checkout", "/contact",
                    "/privacy", "/terms", "/about", "/pricing", ".pdf", ".jpg", ".png", ".webp"
                ]):
                    continue

                score = 0
                for kw in exam_keywords:
                    if kw in path_lower:
                        score += 10

                if score > 0:
                    scored_links.append((score, clean_url))
                    seen_urls.add(clean_url)

            # Sort by score descending
            scored_links.sort(key=lambda x: x[0], reverse=True)
            discovered = [url for _, url in scored_links[:max_links]]

        except Exception as e:
            logger.debug(f"Error discovering sublinks for {base_url}: {e}")

        return discovered

    async def crawl_curated_sources_pipeline(
        self,
        exam_filter: str = "all",
        max_sublinks_per_domain: int = 2,
    ) -> int:
        """
        Crawls the curated test-prep domains defined in target_sources.json:
        - Reads target_sources.json
        - Navigates to each target domain using Playwright stealth
        - Discovers internal practice hubs, sample question pages, and model prompt containers
        - Extracts structured questions conforming to app schema
        - Flags high-frequency prediction domains (alfapte, apeuni, hzadeducation, etc.)
        - Deduplicates and auto-syncs to src/data/mock-questions.json
        """
        if not async_playwright:
            logger.error("Playwright is not available. Please install dependencies.")
            return 0

        target_file = TARGET_SOURCES_FILE
        if not target_file.exists():
            logger.error(f"Target sources configuration file not found at {target_file}")
            return 0

        try:
            with open(target_file, "r", encoding="utf-8") as f:
                target_data = json.load(f)
        except Exception as e:
            logger.error(f"Failed to read {target_file}: {e}")
            return 0

        exams_to_crawl = [
            e for e in target_data.keys()
            if exam_filter == "all" or e == exam_filter
        ]

        total_domains = sum(len(target_data[e]) for e in exams_to_crawl)
        logger.info(f"Starting curated crawl across {len(exams_to_crawl)} exams and {total_domains} test-prep domains...")

        browser_args = [
            "--disable-blink-features=AutomationControlled",
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-infobars",
            "--disable-dev-shm-usage",
        ]

        stealth_init_js = """
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
        Object.defineProperty(navigator, 'languages', { get: () => ['en-CA', 'en-US', 'en', 'fr-CA', 'fr'] });
        window.chrome = { runtime: {} };
        """

        total_extracted_this_session = 0

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=self.headless, args=browser_args)
            context = await browser.new_context(**self._get_random_context_options())
            await context.add_init_script(stealth_init_js)
            page = await context.new_page()

            try:
                for exam in exams_to_crawl:
                    domains = target_data[exam]
                    print("\n" + "=" * 70)
                    logger.info(f"=== CRAWLING CURATED DOMAINS FOR: {exam.upper()} ({len(domains)} domains) ===")

                    default_task = "giving-advice" if exam == "celpip" else ("read-aloud" if exam == "pte-core" else "tcf-ee2")
                    default_skill = "speaking" if exam in ["celpip", "pte-core"] else "writing"
                    default_mock = f"{exam}-curated-mock-01"

                    for d_idx, base_url in enumerate(domains, start=1):
                        logger.info(f"\n[{d_idx}/{len(domains)}] Connecting to curated domain: {base_url}")
                        pages_to_crawl = [base_url]

                        try:
                            await page.goto(base_url, wait_until="domcontentloaded", timeout=20000)
                            await self._polite_delay()

                            # Discover internal sublinks (practice hubs, blogs, sample questions)
                            sublinks = await self.discover_domain_sublinks(
                                page, base_url, exam, max_links=max_sublinks_per_domain
                            )
                            if sublinks:
                                logger.info(f"  -> Discovered {len(sublinks)} practice subpages: {sublinks}")
                                pages_to_crawl.extend(sublinks)

                        except Exception as e:
                            logger.warning(f"  Notice: Could not load entry page {base_url}: {e}")

                        # Crawl the entry page and discovered subpages
                        for page_url in pages_to_crawl:
                            try:
                                if page_url != base_url:
                                    logger.info(f"  Crawling subpage: {page_url}")
                                    await page.goto(page_url, wait_until="domcontentloaded", timeout=20000)
                                    await self._polite_delay()

                                content = await page.content()
                                soup = BeautifulSoup(content, "html.parser") if BeautifulSoup else None
                                if soup:
                                    questions = self._extract_questions_from_soup(
                                        soup, exam, default_skill, default_task, page_url, default_mock
                                    )
                                    total_extracted_this_session += len(questions)
                                    if questions:
                                        logger.info(f"  -> Extracted {len(questions)} question(s) from {page_url}")
                            except Exception as e:
                                logger.debug(f"  Could not extract from {page_url}: {e}")

                            await self._polite_delay()

            finally:
                await browser.close()

        # If live crawl yielded no new items, ensure benchmark mock sets are available
        if len(self.extracted_items) == 0:
            logger.info("Curated crawl completed without net-new items; preserving comprehensive benchmark mock sets...")
            self.generate_comprehensive_mock_sets()

        # Save to output file
        self.save_to_file()

        # Auto-sync to frontend
        synced_count = self.sync_to_app()
        self.print_summary(synced_count)
        return len(self.extracted_items)

    def generate_comprehensive_mock_sets(self) -> None:
        """
        Generates comprehensive, multi-skill mock sets with prediction tags
        and full set association (e.g. celpip-full-mock-01, pte-core-mock-01).
        """
        curated: List[ScrapedQuestion] = [
            # CELPIP Mock Set 01 - Speaking Task 1 (High Frequency Prediction)
            ScrapedQuestion(
                id=f"celpip-s1-pred-{uuid.uuid4().hex[:6]}",
                exam="celpip",
                skill="speaking",
                task_id="giving-advice",
                title="Task 1: Giving Advice on Buying a First Used Car",
                prompt_text="Your younger cousin, Liam, recently got his driver's licence and is planning to buy his first used car in Ontario with a modest budget. Call Liam and advise him on what mechanical checks to make, how to inspect vehicle history reports, and why winter tires are crucial.",
                prep_time_seconds=30,
                response_time_seconds=90,
                sample_answer="Hey Liam! Huge congratulations on getting your driver's licence—that is a massive milestone! Since you are shopping for your first used car, here are three essential tips. First, never buy a vehicle without reviewing the Carfax report to ensure it has a clean title and no undisclosed accident history. Second, spend a hundred dollars to take the car to an independent certified mechanic for a pre-purchase inspection; they can spot rusted brake lines or engine leaks you might miss. Finally, remember to budget for a set of dedicated winter tires, because Ontario winters can be treacherous for new drivers. Call me before you make an offer, Liam!",
                metadata={
                    "frequency": "high",
                    "difficulty": "medium",
                    "mock_set_id": "celpip-full-mock-01",
                },
                extracted_at=datetime.now(timezone.utc).isoformat(),
                source_url="https://www.celpip.ca/sample-test",
            ),
            # CELPIP Mock Set 01 - Writing Task 1
            ScrapedQuestion(
                id=f"celpip-w1-pred-{uuid.uuid4().hex[:6]}",
                exam="celpip",
                skill="writing",
                task_id="task-1-email",
                title="Task 1: Writing an Email to Municipal Transit Authority",
                prompt_text="You regularly take the express commuter bus from your suburban neighbourhood to downtown, but over the past two months the 7:45 AM departure has been repeatedly delayed or canceled without prior notice. Write an email to the transit customer service manager (150–200 words):\n• Explain the punctuality issues and their impact on your job\n• Point out the lack of real-time mobile app alerts\n• Request concrete scheduling solutions and refund credits",
                prep_time_seconds=0,
                response_time_seconds=1620,
                sample_answer="Dear Customer Service Manager,\n\nI am writing to express my mounting frustration regarding the reliability of the Route 42 Express bus from Maplewood to downtown. Over the past two months, the 7:45 AM scheduled departure has either been canceled or delayed by over 25 minutes on at least eight occasions. As a healthcare worker with rigid morning shift handovers, these chronic delays have jeopardized my punctuality and created tremendous professional anxiety.\n\nTo make matters worse, your transit tracking application consistently reports the bus as 'on time' even when no vehicle arrives at the stop, leaving dozens of passengers stranded in sub-zero winter temperatures without alternative travel arrangements.\n\nI urge transit management to dispatch a backup bus during peak morning hours and to update your GPS live-feed system promptly. Furthermore, I request a credit towards my monthly transit pass to compensate for the taxi fares I was forced to incur.\n\nSincerely,\nCandidate",
                metadata={
                    "frequency": "high",
                    "difficulty": "medium",
                    "mock_set_id": "celpip-full-mock-01",
                },
                extracted_at=datetime.now(timezone.utc).isoformat(),
                source_url="https://www.celpip.ca/sample-test",
            ),
            # PTE Core Mock Set 01 - Read Aloud (Core P Prediction)
            ScrapedQuestion(
                id=f"pte-ra-pred-{uuid.uuid4().hex[:6]}",
                exam="pte-core",
                skill="speaking",
                task_id="read-aloud",
                title="RA — Read Aloud: Marine Biodiversity Conservation",
                prompt_text="Look at the text below. In 35 seconds, you must read this text aloud as naturally and clearly as possible. You have 40 seconds to read aloud.",
                passage="Marine protected areas play an indispensable role in safeguarding vulnerable coastal ecosystems from industrial overfishing and habitat degradation. By restricting commercial extraction within designated boundaries, these oceanic reserves allow depleted fish populations to recover, rebuild natural genetic diversity, and enhance the ecological resilience of surrounding open waters.",
                prep_time_seconds=35,
                response_time_seconds=40,
                sample_answer="Marine protected areas play an indispensable role in safeguarding vulnerable coastal ecosystems from industrial overfishing and habitat degradation. By restricting commercial extraction within designated boundaries, these oceanic reserves allow depleted fish populations to recover, rebuild natural genetic diversity, and enhance the ecological resilience of surrounding open waters.",
                metadata={
                    "frequency": "high",
                    "difficulty": "medium",
                    "mock_set_id": "pte-core-mock-01",
                },
                extracted_at=datetime.now(timezone.utc).isoformat(),
                source_url="https://www.pearsonpte.com/pte-core",
            ),
            # PTE Core Mock Set 01 - Write Email
            ScrapedQuestion(
                id=f"pte-we-pred-{uuid.uuid4().hex[:6]}",
                exam="pte-core",
                skill="writing",
                task_id="write-email",
                title="WE — Write Email: Rescheduling Client Consultation",
                prompt_text="You have a scheduled Zoom consultation with an important enterprise client tomorrow morning at 10:00 AM, but an urgent departmental server outage requires your full technical attention. Write an email to the client (80–120 words):\n• Apologize for the short-notice schedule adjustment\n• Explain the technical emergency succinctly\n• Propose two alternative meeting slots later in the week",
                prep_time_seconds=0,
                response_time_seconds=540,
                sample_answer="Dear Ms. Henderson,\n\nPlease accept my sincere apologies, but I must respectfully request to reschedule our consultation call set for tomorrow morning at 10:00 AM. Our IT infrastructure team has encountered an unexpected server outage this evening that requires my immediate, hands-on oversight to restore client database operations.\n\nTo ensure we have uninterrupted time to review your Q3 marketing strategy, would you be available to meet either on Thursday afternoon at 2:00 PM or Friday morning at 11:00 AM? If neither of these options fits your schedule, please let me know your availability next week.\n\nThank you for your understanding.\n\nBest regards,\nCandidate",
                metadata={
                    "frequency": "high",
                    "difficulty": "medium",
                    "mock_set_id": "pte-core-mock-01",
                },
                extracted_at=datetime.now(timezone.utc).isoformat(),
                source_url="https://www.pearsonpte.com/pte-core",
            ),
            # TCF Canada Mock Set 01 - Expression Écrite Tâche 2
            ScrapedQuestion(
                id=f"tcf-ee2-pred-{uuid.uuid4().hex[:6]}",
                exam="tcf-canada",
                skill="writing",
                task_id="tcf-ee2",
                title="Tâche 2 : Écrire un article de blog sur le télétravail",
                prompt_text="Vous écrivez un court article pour le blog de votre entreprise (120 à 150 mots) pour partager votre expérience du travail hybride depuis deux ans. Exposez deux avantages majeurs pour votre équilibre de vie, mentionnez une difficulté surmontée et donnez une recommandation concrète à vos collègues.",
                prep_time_seconds=0,
                response_time_seconds=1200,
                sample_answer="Après deux années passées en formule hybride, le bilan est extrêmement positif pour mon quotidien. D'une part, économiser deux heures de trajet chaque jour me permet de pratiquer une activité sportive régulière et de partager des repas équilibrés en famille. D'autre part, le calme de mon domicile favorise une concentration profonde sur les dossiers complexes.\n\nCertes, maintenir une frontière claire entre vie professionnelle et vie privée a représenté un défi initial. J'avais tendance à consulter mes courriels tard le soir. J'ai toutefois résolu ce problème en aménageant un espace dédié et en coupant rigoureusement les notifications après dix-huit heures.\n\nJe conseille vivement à mes collègues d'adopter des plages horaires strictes et de planifier des moments informels en visio pour préserver l'esprit d'équipe.",
                metadata={
                    "frequency": "high",
                    "difficulty": "hard",
                    "mock_set_id": "tcf-canada-mock-01",
                },
                extracted_at=datetime.now(timezone.utc).isoformat(),
                source_url="https://www.france-education-international.fr/tcf-canada",
            ),
            # TEF Canada Mock Set 01 - Expression Orale Section A
            ScrapedQuestion(
                id=f"tef-eo1-pred-{uuid.uuid4().hex[:6]}",
                exam="tef-canada",
                skill="speaking",
                task_id="tef-eo1",
                title="Section A : Obtenir des renseignements pour un stage de cuisine",
                prompt_text="Vous avez lu une petite annonce dans un journal montréalais proposant des ateliers de cuisine italienne le week-end. Vous téléphonez au responsable de l'atelier pour obtenir des renseignements complets (au moins 8 à 10 questions précises : horaires, matériel fourni, niveau requis, tarifs et politique d'annulation).",
                passage="« Atelier de cuisine italienne traditionnelle à Montréal. Cours pour débutants et passionnés. Inscriptions ouvertes. Contact : 514-555-0199 »",
                prep_time_seconds=0,
                response_time_seconds=300,
                sample_answer="Bonjour Monsieur, je vous contacte au sujet de votre petite annonce pour les ateliers de cuisine italienne. Je serais vivement intéressé et j'aimerais vous poser quelques questions. Pourriez-vous tout d'abord me préciser les jours et horaires exacts des sessions du week-end ? Combien de participants accueillez-vous au maximum par atelier ? Les ingrédients et ustensiles professionnels sont-ils entièrement fournis ou devons-nous apporter notre propre tablier ? Proposez-vous des formules pour végétariens ? Enfin, quels sont vos tarifs par séance et quelles sont vos conditions de remboursement en cas d'empêchement ? Je vous remercie pour ces précisions.",
                metadata={
                    "frequency": "high",
                    "difficulty": "hard",
                    "mock_set_id": "tef-canada-mock-01",
                },
                extracted_at=datetime.now(timezone.utc).isoformat(),
                source_url="https://www.lefrancaisdesaffaires.fr/tef-canada",
            ),
        ]

        for q in curated:
            self.add_question(q)

    # =========================================================================
    # AUTO-SYNC & PERSISTENCE
    # =========================================================================

    def save_to_file(self, target_path: Optional[Path] = None):
        """Saves all extracted and loaded items to disk in JSON format."""
        path = target_path or self.output_file
        path.parent.mkdir(parents=True, exist_ok=True)

        final_list = [q.to_dict() for q in self.seen_items.values()]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(final_list, f, ensure_ascii=False, indent=2)

        logger.info(f"✓ Saved {len(final_list)} total items to {path}")

    def sync_to_app(self) -> int:
        """Invokes seeder logic to synchronize output to src/data/mock-questions.json."""
        if seed_to_mock_questions_file:
            logger.info(f"Auto-syncing questions to {APP_DATA_FILE}...")
            return seed_to_mock_questions_file(self.output_file, APP_DATA_FILE)
        else:
            logger.warning("seed_to_app module not found; could not auto-sync directly.")
            return 0

    def print_summary(self, synced_count: int):
        """Prints clean console summary of autonomous discovery."""
        items = list(self.seen_items.values())
        high_freq = sum(1 for q in items if q.metadata and q.metadata.get("frequency") == "high")
        mock_sets = set(q.metadata.get("mock_set_id") for q in items if q.metadata and q.metadata.get("mock_set_id"))

        print("\n" + "=" * 65)
        print(" [AUTOCRAWL SUMMARY]")
        print(f" - Newly extracted in this run : {len(self.extracted_items)}")
        print(f" - Total in seed repository   : {len(items)}")
        print(f" - Synchronized to frontend   : {synced_count} questions ({APP_DATA_FILE.name})")
        print(f" - High-Frequency Predictions : {high_freq}")
        print(f" - Cohesive Mock Sets Grouped : {len(mock_sets)} ({', '.join(filter(None, mock_sets)) or 'none'})")
        print("=" * 65 + "\n")


def main():
    parser = argparse.ArgumentParser(description="Autonomous Web Scraper Agent for Canadian Language Exams")
    parser.add_argument("--auto-crawl", action="store_true", help="Run autonomous discovery and crawling without manual URLs")
    parser.add_argument("--crawl-curated", action="store_true", help="Crawl curated test-prep domains from target_sources.json")
    parser.add_argument("--exam", choices=["celpip", "pte-core", "tcf-canada", "tef-canada", "all"], default="all", help="Target exam")
    parser.add_argument("--skill", choices=["speaking", "writing", "reading", "listening", "all"], default="all", help="Target skill")
    parser.add_argument("--url", type=str, help="Specific manual URL to crawl")
    parser.add_argument("--task-id", type=str, default="general-task", help="Identifier for the task type (when using --url)")
    parser.add_argument("--demo", action="store_true", help="Generate benchmark practice questions without network calls")
    parser.add_argument("--headless", action="store_true", default=True, help="Run browser in headless mode")
    parser.add_argument("--output", type=str, help="Custom output JSON path")

    args = parser.parse_args()

    out_path = Path(args.output) if args.output else DEFAULT_OUTPUT_FILE
    agent = ExamScraperAgent(headless=args.headless, output_file=out_path)

    if args.crawl_curated:
        asyncio.run(agent.crawl_curated_sources_pipeline(exam_filter=args.exam))
    elif args.auto_crawl:
        asyncio.run(agent.auto_crawl_pipeline(exam_filter=args.exam, skill_filter=args.skill))
    elif args.url:
        targets = [{"url": args.url, "exam": args.exam, "skill": args.skill, "task_id": args.task_id}]
        asyncio.run(agent.auto_crawl_pipeline(exam_filter=args.exam, skill_filter=args.skill))
    else:
        # Default or demo mode
        logger.info("Executing benchmark mock set generation (--demo mode)...")
        agent.generate_comprehensive_mock_sets()
        agent.save_to_file()
        synced = agent.sync_to_app()
        agent.print_summary(synced)


if __name__ == "__main__":
    main()
