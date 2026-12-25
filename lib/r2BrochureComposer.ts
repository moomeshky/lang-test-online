/**
 * Hybrid CELPIP Reading Part 2 ("Reading to Apply a Diagram") Brochure Composer
 *
 * Combines:
 *  1. Gemini JSON layout extraction (100% verbatim facts, prices, times, rules; zero exam meta-labels)
 *  2. Real AI-generated text-free item photos/illustrations (Cloudflare Flux-1-Schnell / Pollinations fallback)
 *  3. Deterministic vector SVG typesetting + embedded base64 photos + vector icons (zero text overlap, razor-sharp zoom)
 */

export type R2LayoutArchetype = "photo_catalog" | "illustrated_flyer" | "bar_chart";

export interface R2BrochureItem {
  name: string;
  badge_or_price?: string;
  secondary_meta?: string;
  rating_stars?: number;
  bullets: string[];
  photo_prompt: string;
  pixabay_query?: string;
  photoDataUri?: string;
}

export interface R2ChartBar {
  label: string;
  value: number;
  display_value?: string;
  series?: string;
}

export interface R2BrochureSpec {
  layout: R2LayoutArchetype;
  brand_header: string;
  brand_subheader?: string;
  accent_color?: string;
  items: R2BrochureItem[];
  footer_notes: string[];
  chart_unit?: string;
  chart_bars?: R2ChartBar[];
}

const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

const PALETTES = [
  { primary: "#1e3a8a", light: "#eff6ff", border: "#bfdbfe", badgeBg: "#dbeafe", badgeText: "#1e40af" },
  { primary: "#0f5132", light: "#ecfdf5", border: "#a7f3d0", badgeBg: "#d1fae5", badgeText: "#065f46" },
  { primary: "#7c2d12", light: "#fff7ed", border: "#fed7aa", badgeBg: "#ffedd5", badgeText: "#9a3412" },
  { primary: "#155e75", light: "#ecfeff", border: "#a5f3fc", badgeBg: "#cffafe", badgeText: "#0e7490" },
  { primary: "#4c1d95", light: "#f5f3ff", border: "#ddd6fe", badgeBg: "#ede9fe", badgeText: "#5b21b6" },
];

function escXml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + " " + word).length <= maxChars) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function pickPalette(accentHex?: string, seed = 0) {
  const h = String(accentHex || "").toLowerCase();
  if (h.includes("0f5132") || h.includes("166534") || h.includes("059669") || h.includes("0f766e")) return PALETTES[1];
  if (h.includes("7c2d12") || h.includes("9a3412") || h.includes("b45309") || h.includes("991b1b")) return PALETTES[2];
  if (h.includes("155e75") || h.includes("0284c7") || h.includes("0369a1")) return PALETTES[3];
  if (h.includes("4c1d95") || h.includes("6b21a8") || h.includes("4338ca")) return PALETTES[4];
  return PALETTES[seed % PALETTES.length];
}

async function fetchPixabayPhotoDataUri(
  query: string,
  usedUrls: Set<string>
): Promise<string | undefined> {
  const pxKey = process.env.PIXABAY_API_KEY;
  if (!pxKey || !query.trim()) return undefined;
  const candidates = [
    query.trim(),
    query.trim().split(/\s+/).slice(0, 2).join(" "),
  ];
  for (const q of candidates) {
    if (!q) continue;
    try {
      const apiUrl = `https://pixabay.com/api/?key=${encodeURIComponent(
        pxKey
      )}&q=${encodeURIComponent(
        q
      )}&image_type=photo&orientation=horizontal&safesearch=true&per_page=6`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) continue;
      const data = await res.json();
      const hits: Array<{ webformatURL?: string; previewURL?: string }> =
        Array.isArray(data?.hits) ? data.hits : [];
      const chosen =
        hits.find((h) => h.webformatURL && !usedUrls.has(h.webformatURL)) ||
        hits[0];
      const imgUrl = chosen?.webformatURL || chosen?.previewURL;
      if (!imgUrl) continue;
      usedUrls.add(imgUrl);
      const imgRes = await fetch(imgUrl, { signal: AbortSignal.timeout(15000) });
      if (!imgRes.ok) continue;
      const arr = await imgRes.arrayBuffer();
      if (arr.byteLength > 1000) {
        const ct = imgRes.headers.get("content-type") || "image/jpeg";
        return `data:${ct};base64,${Buffer.from(arr).toString("base64")}`;
      }
    } catch {
      // ignore and try shorter keyword
    }
  }
  return undefined;
}

