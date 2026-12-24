import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

async function updateRow(id, mutator, label) {
  const { data: row, error } = await sb.from("exam_questions").select("id, question_number, content").eq("id", id).single();
  if (error || !row) { console.error("NOT FOUND:", id, label); return; }
  const c = JSON.parse(JSON.stringify(row.content || {}));
  mutator(c);
  const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", id);
  if (uErr) console.error("ERR:", id, uErr.message);
  else console.log(`FIXED ${row.question_number || id} — ${label}`);
}

// 1) #9 #CR-3664: Rotate A/B/C image_urls so each matches its real photo
await updateRow("crawler_3dfbccfceac11881", (c) => {
  const imgOldA = c.compare_options[0].image_url; // actually Music Camp
  const imgOldB = c.compare_options[1].image_url; // actually Track & Field
  const imgOldC = c.compare_counter_option.image_url; // actually Creative Writing
  c.compare_options[0].image_url = imgOldC; // Creative Writing Camp
  c.compare_options[1].image_url = imgOldA; // Music Exploration Camp
  c.compare_counter_option.image_url = imgOldB; // Track and Field Camp
}, "rotated A/B/C camp photos to match titles & bullets");

// 2) #51 #CR-5150 C: Restore Air Travel Itinerary matching flight photo + prompt
await updateRow("crawler_af1c5fee78d1bea4", (c) => {
  c.compare_counter_option = {
    ...c.compare_counter_option,
    name: "Air Travel Itinerary",
    title: "Air Travel Itinerary",
    badge: "Your Friend's Choice",
    price: "",
    specs: [
      "Direct flights between major European cities",
      "Fastest travel option across long distances",
      "Saves time for sightseeing at each destination",
    ],
  };
  c.compare_counter_option.bullets = c.compare_counter_option.specs;
}, "restored C to Air Travel Itinerary matching flight photo");

// 3) #52 #CR-4973: Swap B <-> C image URLs so Portside Grill logo sits on Portside Grill
await updateRow("crawler_bc6ee077367379d6", (c) => {
  const tmp = c.compare_options[1].image_url;
  c.compare_options[1].image_url = c.compare_counter_option.image_url;
  c.compare_counter_option.image_url = tmp;
}, "swapped B <-> C images so Portside Grill logo matches C");

// 4) #5 #CR-3947 A: Fix truncated "play with a"
await updateRow("crawler_5734bb988296215a", (c) => {
  const s = c.compare_options?.[0]?.specs || [];
  c.compare_options[0].specs = s.map((x) => String(x).replace(/play with a\s*$/i, "play with a band"));
}, "fixed truncated Saxophone bullet");

// 5) #32 #CR-5225 B: Split merged bullet
await updateRow("crawler_1f4e0b8663d55360", (c) => {
  const s = (c.compare_options?.[1]?.specs || []).flatMap((x) =>
    String(x).includes("Purpose: building muscle Lifetime warranty")
      ? ["Purpose: building muscle", "Lifetime warranty"]
      : [x]
  );
  c.compare_options[1].specs = s;
}, "split Free Weight Set bullet");

// 6) #34 #CR-5170 B: Split merged bullet
await updateRow("crawler_28e2c147761e7ee3", (c) => {
  const s = (c.compare_options?.[1]?.specs || []).flatMap((x) =>
    String(x).includes("Bad fuel economy") && String(x).includes("Number of seats")
      ? ["Number of seats: 7", "Bad fuel economy"]
      : [x]
  );
  c.compare_options[1].specs = s;
}, "split Road Trip Van bullet");

// 7) #41 #CR-5181 B: Split merged bullet
await updateRow("crawler_68e3e277f62c8f92", (c) => {
  const s = (c.compare_options?.[1]?.specs || []).flatMap((x) =>
    String(x).includes("Season length:") && String(x).includes("Go every weekend")
      ? ["Go every weekend", "Season length: 6 months"]
      : [x]
  );
  c.compare_options[1].specs = s;
}, "split Weekend Ski Trips bullet");

// 8) #48 #CR-4768 B: Fix typo 1000p -> 1080p
await updateRow("crawler_9a7ab2d2db9f8302", (c) => {
  const s = c.compare_options?.[1]?.specs || [];
  c.compare_options[1].specs = s.map((x) => String(x).replace(/\b1000p\b/gi, "1080p"));
}, "fixed 1000p -> 1080p typo");

// 9) #59 studio_40df0f9ab7a4 C: Ensure 3 clean distinct bullets
await updateRow("studio_40df0f9ab7a4", (c) => {
  c.compare_counter_option.specs = [
    "Costs $180 per night",
    "Located in the forest",
    "Cozy lodge accommodation",
  ];
  c.compare_counter_option.bullets = c.compare_counter_option.specs;
}, "ensured 3 clean bullets on Mountain View Lodge");

// 10) Check live HTTP status of #1 #CR-SET04B images
const { data: gRow } = await sb.from("exam_questions").select("content").eq("id", "celpip_s5_set04b_glasses").single();
if (gRow) {
  console.log("\n=== Checking #CR-SET04B image URLs ===");
  for (const [lbl, u] of [
    ["A", gRow.content?.compare_options?.[0]?.image_url],
    ["B", gRow.content?.compare_options?.[1]?.image_url],
    ["C", gRow.content?.compare_counter_option?.image_url],
  ]) {
    try {
      const r = await fetch(u, { method: "HEAD", signal: AbortSignal.timeout(8000) });
      console.log(`  [${lbl}] HTTP ${r.status} -> ${u}`);
    } catch (e) {
      console.log(`  [${lbl}] ERR ${e.message} -> ${u}`);
    }
  }
}
