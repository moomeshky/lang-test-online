import { createClient } from "@supabase/supabase-js";
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const fixes = [
  {
    id: "crawler_bc6ee077367379d6", // #CR-4973
    b: {
      specs: [
        "30 minute drive from office",
        "Free valet parking",
        "Buffet price $49.99 per person",
        "All types of seafood and other meat available",
        "One complimentary drink per person",
        "No dessert",
      ],
    },
    c: {
      name: "Portside Grill",
      title: "Portside Grill",
      badge: "Your Boss's Choice",
      specs: [
        "45 minute drive from office",
        "$5 valet charges",
        "Buffet price $42.99 per person",
        "All types of seafood available",
        "One complimentary drink plus one refill available",
        "1 dessert",
      ],
    },
  },
  {
    id: "crawler_af1c5fee78d1bea4", // #CR-5150
    a: {
      specs: [
        "Cost: $1500",
        "Length of trip: 15 days",
        "Accommodations: Hotels ($1000)",
        "Agenda: Visiting all major parts of Europe (East, West, North, South)",
      ],
    },
    b: {
      specs: [
        "Rail pass: $500",
        "Length of trip: 12 days",
        "Accommodations: Hostels ($600)",
        "Agenda: Visiting major cities and tourist attractions",
      ],
    },
  },
  {
    id: "crawler_49253e1f6bc17a49", // #CR-5169
    b: {
      specs: [
        "Cost: $1000",
        "Warranty: 1 year",
        "Medium screen size",
        "Good for doing schoolwork",
      ],
    },
    c: {
      name: "Tablet",
      title: "Tablet",
      badge: "Your Brother's Choice",
      specs: [
        "Cost: $700",
        "Warranty: 6 months",
        "Small screen size",
        "Excellent battery life",
      ],
    },
  },
  {
    id: "crawler_3082de5e80e2aab1", // #CR-5149
    b: {
      specs: [
        "Program cost: $10,000",
        "Duration: 9 months",
        "Salary after graduation: $30,000",
      ],
    },
    c: {
      name: "Morning Classes",
      title: "Morning Classes",
      badge: "Your Sister's Choice",
      specs: [
        "Tuition cost: $20,000",
        "Duration: 1 year",
        "Salary after graduation: $45,000",
      ],
    },
  },
];

for (const f of fixes) {
  const { data: row, error } = await sb.from("exam_questions").select("id, question_number, content").eq("id", f.id).single();
  if (error || !row) { console.error("NOT FOUND:", f.id); continue; }
  const c = { ...(row.content || {}) };
  const opts = [...(c.compare_options || [])];
  if (f.a && opts[0]) opts[0] = { ...opts[0], price: "", specs: f.a.specs, bullets: f.a.specs };
  if (f.b && opts[1]) opts[1] = { ...opts[1], price: "", specs: f.b.specs, bullets: f.b.specs };
  c.compare_options = opts;
  if (f.c && c.compare_counter_option) {
    c.compare_counter_option = {
      ...c.compare_counter_option,
      name: f.c.name,
      title: f.c.title,
      badge: f.c.badge,
      price: "",
      specs: f.c.specs,
      bullets: f.c.specs,
    };
  }
  const { error: uErr } = await sb.from("exam_questions").update({ content: c }).eq("id", f.id);
  if (uErr) console.error("ERR:", f.id, uErr.message);
  else console.log(`FIXED ${row.question_number} (${f.id})`);
}