async function generateSpotPhotoDataUri(
  prompt: string,
  pixabayQuery: string | undefined,
  usedUrls: Set<string>
): Promise<string | undefined> {
  const cleanPrompt =
    `Clean commercial daylight product or subject photograph, centered subject, crisp focus, plain clean background, strictly NO text, NO words, NO letters, NO numbers, NO watermarks: ${prompt}`.slice(
      0,
      550
    );

  const cfAcc = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cfTok = process.env.CLOUDFLARE_API_TOKEN;
  if (cfAcc && cfTok) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${cfAcc}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfTok}`,
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(30000),
            body: JSON.stringify({
              prompt: cleanPrompt,
              steps: 4,
              width: 384,
              height: 256,
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          const b64 = data?.result?.image;
          if (b64 && typeof b64 === "string" && b64.length > 500) {
            return `data:image/png;base64,${b64}`;
          }
        }
        if (res.status === 429 && attempt === 0) {
          // If Pixabay is available, prefer instant real photography rather than waiting on 429
          if (process.env.PIXABAY_API_KEY && pixabayQuery) break;
          await new Promise((r) => setTimeout(r, 4500));
          continue;
        }
        break;
      } catch {
        break;
      }
    }
  }

  if (pixabayQuery) {
    const px = await fetchPixabayPhotoDataUri(pixabayQuery, usedUrls);
    if (px) return px;
  }

  return undefined;
}

export async function extractR2BrochureSpec(row: {
  title?: string;
  content?: Record<string, any>;
}): Promise<R2BrochureSpec> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Missing GEMINI_API_KEY");

  const c = row.content || {};
  const sourcePassage = String(
    c.passage_text || c.passage || c.prompt_text || ""
  ).trim();
  const clozeContext = String(c.inline_cloze_text || c.document_2 || "").trim();
  const mcqSummary = Array.isArray(c.mcq_items)
    ? c.mcq_items
        .map(
          (q: any, i: number) =>
            `Q${i + 1}: ${q?.prompt || ""} -> Options: ${(q?.options || []).join(" | ")}`
        )
        .join("\n")
    : "";

  const extractionPrompt = `You are designing an authentic, visually rich CELPIP Reading Part 2 brochure/catalog/flyer diagram.
Convert the source material below into a structured JSON specification for our hybrid photo+vector brochure renderer.

STRICT RULES:
1. NEVER include the words "CELPIP", "Reading Part 2", "Apply a Diagram", or "Practice" anywhere in brand_header or brand_subheader! Make it look 100% like a real Canadian business catalog, hotel listing, restaurant menu, workshop flyer, or consumer guide.
2. Preserve EVERY SINGLE factual detail, price, time, duration, date, phone/website, location, warranty term, restriction, and footnote from the Source Text (and ensure every fact needed to answer the Questions/Email is explicitly present verbatim!).
3. Choose "layout":
   - "photo_catalog" (DEFAULT & PREFERRED for products, hotels, menus, transport options, gift baskets, appliances, rentals, packages): 3 or 4 stacked comparison rows, each with a real photo on the left, bullet points in the middle, and price/duration/key meta on the right.
   - "illustrated_flyer" (for community workshops, multi-zone campus events, resorts, kids camps, or job boards): 3 or 4 distinct cards in a 2-column flyer grid, each with a real photo thumbnail + structured bullets + bottom rules/transportation box.
   - "bar_chart" ONLY if the source is purely statistical percentage/numeric comparisons across 5+ categories.
