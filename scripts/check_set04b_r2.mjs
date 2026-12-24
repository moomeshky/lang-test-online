const base = "https://pub-1a382c5ecd57435885110c40971d7d33.r2.dev";
const paths = [
  "/pack/4/B/speaking/images/CE_S_compare_1.jpg",
  "/pack/4/B/speaking/images/CE_S_compare_1.JPG",
  "/pack/4/B/speaking/images/CE_S_compare_1.png",
  "/pack/4/b/speaking/images/CE_S_compare_1.jpg",
  "/pack/4/B/speaking/images/CE_S_compare_2.jpg",
  "/pack/4/B/speaking/images/CE_S_compare_3.jpg",
];
for (const p of paths) {
  try {
    const r = await fetch(base + p, { method: "GET", signal: AbortSignal.timeout(8000) });
    console.log(`GET ${r.status} (${r.headers.get("content-type")}) -> ${p}`);
  } catch (e) {
    console.log(`ERR ${e.message} -> ${p}`);
  }
}
