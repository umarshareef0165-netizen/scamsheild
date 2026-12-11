"use client";

import { useEffect, useState } from "react";
import type { PipelineResult } from "@/lib/agents";
import { SAMPLES } from "@/lib/samples";

interface HistoryItem {
  text: string;
  verdict: string;
  score: number;
  language: string;
  at: string;
}

const VERDICT_STYLE: Record<string, { bg: string; fg: string; label: string; labelUr: string }> = {
  SCAM: { bg: "var(--danger-bg)", fg: "var(--danger)", label: "SCAM", labelUr: "Scam hai" },
  SUSPICIOUS: { bg: "var(--warning-bg)", fg: "var(--warning)", label: "SUSPICIOUS", labelUr: "Mashkook hai" },
  SAFE: { bg: "var(--success-bg)", fg: "var(--success)", label: "SAFE", labelUr: "Mehfooz lagta hai" },
};

function renderHighlighted(text: string, result: PipelineResult) {
  if (!result.highlights.length) return <span>{text}</span>;
  const parts: React.ReactNode[] = [];
  let pos = 0;
  result.highlights.forEach((h, i) => {
    if (h.start > pos) parts.push(<span key={`t${i}`}>{text.slice(pos, h.start)}</span>);
    parts.push(
      <mark
        key={`h${i}`}
        className={result.verdict === "SCAM" ? "hl-scam" : "hl-suspicious"}
        title={h.label}
      >
        {text.slice(h.start, h.end)}
      </mark>
    );
    pos = h.end;
  });
  if (pos < text.length) parts.push(<span key="tail">{text.slice(pos)}</span>);
  return <>{parts}</>;
}

