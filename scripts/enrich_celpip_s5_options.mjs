import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createClient } from "@supabase/supabase-js";

const APP_ROOT = process.cwd();
const CRAWLER_DB_PATH = process.env.PTE_CRAWLER_DIR
  ? path.join(process.env.PTE_CRAWLER_DIR, "data", "pte_core.db")
  : "D:\\AntiGravProj\\pteCrawler\\data\\pte_core.db";
const OUT_PATH = path.join(APP_ROOT, "data", "celpip_s5_enriched.json");

function loadEnvLocal() {
  const envPath = path.join(APP_ROOT, ".env.local");
  const env = { ...process.env };
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
      const m = line.match(/^\s*([^#=]+?)\s*=\s*(.*)\s*$/);
      if (m) {
        const k = m[1].trim();
        const v = m[2].trim().replace(/^['"]|['"]$/g, "");
        if (!env[k]) env[k] = v;
      }
    }
  }
  return env;
}

function cleanWs(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

function dedupeRepeatedText(s) {
  const t = cleanWs(s);
  const words = t.split(" ");
  if (words.length >= 6 && words.length % 2 === 0) {
    const half = words.length / 2;
    const first = words.slice(0, half).join(" ");
    const second = words.slice(half).join(" ");
    if (first.toLowerCase() === second.toLowerCase()) {
      return first;
    }
  }
  // Remove duplicated adjacent sentences
  const sentences = t.split(/(?<=[.!?])\s+/);
  const out = [];
  for (const sent of sentences) {
    if (!out.length || out[out.length - 1].toLowerCase() !== sent.toLowerCase()) {
      out.push(sent);
    }
  }
  return out.join(" ");
}

function parseOptionBlock(rawText, { id, defaultBadge, defaultName, imageUrl }) {
  const text = cleanWs(rawText).replace(/^["“]+|["”]+$/g, "").trim();

  let name = defaultName;
  let price = "";
  let specs = [];

  // Extract inline price if clearly present (e.g. "$250,000", "$169", "$15/person", "Price: $280", "Cost: $50/person", "rent: $8,000 per month")
  const priceMatch = text.match(
    /(?:(?:Price|Cost|Tuition cost|Program cost|Rent|Wage)\s*:\s*)?(\$[0-9][0-9,]*(?:\.\d+)?(?:\s*(?:per\s+\w+|\/\w+))?)/i
  );
  if (priceMatch) {
    price = priceMatch[1].trim();
  }

  // Case 1: Dash-separated specs (pack / packTcy style: "Name - $250,000 - 3 bedrooms...")
  if (/\s+-\s+/.test(text)) {
    const parts = text.split(/\s+-\s+/).map((x) => cleanWs(x)).filter(Boolean);
    if (parts.length >= 2) {
      // Handle "-TEL PHONE - Price - $700 ..." edge case
      if (parts[0] === "-TEL PHONE" || /^Price$/i.test(parts[1])) {
        name = parts[0];
        const rest = [];
        for (let i = 1; i < parts.length; i++) {
          if (/^(Price|Cost|Warranty|Location)$/i.test(parts[i]) && i + 1 < parts.length) {
            rest.push(`${parts[i]}: ${parts[i + 1]}`);
            i++;
          } else {
            rest.push(parts[i]);
          }
        }
        specs = rest;
      } else {
        name = parts[0].replace(/^[:\-–]+/, "").trim();
        specs = parts.slice(1);
      }
    }
  } else {
    // Case 2: Key-value or feature phrases (packMad / bulletless style)
    const specLabelRe =
      /(Cost:|Price:|Tuition cost:|Program cost:|Rent:|Wage:|Working hours:|Length of trip:|Duration:|Purpose:|Warranty:|Features:|Location:|Distance[^:]*:|Number of seats:|Accommodations:|Agenda:|Profit:|Vacation time:|Benefits:|Salary[^:]*:|Large screen|Medium screen|Small screen|Good fuel|Excellent battery|Good for|No expiry|also accepted|Haircut|can be used|\d+-hour|\d+\s+hour|\d+\s+games|Unlimited|Free\b|Everyone brings|Go to a pub|Easy path|Good chance|Natural hot|Chance to see)/gi;
    const matches = [...text.matchAll(specLabelRe)];
    if (matches.length > 0) {
      const firstIdx = matches[0].index;
      if (firstIdx > 3) {
        name = text.slice(0, firstIdx).trim().replace(/[-:]+$/, "").trim();
      }
      for (let i = 0; i < matches.length; i++) {
        const start = matches[i].index;
        const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
        const seg = cleanWs(text.slice(start, end));
        if (seg) specs.push(seg);
      }
    } else if (text) {
      // Fallback: split sentences
      const parts = text.split(/(?<=[.!?])\s+/).filter(Boolean);
      name = parts[0]?.slice(0, 60) || defaultName;
      specs = parts.length > 1 ? parts.slice(1) : [text];
    }
  }

  // Filter out pure duplicate price line if price is already shown separately only when redundant?
  // Keep specs intact so all details (Warranty, Size, Bedrooms, Location, etc.) remain visible!
  if (specs.length === 0 && text) {
    specs = [text];
  }
  if (!name || name.length < 2) {
    name = defaultName;
  }

  return {
    id,
    name: name.replace(/^-/, "").trim() || defaultName,
    badge: defaultBadge,
    price,
    specs,
    image_url: imageUrl,
  };
}

function deriveImageUrls(step1Img, step2Img) {
  const img1 = cleanWs(step1Img);
  let img2 = img1;
  if (/CE_S_compare_1\.jpg$/i.test(img1)) {
    img2 = img1.replace(/CE_S_compare_1\.jpg$/i, "CE_S_compare_2.jpg");
  } else if (/\/3\.jpg$/i.test(img1)) {
    img2 = img1.replace(/\/3\.jpg$/i, "/4.jpg");
  }

  let img3 = cleanWs(step2Img);
  if (!img3) {
    if (/CE_S_compare_1\.jpg$/i.test(img1)) {
      img3 = img1.replace(/CE_S_compare_1\.jpg$/i, "CE_S_compare_3.jpg");
    } else if (/\/3\.jpg$/i.test(img1)) {
      img3 = img1.replace(/\/3\.jpg$/i, "/5.jpg");
    }
  }

  return { img1, img2, img3 };
}

function splitCounterHead(headRaw) {
  let head = dedupeRepeatedText(headRaw);

  // Strip duplicated labels like "The other parents choice The Other Parent’s Choice" or "Your Co-Worker’s Suggestion Your Co-Worker’s Suggestion"
  const counterLabelRe =
    /(?:Comparing and Persuading\s*)?(?:Your Family[’']s Choice|Your [A-Za-z\-]+[’']s Choice|Your [A-Za-z\-]+ choice|Your Co-[Ww]orker[’']s Suggestion|Your Co-[Ww]orker[’']s Choice|The Other Parent[’']s Choice|The other parents choice|The Other Friend[’']s Choice|Another [A-Za-z\-]+[’']s Choice|His\/Her Choice)\s*/gi;

  const matches = [...head.matchAll(counterLabelRe)];
  if (matches.length > 0) {
    const firstMatchIdx = matches[0].index;
    const lastMatch = matches[matches.length - 1];
    const lastEnd = lastMatch.index + lastMatch[0].length;
    const step2Prompt = cleanWs(head.slice(0, firstMatchIdx));
    let badge = cleanWs(lastMatch[0]).replace(/^Comparing and Persuading\s*/i, "").trim();
    if (!badge) badge = "Alternative Choice";
    const rawOpt3 = cleanWs(head.slice(lastEnd));
    return { step2Prompt, rawOpt3, badge };
  }

  // Fallback: split after "comparing the two." or "Comparing and Persuading" or "better." / "better choice."
  const splitAfter = head.match(
    /^([\s\S]*?(?:comparing the two\.|Comparing and Persuading|is (?:the )?better(?:\s+choice)?\.))\s+([\s\S]+)$/i
  );
  if (splitAfter) {
    return {
      step2Prompt: dedupeRepeatedText(splitAfter[1]),
      rawOpt3: cleanWs(splitAfter[2]),
      badge: "Alternative Choice",
    };
  }

  return {
    step2Prompt: head,
    rawOpt3: "",
    badge: "Alternative Choice",
  };
}

function parseTask5Pair(step1Row, step2Row) {
  const s1Text = cleanWs(step1Row.prompt_text);
  const s2Text = cleanWs(step2Row?.prompt_text || "");
  const { img1, img2, img3 } = deriveImageUrls(step1Row.image_source_url, step2Row?.image_source_url);

  // Case A vs Case B: check if step2 has TWO distinct non-empty "Your Choice <option>" blocks (pack / packTcy)
  const rawSplitYc = s2Text.split(/\bYour Choice\b/i);
  const isTwoDistinctYourChoice =
    step2Row &&
    rawSplitYc.length >= 3 &&
    cleanWs(rawSplitYc[1]).length > 5 &&
    cleanWs(rawSplitYc.slice(2).join(" ")).length > 5;

  if (isTwoDistinctYourChoice) {
    // Case A: pack / packTcy
    const headRaw = rawSplitYc[0] || "";
    const rawOpt1 = cleanWs(rawSplitYc[1] || "");
    const rawOpt2 = cleanWs(rawSplitYc.slice(2).join(" ") || "");

    const { step2Prompt, rawOpt3, badge } = splitCounterHead(headRaw);

    // Slice Step 1 prompt clean before Option 1 begins
    let step1Prompt = s1Text;
    const opt1Token = rawOpt1.slice(0, 28).trim();
    const pos = opt1Token ? s1Text.indexOf(opt1Token) : -1;
    if (pos > 30) {
      step1Prompt = cleanWs(s1Text.slice(0, pos));
    } else {
      const m = s1Text.match(
        /^([\s\S]*?(?:You do not need to speak for this part\.|the better choice\.|that this is the best choice\.|you prefer\.))/i
      );
      if (m) step1Prompt = cleanWs(m[1]);
    }

    const optA = parseOptionBlock(rawOpt1, {
      id: "opt-a",
      defaultBadge: "Option A",
      defaultName: "Option A",
      imageUrl: img1,
    });
    const optB = parseOptionBlock(rawOpt2, {
      id: "opt-b",
      defaultBadge: "Option B",
      defaultName: "Option B",
      imageUrl: img2,
    });
    const optC = parseOptionBlock(rawOpt3, {
      id: "opt-c",
      defaultBadge: badge || "Alternative Choice",
      defaultName: "Alternative Option",
      imageUrl: img3,
    });

    return {
      compare_options: [optA, optB],
      compare_counter_option: optC,
      compare_step1_prompt: step1Prompt,
      compare_step2_prompt: step2Prompt,
    };
  }

  if (step2Row && /Your Choice/i.test(s2Text)) {
    // Case B: packMad ("<step2Prompt> <rawOpt3> Your Choice Your Choice <rawOpt2>")
    const splitIdx = s2Text.search(/Your Choice/i);
    const headRaw = cleanWs(s2Text.slice(0, splitIdx)).replace(/\s*speaking message\s*$/i, "").trim();
    const tailRaw = cleanWs(s2Text.slice(splitIdx).replace(/^(?:Your Choice\s*)+/i, ""));

    // Extract step2Prompt + rawOpt3 from headRaw
    const specStartRe =
      /(?:\b(?:Cost|Price|Tuition cost|Program cost|Working hours|Car rental|Evening classes|Morning classes|Online study)\s*:|\b(?:Online study|Evening classes|Morning classes|10-hour|4 hour|No experience|Car rental)\b)/i;
    let step2Prompt = headRaw;
    let rawOpt3 = "";
    const hm = headRaw.match(specStartRe);
    if (hm && hm.index > 15) {
      step2Prompt = dedupeRepeatedText(headRaw.slice(0, hm.index));
      rawOpt3 = cleanWs(headRaw.slice(hm.index));
    }

    // Now extract step1Prompt + rawOpt1 from s1Text by stripping tailRaw (= rawOpt2) from the end
    let rem1 = s1Text;
    const tailNeedle = tailRaw.slice(0, 28).trim();
    const tailPos = tailNeedle ? s1Text.lastIndexOf(tailNeedle) : -1;
    let rawOpt2 = tailRaw;
    if (tailPos > 40) {
      rem1 = cleanWs(s1Text.slice(0, tailPos));
      rawOpt2 = cleanWs(s1Text.slice(tailPos));
    }

    let step1Prompt = rem1;
    let rawOpt1 = "";
    const sm1 = rem1.match(specStartRe);
    if (sm1 && sm1.index > 20) {
      step1Prompt = dedupeRepeatedText(rem1.slice(0, sm1.index));
      rawOpt1 = cleanWs(rem1.slice(sm1.index));
    }

    const optA = parseOptionBlock(rawOpt1, {
      id: "opt-a",
      defaultBadge: "Option A",
      defaultName: "Option A",
      imageUrl: img1,
    });
    const optB = parseOptionBlock(rawOpt2, {
      id: "opt-b",
      defaultBadge: "Option B",
      defaultName: "Option B",
      imageUrl: img2,
    });
    const optC = parseOptionBlock(rawOpt3, {
      id: "opt-c",
      defaultBadge: "Alternative Choice",
      defaultName: "Alternative Option",
      imageUrl: img3,
    });

    return {
      compare_options: [optA, optB],
      compare_counter_option: optC,
      compare_step1_prompt: step1Prompt,
      compare_step2_prompt: step2Prompt,
    };
  }

  // Case C: Single row in crawler (Set 5 Test B — Urban Grocery Store vs Top Style Hair Salon)
  const introEnd =
    s1Text.match(/^([\s\S]*?You do not need to speak for this part\.)/i) ||
    s1Text.match(/^([\s\S]*?the better choice\.)/i);
  const step1Prompt = introEnd ? cleanWs(introEnd[1]) : s1Text;
  const optsRest = introEnd ? cleanWs(s1Text.slice(introEnd[0].length)) : "";
  const giftSplit = optsRest.match(/^(Urban Grocery Store Gift Card[\s\S]*?)\s+(Top Style Hair Salon Gift Card[\s\S]*)$/i);
  const rawOpt1 = giftSplit ? giftSplit[1] : optsRest;
  const rawOpt2 = giftSplit ? giftSplit[2] : "";

  const optA = parseOptionBlock(rawOpt1, {
    id: "opt-a",
    defaultBadge: "Option A",
    defaultName: "Urban Grocery Store Gift Card",
    imageUrl: img1,
  });
  const optB = parseOptionBlock(rawOpt2, {
    id: "opt-b",
    defaultBadge: "Option B",
    defaultName: "Top Style Hair Salon Gift Card",
    imageUrl: img2,
  });
  const optC = {
    id: "opt-c",
    name: "Co-Worker's Suggested Gift Card",
    badge: "Co-Worker's Choice",
    price: "",
    specs: [
      "Compare your selected gift card with the alternative option shown in the image and persuade your co-worker why your choice is better.",
    ],
    image_url: img3,
  };

  return {
    compare_options: [optA, optB],
    compare_counter_option: optC,
    compare_step1_prompt: step1Prompt,
    compare_step2_prompt:
      "Your co-worker is suggesting another gift card. Persuade your co-worker that the option you chose is more suitable by comparing the two.",
  };
}

async function main() {
  const env = loadEnvLocal();
  const supabase = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const db = new DatabaseSync(CRAWLER_DB_PATH, { readOnly: true });
  const cRows = db
    .prepare("SELECT id, title, prompt_text, image_source_url FROM questions WHERE exam_type='celpip' AND section='celpip_s_task5' ORDER BY title, id")
    .all();
  db.close();

  const byTitle = {};
  for (const r of cRows) {
    (byTitle[r.title] = byTitle[r.title] || []).push(r);
  }

  const { data: sbRows, error } = await supabase
    .from("exam_questions")
    .select("id, title, content")
    .eq("task_code", "celpip_s5")
    .order("id");
  if (error) throw error;

  console.log(`Loaded ${sbRows.length} celpip_s5 rows from Supabase.`);

  const enrichedCache = {};
  let updated = 0;
  let warnCount = 0;

  for (const row of sbRows) {
    const crawlerId = row.content?.crawler_meta?.crawler_row_id;
    const step1 = cRows.find((x) => x.id === crawlerId);
    if (!step1) {
      throw new Error(`No crawler step1 row for ${row.id} (crawler_row_id=${crawlerId})`);
    }
    const grp = byTitle[step1.title] || [];
    const step2 = grp.find(
      (x) => x.id !== step1.id && /\/(?:CE_S_compare_3\.jpg|5\.jpg)$/i.test(x.image_source_url || "")
    );

    const parsed = parseTask5Pair(step1, step2);
    if (
      parsed.compare_options.length !== 2 ||
      !parsed.compare_options[0].image_url ||
      !parsed.compare_options[1].image_url ||
      !parsed.compare_counter_option?.image_url ||
      parsed.compare_options[0].specs.length === 0 ||
      parsed.compare_options[1].specs.length === 0
    ) {
      warnCount++;
      console.warn(`WARN on ${row.id}:`, JSON.stringify(parsed, null, 2));
    }

    enrichedCache[row.id] = parsed;

    const nextContent = {
      ...row.content,
      compare_options: parsed.compare_options,
      compare_counter_option: parsed.compare_counter_option,
      compare_step1_prompt: parsed.compare_step1_prompt,
      compare_step2_prompt: parsed.compare_step2_prompt,
    };

    const { error: upErr } = await supabase
      .from("exam_questions")
      .update({ content: nextContent })
      .eq("id", row.id);
    if (upErr) throw upErr;
    updated++;
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(enrichedCache, null, 2) + "\n", "utf-8");

  console.log(`Enriched and updated ${updated}/${sbRows.length} celpip_s5 rows (warnings: ${warnCount}). Saved cache to ${OUT_PATH}`);

  // Print 4 diverse samples
  for (const sampleId of Object.keys(enrichedCache).slice(0, 3).concat(["crawler_f1e24292c0bc40bc"])) {
    if (enrichedCache[sampleId]) {
      console.log(`\n=== SAMPLE ${sampleId} ===`);
      console.log(JSON.stringify(enrichedCache[sampleId], null, 2));
    }
  }
}

main().catch((err) => {
  console.error("ENRICH FAILED:", err);
  process.exit(1);
});
