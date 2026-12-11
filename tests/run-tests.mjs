// ScamShield tests — run with `npm test` (node tests/run-tests.mjs).
// Part A: deterministic engine, imported directly (Node 24 type-stripping).
// Part B: LLM client with stubbed fetch (no real keys, no network).
// Pass bars: all 5 UI samples correct; seed dataset accuracy >= 90%;
// held-out test set accuracy >= 80% (reported, never tuned on).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { analyzeMessage, detectLanguage } = await import(new URL("../lib/engine.ts", import.meta.url).href);
const llm = await import(new URL("../lib/llm.ts", import.meta.url).href);

const dataset = JSON.parse(readFileSync(join(root, "data/scam-dataset.json"), "utf8")).messages;
const testSet = JSON.parse(readFileSync(join(root, "data/test-set.json"), "utf8")).messages;
const { SAMPLES } = await import(new URL("../lib/samples.ts", import.meta.url).href);

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

// ---------- Part A1: UI samples must classify exactly ----------
for (const s of SAMPLES) {
  const r = analyzeMessage(s.text);
  const want = s.label === "scam" ? "SCAM" : "SAFE";
  check(`sample ${s.id} -> ${want}`, r.verdict === want, `got ${r.verdict} (score ${r.riskScore})`);
}

// ---------- Part A2: seed dataset (61) ----------
let dsTp = 0, dsFn = 0, dsTn = 0, dsFp = 0;
const dsMisses = [];
for (const m of dataset) {
  const r = analyzeMessage(m.text);
  if (m.label === "scam") {
    if (r.verdict === "SCAM") dsTp++;
    else { dsFn++; dsMisses.push(`${m.id} scam -> ${r.verdict} (${r.riskScore}) :: ${m.text.slice(0, 70)}`); }
  } else {
    if (r.verdict === "SAFE") dsTn++;
    else { dsFp++; dsMisses.push(`${m.id} legit -> ${r.verdict} (${r.riskScore}) :: ${m.text.slice(0, 70)}`); }
  }
}
const dsAcc = Math.round(((dsTp + dsTn) / dataset.length) * 1000) / 10;
console.log(`\nSeed dataset (${dataset.length}): TP ${dsTp} FN ${dsFn} TN ${dsTn} FP ${dsFp} — accuracy ${dsAcc}%`);
for (const m of dsMisses) console.log(`  MISS  ${m}`);
check("seed dataset accuracy >= 90%", dsAcc >= 90, `${dsAcc}%`);
check("seed dataset scam recall >= 90%", dsTp / dataset.filter((m) => m.label === "scam").length >= 0.9, `${dsTp}/${dataset.filter((m) => m.label === "scam").length}`);
check("seed dataset legit accuracy >= 90%", dsTn / dataset.filter((m) => m.label === "legit").length >= 0.9, `${dsTn}/${dataset.filter((m) => m.label === "legit").length}`);

// ---------- Part A3: held-out test set (41) — report only, never tuned on ----------
let tsTp = 0, tsFn = 0, tsTn = 0, tsFp = 0;
const tsMisses = [];
for (const m of testSet) {
  const r = analyzeMessage(m.text);
  if (m.label === "scam") {
    if (r.verdict === "SCAM") tsTp++;
    else { tsFn++; tsMisses.push(`${m.id} scam -> ${r.verdict} (${r.riskScore}) :: ${m.text.slice(0, 70)}`); }
  } else {
    if (r.verdict === "SAFE") tsTn++;
    else { tsFp++; tsMisses.push(`${m.id} legit -> ${r.verdict} (${r.riskScore}) :: ${m.text.slice(0, 70)}`); }
  }
}
const tsAcc = Math.round(((tsTp + tsTn) / testSet.length) * 1000) / 10;
console.log(`\nHeld-out test set (${testSet.length}): TP ${tsTp} FN ${tsFn} TN ${tsTn} FP ${tsFp} — accuracy ${tsAcc}%`);
for (const m of tsMisses) console.log(`  MISS  ${m}`);
check("held-out test set accuracy >= 80%", tsAcc >= 80, `${tsAcc}%`);

// ---------- Part A4: language ID + highlight bounds ----------
check("language: Roman Urdu detected", detectLanguage("Apka account band ho raha hai, foran OTP bhejein") === "Roman Urdu");
check("language: English detected", detectLanguage("Your account has been debited by Rs 1,200 at the store.") === "English");
check("language: Urdu script detected", detectLanguage("آپ کا اکاؤنٹ بند ہو رہا ہے") === "Urdu (script)");
{
  const r = analyzeMessage(SAMPLES[0].text);
  const okBounds = r.highlights.every((h) => h.start >= 0 && h.end <= SAMPLES[0].text.length && h.start < h.end);
  const noOverlap = r.highlights.every((h, i) => i === 0 || h.start >= r.highlights[i - 1].end);
  check("highlights within bounds, non-overlapping", okBounds && noOverlap, `${r.highlights.length} spans`);
  check("empty message is SAFE with score 0", analyzeMessage("").verdict === "SAFE" && analyzeMessage("").riskScore === 0);
  // Dec 11 calibration: a bank warning that quotes scam vocabulary is a
  // warning, not a scam — disclaimer + no payment/link/prize signal => SAFE.
  {
    const w = analyzeMessage("HBL Alert: Never share your OTP with anyone. Bank kabhi OTP nahi maangta. Agar kisi ne OTP manga to foran helpline par call karein.");
    check("bank warning with disclaimer is SAFE", w.verdict === "SAFE", `got ${w.verdict} (${w.riskScore})`);
  }
  // ... and a disclaimer must NOT rescue a real demand.
  {
    const d = analyzeMessage("State Bank ki taraf se: apna CNIC number aur bank details abhi bhejein. Never share your OTP with anyone.");
    check("disclaimer does not rescue a CNIC/bank-details demand", d.verdict === "SCAM", `got ${d.verdict} (${d.riskScore})`);
  }
}

// ---------- Part B: LLM client with stubbed fetch ----------
const realFetch = globalThis.fetch;
function stubFetch(handler) {
  globalThis.fetch = handler;
}
function restoreFetch() {
  globalThis.fetch = realFetch;
}

process.env.PRUNE_API_KEY = "prune_test_key";
stubFetch(async (url) => {
  if (!String(url).includes("withprune.com")) throw new Error("unexpected URL " + url);
  return {
    status: 200,
    ok: true,
    json: async () => ({
      choices: [{ message: { content: '{"agree": true, "confidence": 88, "reason": "Clear OTP demand."}' } }],
      prune_metadata: { receipt_id: "rcpt_test_123", cost_usd: 0.0004, shield: [] },
    }),
  };
});
{
  const res = await llm.runLlmAgent('{"test": true}');
  check("prune route parses JSON + captures receipt", res.ok && res.data.agree === true && res.receipt.receiptId === "rcpt_test_123" && res.receipt.costUsd === 0.0004, JSON.stringify(res.receipt));
}
stubFetch(async () => ({ status: 429, ok: false, json: async () => ({}) }));
{
  const res = await llm.runLlmAgent('{"test": true}');
  check("prune 429 is a typed failure (not a crash)", !res.ok && (res.receipt.error || "").includes("429"), res.receipt.error || "");
}
restoreFetch();
delete process.env.PRUNE_API_KEY;
delete process.env.GEMINI_API_KEY;
{
  const res = await llm.runLlmAgent('{"test": true}');
  check("no keys -> provider none, typed failure", !res.ok && res.receipt.provider === "none", res.receipt.provider);
}

console.log(`\n${failures === 0 ? "ALL TESTS PASSED" : failures + " TEST(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