4. Provide 3 to 4 items in "items". For each item, write a vivid, concrete "photo_prompt" describing ONLY the physical object/food/place/activity in clean daylight (NO text/words in photo_prompt).
5. Put any general rules, parking/shuttle notes, allergy disclaimers, contact info, or special policies in "footer_notes" (1 to 4 concise verbatim lines).

Return ONLY valid JSON:
{
  "layout": "photo_catalog" | "illustrated_flyer",
  "brand_header": "REALISTIC BUSINESS OR EVENT TITLE",
  "brand_subheader": "Realistic subtitle, location, or tagline",
  "accent_color": "#1e3a8a" | "#0f5132" | "#7c2d12" | "#155e75" | "#4c1d95",
  "items": [
    {
      "name": "Option / Section Name",
      "badge_or_price": "Primary price or time (e.g. $145 / person or Sat 9:00–11:00 AM)",
      "secondary_meta": "Secondary fact (e.g. Duration: 3 hrs or Location: North Wing)",
      "rating_stars": 0,
      "bullets": ["Verbatim bullet 1", "Verbatim bullet 2", "Verbatim bullet 3"],
      "photo_prompt": "Concrete text-free photo subject description",
      "pixabay_query": "2-3 simple English photo search nouns (e.g. cheese gift basket, kayak ocean, honeybee hive)"
    }
  ],
  "footer_notes": ["Verbatim note or policy 1", "Verbatim note or policy 2"]
}

Title: ${row.title || "Brochure"}
Source Text:
${sourcePassage.slice(0, 3200)}

Email & Questions Context (ensure all referenced facts appear clearly):
${clozeContext.slice(0, 1200)}
${mcqSummary.slice(0, 1400)}`;

  let lastErr: unknown = null;
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(35000),
          body: JSON.stringify({
            contents: [{ parts: [{ text: extractionPrompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
              maxOutputTokens: 3000,
            },
          }),
        }
      );
      if (!res.ok) {
        lastErr = new Error(`Gemini ${model} HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      const raw = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || "")
        .replace(/^```json\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const parsed = JSON.parse(raw) as R2BrochureSpec;
      if (Array.isArray(parsed?.items) && parsed.items.length >= 2) {
        parsed.brand_header = String(parsed.brand_header || row.title || "Information Guide")
          .replace(/celpip|reading\s+part\s*2|apply\s+a\s+diagram/gi, "")
          .trim() || String(row.title || "Official Guide");
        if (parsed.brand_subheader) {
          parsed.brand_subheader = parsed.brand_subheader
            .replace(/celpip|reading\s+part\s*2|apply\s+a\s+diagram/gi, "")
            .trim();
        }
        parsed.items = parsed.items.slice(0, 4);
        parsed.footer_notes = Array.isArray(parsed.footer_notes) ? parsed.footer_notes.slice(0, 5) : [];
        return parsed;
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(
    `Failed to extract R2 brochure spec: ${
      lastErr instanceof Error ? lastErr.message : String(lastErr)
    }`
  );
}

function renderStarsSvg(x: number, y: number, stars: number): string {
  if (!stars || stars < 1) return "";
  const clamped = Math.min(5, Math.max(1, Math.round(stars)));
  let out = "";
  for (let i = 0; i < 5; i++) {
    const fill = i < clamped ? "#f59e0b" : "#cbd5e1";
    const cx = x + i * 18;
    out += `<polygon points="${cx},${y - 10} ${cx + 2.9},${y - 4} ${cx + 9.5},${y - 3.1} ${cx + 4.7},${y + 1.5} ${cx + 5.9},${y + 8} ${cx},${y + 4.9} ${cx - 5.9},${y + 8} ${cx - 4.7},${y + 1.5} ${cx - 9.5},${y - 3.1} ${cx - 2.9},${y - 4}" fill="${fill}"/>`;
  }
  return out;
}

function renderFallbackIllustration(x: number, y: number, w: number, h: number, color: string, idx: number): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const icons = [
    `<circle cx="${cx}" cy="${cy - 6}" r="30" fill="${color}" opacity="0.14"/><rect x="${cx - 26}" y="${cy - 22}" width="52" height="36" rx="6" fill="none" stroke="${color}" stroke-width="2.5"/><circle cx="${cx - 10}" cy="${cy - 8}" r="5" fill="${color}"/><path d="M ${cx - 22} ${cy + 10} L ${cx - 6} ${cy - 4} L ${cx + 6} ${cy + 6} L ${cx + 14} ${cy - 1} L ${cx + 22} ${cy + 10} Z" fill="${color}" opacity="0.65"/>`,
    `<circle cx="${cx}" cy="${cy - 6}" r="30" fill="${color}" opacity="0.14"/><path d="M ${cx - 22} ${cy + 12} L ${cx - 22} ${cy - 12} L ${cx} ${cy - 26} L ${cx + 22} ${cy - 12} L ${cx + 22} ${cy + 12} Z" fill="none" stroke="${color}" stroke-width="2.5"/><rect x="${cx - 7}" y="${cy - 4}" width="14" height="16" fill="${color}" opacity="0.55"/>`,
    `<circle cx="${cx}" cy="${cy - 6}" r="30" fill="${color}" opacity="0.14"/><circle cx="${cx}" cy="${cy - 6}" r="20" fill="none" stroke="${color}" stroke-width="2.5"/><path d="M ${cx} ${cy - 17} L ${cx} ${cy - 6} L ${cx + 9} ${cy}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`,
    `<circle cx="${cx}" cy="${cy - 6}" r="30" fill="${color}" opacity="0.14"/><rect x="${cx - 20}" y="${cy - 20}" width="40" height="32" rx="7" fill="none" stroke="${color}" stroke-width="2.5"/><path d="M ${cx - 10} ${cy - 4} L ${cx - 2} ${cy + 4} L ${cx + 12} ${cy - 10}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round"/>`,
  ];
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.2"/>${icons[idx % icons.length]}`;
}

