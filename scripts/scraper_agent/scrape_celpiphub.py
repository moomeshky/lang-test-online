import asyncio
import json
import random
from playwright.async_api import async_playwright

BASE_URL = "https://www.celpiphub.com"

async def scrape_celpip_questions():
    async with async_playwright() as p:
        # باز کردن مرورگر کرومیوم در حالت Headed یا Headless
        browser = await p.chromium.launch(headless=False)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        )
        page = await context.new_page()

        print("Connecting to CelpipHub...")
        await page.goto(BASE_URL, wait_until="networkidle")
        await asyncio.sleep(2)

        extracted_questions = []

        # نمونه: رفتن به بخش تمرین‌ها (URL دقیق تسک مورد نظر را جایگزین کنید)
        # به عنوان مثال برای بخش تسک‌های اسپیکینگ یا رایتینگ:
        target_section_url = f"{BASE_URL}/celpip-practice-tests"
        try:
            await page.goto(target_section_url, wait_until="domcontentloaded")
            await asyncio.sleep(2)

            # پیدا کردن لینک‌های مربوط به هر تست یا تمرین
            task_links = await page.eval_on_selector_all(
                "a[href*='test'], a[href*='task']",
                "elements => elements.map(el => el.href)"
            )
            # حذف موارد تکراری
            task_links = list(set(task_links))
            print(f"Found {len(task_links)} potential test links.")

            for index, link in enumerate(task_links[:10]):  # برای تست اولیه ۱۰ مورد اول
                print(f"Scraping [{index+1}/{len(task_links)}]: {link}")
                await page.goto(link, wait_until="domcontentloaded")
                await asyncio.sleep(random.uniform(2.0, 4.0))

                # استخراج عنوان و متن سوال (سلکتورها متناسب با قالب صفحه)
                title = await page.title()
                
                # استخراج بدنه پرامپت یا متن تمرین
                content_element = await page.query_selector("main, .content, article, .question-container")
                prompt_text = ""
                if content_element:
                    prompt_text = await content_element.inner_text()

                if prompt_text.strip():
                    question_item = {
                        "exam": "celpip",
                        "source_url": link,
                        "title": title.strip(),
                        "prompt_text": prompt_text.strip(),
                        "skill": "general", # یا تفکیک بر اساس URL/تگ‌ها
                    }
                    extracted_questions.append(question_item)

        except Exception as e:
            print(f"Error during scraping: {e}")

        # ذخیره خروجی در یک فایل JSON تمیز
        output_file = "celpip_hub_scraped.json"
        with open(output_file, "w", encoding="utf-8") as f:
            json.dump(extracted_questions, f, ensure_ascii=False, indent=2)

        print(f"Done! Successfully saved {len(extracted_questions)} questions to {output_file}.")
        await browser.close()

if __name__ == "__main__":
    asyncio.run(scrape_celpip_questions())