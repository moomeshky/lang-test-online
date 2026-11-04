# Canadian Language Exams Scraper Agent & App Seeder

Automated web scraper and autonomous discovery agent built with **Python**, **Playwright**, and **BeautifulSoup4** to extract practice questions for Canadian language tests (**CELPIP**, **PTE Core**, **TCF Canada**, and **TEF Canada**) and synchronize them directly into the `lang-test-app` project.

---

## 1. Quick Setup

```bash
# Navigate to the scraper directory
cd scripts/scraper_agent

# Install Python dependencies
pip install -r requirements.txt

# Install Playwright browser binaries (Chromium)
playwright install chromium
```

---

## 2. Autonomous Discovery Mode (`--auto-crawl`)

When run with `--auto-crawl`, the agent autonomously discovers practice questions, sample prompts, and model responses without requiring manual URLs:

```bash
# Autonomous discovery across all 4 exams (CELPIP, PTE Core, TCF Canada, TEF Canada)
python scripts/scraper_agent/agent.py --auto-crawl

# Scrape high-frequency prediction targets for CELPIP
python scripts/scraper_agent/agent.py --auto-crawl --exam celpip

# Scrape PTE Core speaking tasks autonomously
python scripts/scraper_agent/agent.py --auto-crawl --exam pte-core --skill speaking

# Generate benchmark mock sets offline without external network requests
python scripts/scraper_agent/agent.py --demo
```

### Key Autonomous Features:
1. **Public Engine & Repository Search**: Programmatically searches for high-frequency prediction topics, memory questions, and complete mock tests.
2. **DOM Cleaning & Extraction**: Strips navigation, headers, footers, cookie banners, scripts, and ads to extract clean prompts and benchmark answers.
3. **Structured Classification**:
   - `frequency`: `"high"` (detected from tags like "Prediction", "Real Exam", "Repeated", "Most Common", "Core P", "Sujets récents"), `"medium"`, or `"standard"`.
   - `difficulty`: `"easy"`, `"medium"`, or `"hard"` based on lexical indicators and complexity.
   - `mock_set_id`: Cohesive set grouping (e.g. `"celpip-full-mock-01"`, `"pte-core-mock-01"`, `"tcf-canada-mock-01"`).
4. **Metadata-Rich Deduplication**: Keeps the richest metadata when an existing prompt is re-extracted with higher frequency tags or model answers.
5. **Zero-Manual-Copy Auto-Sync**: Automatically synchronizes questions into `src/data/mock-questions.json` at the conclusion of every crawl.

---

## 3. Data Schema Specification

### Scraper Output (`output/questions_seed.json`)

```json
{
  "id": "celpip-speaking-t1-650da6",
  "exam": "celpip",
  "skill": "speaking",
  "task_id": "giving-advice",
  "title": "Task 1: Giving Advice on Buying a First Used Car",
  "prompt_text": "Your younger cousin, Liam, recently got his driver's licence and is planning to buy his first used car in Ontario...",
  "passage": null,
  "audio_url": null,
  "prep_time_seconds": 30,
  "response_time_seconds": 90,
  "sample_answer": "Hey Liam! Huge congratulations on getting your driver's licence...",
  "metadata": {
    "frequency": "high",
    "difficulty": "medium",
    "mock_set_id": "celpip-full-mock-01"
  },
  "extracted_at": "2026-10-31T19:17:32.000Z",
  "source_url": "https://www.celpip.ca/sample-test"
}
```

### App Schema (`src/data/mock-questions.json`)

```json
{
  "id": "celpip-speaking-t1-650da6",
  "exam_type": "celpip",
  "skill": "speaking",
  "task_code": "celpip_s1",
  "task_title": "Task 1: Giving Advice on Buying a First Used Car",
  "question_number": "#101",
  "title": "Task 1: Giving Advice on Buying a First Used Car",
  "difficulty": "Medium",
  "is_prediction": true,
  "content": {
    "prompt_text": "Your younger cousin, Liam...",
    "sample_answer": "Hey Liam! Huge congratulations..."
  },
  "metadata": {
    "frequency": "high",
    "difficulty": "medium",
    "mock_set_id": "celpip-full-mock-01"
  },
  "prep_seconds": 30,
  "duration_seconds": 90,
  "min_words": null,
  "max_words": null
}
```

---

## 4. Manual Seeder Utility (`seed_to_app.py`)

If you want to manually run or inspect the transformation pipeline:

```bash
# Sync from default output/questions_seed.json to src/data/mock-questions.json
python scripts/scraper_agent/seed_to_app.py

# Sync from custom JSON file
python scripts/scraper_agent/seed_to_app.py --input /path/to/custom.json

# Sync and also push to remote Supabase exam_questions table
python scripts/scraper_agent/seed_to_app.py --supabase
```