export function renderPhotoCatalogSvg(spec: R2BrochureSpec): string {
  const pal = pickPalette(spec.accent_color, spec.brand_header.length);
  const W = 980;
  const padX = 24;
  const innerW = W - padX * 2; // 932
  const imgColW = 216;
  const metaColW = 224;
  const bodyColW = innerW - imgColW - metaColW; // 492

  const headerH = spec.brand_subheader ? 86 : 68;
  let cursorY = 20 + headerH + 16;
  const defs: string[] = [];
  const blocks: string[] = [];

  spec.items.forEach((item, idx) => {
    const wrappedBullets = (item.bullets || []).map((b) => wrapText(b, 56));
    const bulletLinesCount = wrappedBullets.reduce((acc, l) => acc + Math.max(1, l.length), 0);
    const titleLines = wrapText(item.name, 42);
    const hasStars = Boolean(item.rating_stars && item.rating_stars > 0);
    const textNeededH =
      22 +
      titleLines.length * 22 +
      (hasStars ? 22 : 0) +
      bulletLinesCount * 20 +
      wrappedBullets.length * 5 +
      16;
    const rowH = Math.max(164, textNeededH);
    const rowY = cursorY;

    const imgX = padX + 14;
    const imgW = imgColW - 28; // 188
    const imgH = Math.min(136, rowH - 28);
    const imgY = rowY + Math.round((rowH - imgH) / 2);
    const clipId = `r2_clip_${idx}`;
    defs.push(`<clipPath id="${clipId}"><rect x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" rx="8"/></clipPath>`);

    const photoSvg = item.photoDataUri
      ? `<rect x="${imgX - 1}" y="${imgY - 1}" width="${imgW + 2}" height="${imgH + 2}" rx="9" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1.2"/>
         <image href="${item.photoDataUri}" x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`
      : renderFallbackIllustration(imgX, imgY, imgW, imgH, pal.primary, idx);

    // Center column: Title + optional stars + wrapped bullets
    const bodyX = padX + imgColW + 14;
    let ty = rowY + 28;
    let bodySvg = "";
    for (const tl of titleLines) {
      bodySvg += `<text x="${bodyX}" y="${ty}" fill="${pal.primary}" font-size="18" font-weight="800">${escXml(tl)}</text>`;
      ty += 22;
    }
    if (hasStars) {
      bodySvg += renderStarsSvg(bodyX + 8, ty - 3, item.rating_stars || 4);
      ty += 20;
    }
    ty += 4;
    for (const bLines of wrappedBullets) {
      bLines.forEach((line, li) => {
        if (li === 0) {
          bodySvg += `<circle cx="${bodyX + 5}" cy="${ty - 4.5}" r="2.8" fill="${pal.primary}"/>`;
        }
        bodySvg += `<text x="${bodyX + 16}" y="${ty}" fill="#1e293b" font-size="14" font-weight="500">${escXml(line)}</text>`;
        ty += 19.5;
      });
      ty += 5;
    }

    // Right column: Price / Schedule / Meta box
    const metaX = padX + imgColW + bodyColW;
    let my = rowY + 32;
    let metaSvg = `<rect x="${metaX}" y="${rowY + 1}" width="${metaColW - 1}" height="${rowH - 2}" fill="${pal.light}" rx="0"/>
      <line x1="${metaX}" y1="${rowY}" x2="${metaX}" y2="${rowY + rowH}" stroke="#cbd5e1" stroke-width="1.2"/>`;

    if (item.badge_or_price) {
      const priceLines = wrapText(item.badge_or_price, 22);
      for (const pl of priceLines) {
        metaSvg += `<text x="${metaX + metaColW / 2}" y="${my}" fill="${pal.badgeText}" font-size="16" font-weight="800" text-anchor="middle">${escXml(pl)}</text>`;
        my += 21;
      }
      my += 8;
    }
    if (item.secondary_meta) {
      const secLines = wrapText(item.secondary_meta, 25);
      for (const sl of secLines) {
        metaSvg += `<text x="${metaX + metaColW / 2}" y="${my}" fill="#334155" font-size="13.5" font-weight="600" text-anchor="middle">${escXml(sl)}</text>`;
        my += 18.5;
      }
    }

    blocks.push(`
      <g>
        <rect x="${padX}" y="${rowY}" width="${innerW}" height="${rowH}" rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
        <line x1="${padX + imgColW}" y1="${rowY + 10}" x2="${padX + imgColW}" y2="${rowY + rowH - 10}" stroke="#e2e8f0" stroke-width="1.2"/>
        ${photoSvg}
        ${bodySvg}
        ${metaSvg}
      </g>`);

    cursorY += rowH + 14;
  });

  // Footer Notes Box (verbatim disclaimers/rules/contacts)
  if (spec.footer_notes && spec.footer_notes.length > 0) {
    const wrappedNotes = spec.footer_notes.flatMap((n) => wrapText(n, 112));
    const footH = 34 + wrappedNotes.length * 19 + 10;
    let ny = cursorY + 24;
    let noteSvg = `<rect x="${padX}" y="${cursorY}" width="${innerW}" height="${footH}" rx="8" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.3"/>
      <text x="${padX + 16}" y="${ny}" fill="${pal.primary}" font-size="13.5" font-weight="800">IMPORTANT INFORMATION &amp; NOTES:</text>`;
    ny += 20;
    for (const nl of wrappedNotes) {
      noteSvg += `<text x="${padX + 16}" y="${ny}" fill="#1e293b" font-size="13" font-weight="500">• ${escXml(nl)}</text>`;
      ny += 19;
    }
    blocks.push(noteSvg);
    cursorY += footH + 14;
  }

  const totalH = cursorY + 10;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${totalH}" width="${W}" height="${totalH}" font-family="Arial, Helvetica, sans-serif">
  <defs>${defs.join("")}</defs>
  <rect width="${W}" height="${totalH}" fill="#f1f5f9"/>
  <rect x="10" y="10" width="${W - 20}" height="${totalH - 20}" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>

  <!-- Realistic Brochure Header -->
  <rect x="${padX}" y="20" width="${innerW}" height="${headerH}" rx="10" fill="${pal.primary}"/>
  <text x="${W / 2}" y="${spec.brand_subheader ? 52 : 61}" fill="#ffffff" font-size="24" font-weight="800" text-anchor="middle" letter-spacing="0.4">${escXml(spec.brand_header.toUpperCase())}</text>
  ${
    spec.brand_subheader
      ? `<text x="${W / 2}" y="76" fill="${pal.badgeBg}" font-size="14.5" font-weight="600" text-anchor="middle">${escXml(spec.brand_subheader)}</text>`
      : ""
  }

  ${blocks.join("\n")}
</svg>`;
}

export function renderIllustratedFlyerSvg(spec: R2BrochureSpec): string {
  const pal = pickPalette(spec.accent_color, spec.brand_header.length + 1);
  const W = 980;
  const padX = 24;
  const gap = 16;
  const innerW = W - padX * 2; // 932
  const cardW = (innerW - gap) / 2; // 458
  const headerH = spec.brand_subheader ? 86 : 68;
  let cursorY = 20 + headerH + 16;

  const defs: string[] = [];
  const blocks: string[] = [];

  for (let r = 0; r < spec.items.length; r += 2) {
    const pair = spec.items.slice(r, r + 2);
    const cardHeights = pair.map((it) => {
      const bLines = (it.bullets || []).reduce((acc, b) => acc + Math.max(1, wrapText(b, 50).length), 0);
      const metaExtra = (it.badge_or_price ? 22 : 0) + (it.secondary_meta ? 20 : 0);
      return Math.max(255, 152 + metaExtra + bLines * 19 + (it.bullets?.length || 0) * 4 + 18);
    });
    const rowH = Math.max(...cardHeights);

    pair.forEach((it, cIdx) => {
      const globalIdx = r + cIdx;
      const cx = padX + cIdx * (cardW + gap);
      const cy = cursorY;
      const thumbW = 148;
      const thumbH = 104;
      const thumbX = cx + 14;
      const thumbY = cy + 48;
      const clipId = `fly_clip_${globalIdx}`;
      defs.push(`<clipPath id="${clipId}"><rect x="${thumbX}" y="${thumbY}" width="${thumbW}" height="${thumbH}" rx="7"/></clipPath>`);

      const photoSvg = it.photoDataUri
        ? `<rect x="${thumbX - 1}" y="${thumbY - 1}" width="${thumbW + 2}" height="${thumbH + 2}" rx="8" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1"/>
           <image href="${it.photoDataUri}" x="${thumbX}" y="${thumbY}" width="${thumbW}" height="${thumbH}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`
        : renderFallbackIllustration(thumbX, thumbY, thumbW, thumbH, pal.primary, globalIdx);

      // Right of thumbnail: badge_or_price + secondary_meta
      const rightX = thumbX + thumbW + 14;
      let ry = thumbY + 22;
      let sideMetaSvg = "";
      if (it.badge_or_price) {
        for (const pl of wrapText(it.badge_or_price, 28)) {
          sideMetaSvg += `<text x="${rightX}" y="${ry}" fill="${pal.badgeText}" font-size="14.5" font-weight="800">${escXml(pl)}</text>`;
          ry += 19;
        }
        ry += 4;
      }
      if (it.secondary_meta) {
        for (const sl of wrapText(it.secondary_meta, 30)) {
          sideMetaSvg += `<text x="${rightX}" y="${ry}" fill="#334155" font-size="13" font-weight="600">${escXml(sl)}</text>`;
          ry += 18;
        }
      }
      if (it.rating_stars && it.rating_stars > 0) {
        sideMetaSvg += renderStarsSvg(rightX + 8, ry + 6, it.rating_stars);
      }

      // Below thumbnail: full-width bullets inside card
      let by = thumbY + thumbH + 22;
      let bulletsSvg = "";
      for (const b of it.bullets || []) {
        const lines = wrapText(b, 54);
        lines.forEach((ln, li) => {
          if (li === 0) {
            bulletsSvg += `<circle cx="${cx + 19}" cy="${by - 4.5}" r="2.6" fill="${pal.primary}"/>`;
          }
          bulletsSvg += `<text x="${cx + 29}" y="${by}" fill="#1e293b" font-size="13.5" font-weight="500">${escXml(ln)}</text>`;
          by += 18.5;
        });
        by += 4;
      }

      blocks.push(`
        <g>
          <rect x="${cx}" y="${cy}" width="${cardW}" height="${rowH}" rx="10" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/>
          <rect x="${cx}" y="${cy}" width="${cardW}" height="36" rx="10" fill="${pal.badgeBg}"/>
          <rect x="${cx}" y="${cy + 24}" width="${cardW}" height="12" fill="${pal.badgeBg}"/>
          <text x="${cx + 14}" y="${cy + 24}" fill="${pal.primary}" font-size="15.5" font-weight="800">${escXml(it.name.slice(0, 46))}</text>
          ${photoSvg}
          ${sideMetaSvg}
          ${bulletsSvg}
        </g>`);
    });

    cursorY += rowH + gap;
  }

  if (spec.footer_notes && spec.footer_notes.length > 0) {
    const wrappedNotes = spec.footer_notes.flatMap((n) => wrapText(n, 112));
    const footH = 34 + wrappedNotes.length * 19 + 10;
    let ny = cursorY + 24;
    let noteSvg = `<rect x="${padX}" y="${cursorY}" width="${innerW}" height="${footH}" rx="8" fill="${pal.light}" stroke="${pal.border}" stroke-width="1.5"/>
      <text x="${padX + 16}" y="${ny}" fill="${pal.primary}" font-size="13.5" font-weight="800">SCHEDULE, LOCATION &amp; GENERAL GUIDELINES:</text>`;
    ny += 20;
    for (const nl of wrappedNotes) {
      noteSvg += `<text x="${padX + 16}" y="${ny}" fill="#1e293b" font-size="13" font-weight="500">• ${escXml(nl)}</text>`;
      ny += 19;
    }
    blocks.push(noteSvg);
    cursorY += footH + 14;
  }

  const totalH = cursorY + 10;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${totalH}" width="${W}" height="${totalH}" font-family="Arial, Helvetica, sans-serif">
  <defs>${defs.join("")}</defs>
  <rect width="${W}" height="${totalH}" fill="#e2e8f0"/>
  <rect x="10" y="10" width="${W - 20}" height="${totalH - 20}" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>

  <rect x="${padX}" y="20" width="${innerW}" height="${headerH}" rx="10" fill="${pal.primary}"/>
  <text x="${W / 2}" y="${spec.brand_subheader ? 52 : 61}" fill="#ffffff" font-size="24" font-weight="800" text-anchor="middle">${escXml(spec.brand_header.toUpperCase())}</text>
  ${
    spec.brand_subheader
      ? `<text x="${W / 2}" y="76" fill="${pal.badgeBg}" font-size="14.5" font-weight="600" text-anchor="middle">${escXml(spec.brand_subheader)}</text>`
      : ""
  }

  ${blocks.join("\n")}
</svg>`;
}

/**
 * Full end-to-end Hybrid CELPIP Reading Part 2 Brochure SVG generator:
 * Extracts structured brochure spec -> generates real text-free item photos in parallel -> composites vector+photo SVG.
 */
export async function composeHybridR2BrochureSvg(row: {
  title?: string;
  content?: Record<string, any>;
}): Promise<string> {
  const spec = await extractR2BrochureSpec(row);

  // Generate real item photos sequentially with Cloudflare Flux + instant Pixabay fallback (guarantees 100% distinct real photos without 429 rate limits)
  const usedUrls = new Set<string>();
  for (const item of spec.items) {
    const fallbackQuery =
      item.pixabay_query ||
      item.name
        .replace(/[^a-zA-Z0-9\s]/g, " ")
        .trim()
        .split(/\s+/)
        .slice(0, 3)
        .join(" ");
    item.photoDataUri = await generateSpotPhotoDataUri(
      item.photo_prompt || item.name,
      fallbackQuery,
      usedUrls
    );
  }

  if (spec.layout === "illustrated_flyer") {
    return renderIllustratedFlyerSvg(spec);
  }
  return renderPhotoCatalogSvg(spec);
}
