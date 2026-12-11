"use client";

import { useEffect, useState } from "react";

interface EvalResult {
  testSetSize: number;
  scamTotal: number;
  legitTotal: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  accuracyPct: number;
  precisionPct: number;
  recallPct: number;
  misses: { id: string; label: string; verdict: string; score: number; text: string }[];
  note: string;
}

export default function Evaluation() {
  const [data, setData] = useState<EvalResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/evaluate")
      .then((r) => r.json())
      .then((d) => setData(d as EvalResult))
      .catch(() => setError("Evaluation load nahi hui — dobara try karein."));
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold">Evaluation — 41-message held-out test set</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Ye numbers measure kiye gaye hain — claim nahi kiye gaye. Deterministic engine ko
          21 scam + 20 legit hand-written messages par chalaya gaya jo dataset tuning mein
          use nahi hue.
        </p>
        <p className="mt-2 text-sm">
          <a href="/" className="underline">
            ← Back to ScamShield
          </a>
        </p>
      </header>

      {error && <p className="text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="text-sm">Loading…</p>}

      {data && (
        <section className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
              <p className="text-xs" style={{ color: "var(--muted)" }}>Accuracy</p>
              <p className="text-2xl font-bold">{data.accuracyPct}%</p>
            </div>
            <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
              <p className="text-xs" style={{ color: "var(--muted)" }}>Precision (scam calls correct)</p>
              <p className="text-2xl font-bold">{data.precisionPct}%</p>
            </div>
            <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
              <p className="text-xs" style={{ color: "var(--muted)" }}>Recall (scams caught)</p>
              <p className="text-2xl font-bold">{data.recallPct}%</p>
            </div>
          </div>

          <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-sm font-semibold">Confusion counts (n = {data.testSetSize})</h2>
            <table className="mt-2 w-full text-sm">
              <tbody>
                <tr>
                  <td className="py-1">True positives — scam correctly flagged SCAM</td>
                  <td className="py-1 text-right font-bold">{data.tp} / {data.scamTotal}</td>
                </tr>
                <tr>
                  <td className="py-1">False negatives — scam missed</td>
                  <td className="py-1 text-right font-bold">{data.fn} / {data.scamTotal}</td>
                </tr>
                <tr>
                  <td className="py-1">True negatives — legit correctly SAFE</td>
                  <td className="py-1 text-right font-bold">{data.tn} / {data.legitTotal}</td>
                </tr>
                <tr>
                  <td className="py-1">False positives — legit wrongly flagged</td>
                  <td className="py-1 text-right font-bold">{data.fp} / {data.legitTotal}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {data.misses.length > 0 && (
            <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
              <h2 className="text-sm font-semibold">Misses ({data.misses.length}) — honestly shown</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {data.misses.map((m) => (
                  <li key={m.id}>
                    <span className="font-semibold">{m.id}</span> — labelled {m.label}, got{" "}
                    {m.verdict} (score {m.score}): “{m.text}”
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-sm font-semibold">Adaption before / after</h2>
            <p className="mt-2 text-sm">
              <strong>Baseline (this page):</strong> deterministic engine, seed dataset of 61
              hand-written messages.
            </p>
            <p className="mt-2 text-sm">
              <strong>Improved (pending):</strong> {data.note}
            </p>
            <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
              Once the Adaption account is connected, the seed is expanded with Invent a
              Dataset / Adaptive Data, the improved data is evaluated on this same fixed
              41-message set, and both numbers appear here side by side.
            </p>
          </div>

          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Honest limit: 41 hand-written messages is a small test set. These numbers
            describe the demo corpus only — they are not a claim about real-world accuracy.
            One held-out case (t-s21) is a regression case added Dec 11, 2026 after a live
            calibration fix.
          </p>
        </section>
      )}
    </main>
  );
}
