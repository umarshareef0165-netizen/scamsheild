import { NextResponse } from "next/server";
import { analyzeMessage } from "@/lib/engine";
import { loadTestSet } from "@/lib/dataset";

// Runs the deterministic engine over the 40-message held-out test set
// and reports the MEASURED confusion counts. No accuracy is claimed —
// these numbers are computed here, on hand-written samples.
export async function GET() {
  const testSet = loadTestSet();
  let tp = 0; // scam correctly flagged SCAM
  let fp = 0; // legit wrongly flagged SCAM or SUSPICIOUS
  let tn = 0; // legit correctly SAFE
  let fn = 0; // scam missed (SAFE or SUSPICIOUS)
  const misses: { id: string; label: string; verdict: string; score: number; text: string }[] = [];

  for (const m of testSet) {
    const r = analyzeMessage(m.text);
    if (m.label === "scam") {
      if (r.verdict === "SCAM") tp++;
      else {
        fn++;
        misses.push({ id: m.id, label: m.label, verdict: r.verdict, score: r.riskScore, text: m.text });
      }
    } else {
      if (r.verdict === "SAFE") tn++;
      else {
        fp++;
        misses.push({ id: m.id, label: m.label, verdict: r.verdict, score: r.riskScore, text: m.text });
      }
    }
  }

  const total = testSet.length;
  const accuracy = total ? (tp + tn) / total : 0;
  const precision = tp + fp ? tp / (tp + fp) : 0;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const round = (n: number) => Math.round(n * 1000) / 10;

  return NextResponse.json({
    testSetSize: total,
    scamTotal: testSet.filter((m) => m.label === "scam").length,
    legitTotal: testSet.filter((m) => m.label === "legit").length,
    tp,
    fp,
    tn,
    fn,
    accuracyPct: round(accuracy),
    precisionPct: round(precision),
    recallPct: round(recall),
    misses,
    note: "Baseline deterministic engine only. The Adaption-improved run is pending the Adaption account and will be shown here as a before/after comparison once run.",
  });
}