export default function Home() {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [copied, setCopied] = useState(false);
  const [showTrace, setShowTrace] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("scamsheild-history");
      if (raw) setHistory(JSON.parse(raw) as HistoryItem[]);
    } catch {
      /* ignore */
    }
  }, []);

  function saveHistory(r: PipelineResult, input: string) {
    const item: HistoryItem = {
      text: input,
      verdict: r.verdict,
      score: r.riskScore,
      language: r.language,
      at: new Date().toISOString(),
    };
    const next = [item, ...history].slice(0, 10);
    setHistory(next);
    try {
      localStorage.setItem("scamsheild-history", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  async function analyze(input: string) {
    const msg = input.trim();
    if (!msg) {
      setError("Pehle koi message paste karein.");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Analysis failed.");
        return;
      }
      setResult(data as PipelineResult);
      saveHistory(data as PipelineResult, msg);
    } catch {
      setError("Network error — dobara try karein.");
    } finally {
      setLoading(false);
    }
  }

  const style = result ? VERDICT_STYLE[result.verdict] : null;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-6">
        <h1 className="text-3xl font-bold">ScamShield</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          Roman Urdu scam detector — WhatsApp / SMS message paste karein, 6-agent pipeline
          verdict dega, manipulation tricks highlight karega, aur safe reply draft karega.
        </p>
        <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>
          HackOdisha 6.0 · Prune + Adaption tracks ·{" "}
          <a href="/evaluation" className="underline">
            Evaluation (41-message test set)
          </a>{" "}
          ·{" "}
          <a
            href="https://github.com/umarshareef0165-netizen/scamsheild"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            GitHub
          </a>
        </p>
      </header>

      <section className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
        <label htmlFor="msg" className="text-sm font-semibold">
          Message paste karein
        </label>
        <textarea
          id="msg"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          maxLength={2000}
          placeholder="Yahan WhatsApp ya SMS message paste karein… (Roman Urdu, Urdu, ya English)"
          className="mt-2 w-full rounded-md border p-3 text-sm"
          style={{ borderColor: "var(--border)" }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            onClick={() => analyze(text)}
            disabled={loading}
            className="rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: "var(--accent)" }}
          >
            {loading ? "Checking…" : "Check karein"}
          </button>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            {text.length}/2000
          </span>
        </div>
        {loading && (
          <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>
            6 agents check kar rahe hain — Normalizer → Pattern Hunter → Verifier →
            Judge → Explainer → Safe-Reply Drafter…
          </p>
        )}
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}

        <div className="mt-4">
          <p className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
            SAMPLES — ek click mein try karein:
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setText(s.text);
                  analyze(s.text);
                }}
                className="rounded-full border px-3 py-1 text-xs"
                style={{
                  borderColor: s.label === "scam" ? "#fca5a5" : "#86efac",
                  background: s.label === "scam" ? "#fef2f2" : "#f0fdf4",
                }}
                title={s.titleUr}
              >
                {s.label === "scam" ? "🚩 " : "✅ "}
                {s.title}
              </button>
            ))}
          </div>
        </div>
      </section>

      {result && style && (
        <section className="mt-4 space-y-4">
          <div
            className="rounded-lg border p-4"
            style={{ background: style.bg, borderColor: "var(--border)" }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl font-bold" style={{ color: style.fg }}>
                {style.label}
              </span>
              <span className="text-sm font-semibold" style={{ color: style.fg }}>
                {style.labelUr}
              </span>
              <span
                className="ml-auto rounded-full border px-2 py-0.5 text-xs font-semibold"
                style={{ borderColor: "var(--border)", background: "#fff" }}
                title={
                  result.mode === "live"
                    ? "Live model calls succeeded for at least one agent."
                    : "No model key is configured — the deterministic engine produced this verdict."
                }
              >
                {result.mode === "live" ? "● LIVE AI" : "● DETERMINISTIC"}
              </span>
            </div>
            <div className="mt-3">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
                <span>Confidence (heuristic): {result.confidence}%</span>
                <span>Risk score: {result.riskScore}/100</span>
                <span>Language: {result.language}</span>
              </div>
              {result.mode === "live" && (
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  {result.provider}
                  {result.receipts.length > 0 &&
                    ` · ${result.receipts.filter((r) => r.ok).length}/${result.receipts.length} live receipts`}
                  {(() => {
                    const costs = result.receipts
                      .map((r) => r.costUsd)
                      .filter((c): c is number => typeof c === "number");
                    return costs.length > 0
                      ? ` · total cost $${costs.reduce((a, b) => a + b, 0).toFixed(6)}`
                      : " · cost not returned by gateway";
                  })()}
                </p>
              )}
              <div className="mt-1 h-2 w-full rounded bg-white">
                <div
                  className="h-2 rounded"
                  style={{
                    width: `${result.confidence}%`,
                    background: style.fg,
                  }}
                />
              </div>
            </div>
            {result.judgeDisagreement && (
              <p className="mt-2 text-xs">
                Note: the live model disagreed with the deterministic verdict band — the
                deterministic verdict was kept.
              </p>
            )}
          </div>

          <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-sm font-semibold">Highlighted message</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
              {renderHighlighted(text, result)}
            </p>
            <p className="mt-2 text-xs" style={{ color: "var(--muted)" }}>
              Highlighted phrases matched the scam-pattern list — hover a highlight to see
              the trick name.
            </p>
          </div>

          <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-sm font-semibold">Tricks mile ({result.tricks.length})</h2>
            {result.tricks.length === 0 ? (
              <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
                Koi trick pattern match nahi hua.
              </p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {result.tricks.map((t, i) => (
                  <li key={i}>
                    <span className="font-semibold">{t.label}</span> — “{t.phrase}”{" "}
                    <span style={{ color: "var(--muted)" }}>
                      ({t.category}, +{t.weight})
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {result.verifierFindings.length > 0 && (
              <>
                <h3 className="mt-4 text-sm font-semibold">Verifier findings</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {result.verifierFindings.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-sm font-semibold">Kyun? (Explanation)</h2>
            <p className="mt-2 text-sm">{result.explanationUr}</p>
            <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
              {result.explanationEn}
            </p>
          </div>

          <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
            <h2 className="text-sm font-semibold">Safe reply ({result.safeReplyLanguage})</h2>
            <p className="mt-2 text-sm">{result.safeReply}</p>
            <button
              onClick={() => {
                navigator.clipboard.writeText(result.safeReply).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
              className="mt-2 rounded-md border px-3 py-1 text-xs"
              style={{ borderColor: "var(--border)" }}
            >
              {copied ? "Copied ✓" : "Copy reply"}
            </button>
          </div>

          <div className="rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
            <button
              onClick={() => setShowTrace(!showTrace)}
              className="text-sm font-semibold underline"
            >
              {showTrace ? "Hide" : "Show"} agent trace + receipts ledger
            </button>
            {showTrace && (
              <div className="mt-3 space-y-2">
                {result.agents.map((a, i) => (
                  <div key={i} className="rounded border p-2 text-sm" style={{ borderColor: "var(--border)" }}>
                    <div className="flex justify-between">
                      <span className="font-semibold">
                        {i + 1}. {a.name}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-xs"
                        style={{
                          background: a.mode === "live" ? "#dcfce7" : "#f5f5f4",
                        }}
                      >
                        {a.mode === "live" ? "LIVE" : "DETERMINISTIC"}
                      </span>
                    </div>
                    <p className="mt-1" style={{ color: "var(--muted)" }}>
                      {a.summary}
                    </p>
                    {a.note && <p className="mt-1 text-xs italic">{a.note}</p>}
                    {a.receipt && (
                      <p className="mt-1 font-mono text-xs">
                        {a.receipt.provider} · {a.receipt.model} · {a.receipt.latencyMs}ms
                        {a.receipt.receiptId ? ` · receipt ${a.receipt.receiptId}` : ""}
                        {typeof a.receipt.costUsd === "number" ? ` · $${a.receipt.costUsd}` : " · cost not returned"}
                        {a.receipt.error ? ` · ${a.receipt.error}` : ""}
                      </p>
                    )}
                  </div>
                ))}
                <p className="text-xs" style={{ color: "var(--muted)" }}>
                  Provider: {result.provider}. Costs are shown only when the gateway
                  returns them — never guessed.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section className="mt-6 rounded-lg border bg-white p-4" style={{ borderColor: "var(--border)" }}>
          <h2 className="text-sm font-semibold">Recent checks (is browser mein save hain)</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {history.map((h, i) => (
              <li key={i} className="flex justify-between gap-2">
                <button
                  className="truncate text-left underline"
                  onClick={() => {
                    setText(h.text);
                    analyze(h.text);
                  }}
                  title={h.text}
                >
                  {h.text.slice(0, 80)}
                  {h.text.length > 80 ? "…" : ""}
                </button>
                <span className="shrink-0 font-semibold">{h.verdict}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-8 text-xs leading-5" style={{ color: "var(--muted)" }}>
        <p>
          <strong>Honest limits:</strong> ScamShield is a heuristic + AI-assisted check, not a
          guarantee. A SAFE verdict does not prove a message is safe — always verify money
          or account requests through the official app or helpline. Never share your OTP,
          PIN, password, or CNIC with anyone. Sample messages on this page are hand-written
          demos, not real messages.
        </p>
        <p className="mt-2">
          Built for HackOdisha 6.0 (Prune + Adaption tracks) by Umar Shareef. The
          deterministic engine always produces the verdict and risk score; when a
          model key is configured, live agents refine the explanation and the badge
          shows LIVE — the verdict never changes between modes.
        </p>
      </footer>
    </main>
  );
}
