// ScamShield — live model client (self-contained, no imports).
// Two routes, in priority order:
//   1. Prune gateway (if PRUNE_API_KEY is set): OpenAI-compatible chat
//      completions at https://api.withprune.com/v1/chat/completions.
//      Every response may carry a signed cost/security receipt
//      (prune_metadata) — captured and shown in the ledger, never invented.
//   2. Direct Gemini (if GEMINI_API_KEY is set): generateContent.
// Any failure — missing key, 429, 5xx, timeout, bad JSON — is a typed
// failure so the pipeline falls back to the deterministic engine instead
// of failing the run. No cost figure is ever guessed: if the receipt
// carries no cost, the ledger says so.

export type LlmProvider = "prune" | "gemini-direct" | "none";

export interface LlmReceipt {
  provider: LlmProvider;
  model: string;
  ok: boolean;
  latencyMs: number;
  error?: string;
  // Raw receipt fields returned by the gateway, if any (never invented).
  receiptId?: string;
  costUsd?: number | null;
  shieldFlags?: string[];
}

export interface LlmResult {
  ok: boolean;
  data?: Record<string, unknown>;
  receipt: LlmReceipt;
}

export function llmProvider(): LlmProvider {
  if (process.env.PRUNE_API_KEY) return "prune";
  if (process.env.GEMINI_API_KEY) return "gemini-direct";
  return "none";
}

const TIMEOUT_MS = 20000;

function parseJsonLoose(text: string): Record<string, unknown> | null {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function withTimeout<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function callPrune(prompt: string): Promise<LlmResult> {
  const started = Date.now();
  const model = process.env.PRUNE_MODEL || "gemini-2.5-flash";
  const base: LlmReceipt = { provider: "prune", model, ok: false, latencyMs: 0 };
  try {
    const res = await withTimeout(
      fetch("https://api.withprune.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.PRUNE_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You are a precise JSON-only assistant. Always reply with a single valid JSON object and nothing else.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.2,
          max_tokens: 2048,
        }),
      })
    );
    const latencyMs = Date.now() - started;
    if (res.status === 429) {
      return { ok: false, receipt: { ...base, latencyMs, error: "Prune rate limit (429)" } };
    }
    if (!res.ok) {
      return { ok: false, receipt: { ...base, latencyMs, error: `Prune HTTP ${res.status}` } };
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string | { text?: string }[] } }[];
      // Prune routes Gemini natively: the gateway may return the Gemini
      // shape (candidates[0].content.parts[].text) instead of the OpenAI
      // shape (choices[0].message.content). Read both.
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      prune_metadata?: { receipt_id?: string; cost_usd?: number; shield?: string[]; [k: string]: unknown };
      usage?: { total_tokens?: number };
    };
    const choiceContent = json.choices?.[0]?.message?.content;
    const text =
      (typeof choiceContent === "string"
        ? choiceContent
        : Array.isArray(choiceContent)
          ? choiceContent.map((p) => p?.text || "").join("")
          : "") ||
      json.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("") ||
      "";
    const meta = json.prune_metadata;
    const receipt: LlmReceipt = {
      ...base,
      ok: true,
      latencyMs,
      receiptId: meta?.receipt_id,
      costUsd:
        typeof meta?.cost_usd === "number"
          ? meta.cost_usd
          : typeof meta?.cost_with_prune_usd === "number"
            ? meta.cost_with_prune_usd
            : null,
      shieldFlags: Array.isArray(meta?.shield) ? (meta.shield as string[]) : undefined,
    };
    if (!text) return { ok: false, receipt: { ...receipt, ok: false, error: "Prune returned no text" } };
    const data = parseJsonLoose(text);
    if (!data) return { ok: false, receipt: { ...receipt, ok: false, error: "Prune returned invalid JSON" } };
    return { ok: true, data, receipt };
  } catch (e) {
    const latencyMs = Date.now() - started;
    const msg = (e as Error).message === "timeout" ? "Prune timed out (20s)" : `Prune request failed: ${(e as Error).message}`;
    return { ok: false, receipt: { ...base, latencyMs, error: msg } };
  }
}

async function callGeminiDirect(prompt: string): Promise<LlmResult> {
  const started = Date.now();
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const base: LlmReceipt = { provider: "gemini-direct", model, ok: false, latencyMs: 0 };
  try {
    const res = await withTimeout(
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY || "",
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 2048 },
        }),
      })
    );
    const latencyMs = Date.now() - started;
    if (res.status === 429) {
      return { ok: false, receipt: { ...base, latencyMs, error: "Gemini rate limit (429)" } };
    }
    if (!res.ok) {
      return { ok: false, receipt: { ...base, latencyMs, error: `Gemini HTTP ${res.status}` } };
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { totalTokenCount?: number };
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    const receipt: LlmReceipt = { ...base, ok: true, latencyMs };
    if (!text) return { ok: false, receipt: { ...receipt, ok: false, error: "Gemini returned no text" } };
    const data = parseJsonLoose(text);
    if (!data) return { ok: false, receipt: { ...receipt, ok: false, error: "Gemini returned invalid JSON" } };
    return { ok: true, data, receipt };
  } catch (e) {
    const latencyMs = Date.now() - started;
    const msg = (e as Error).message === "timeout" ? "Gemini timed out (20s)" : `Gemini request failed: ${(e as Error).message}`;
    return { ok: false, receipt: { ...base, latencyMs, error: msg } };
  }
}

/** One agent call through whichever live route is configured, with retries.
 * Retry policy (Dec 11, 2026): the free-tier gateway rate-limits (429)
 * under bulk load but recovers within minutes — a 4-minute quiet period
 * restored live mode fully. So a 429 gets two extra retries with
 * backoff (4s, 10s); any other failure gets one quick retry (1.2s).
 * The chain stops if 30s have elapsed, so a slow call can never blow
 * the route's 60s limit. Verdicts never depend on these calls — a
 * failure just means the deterministic fallback for that agent. */
export async function runLlmAgent(prompt: string): Promise<LlmResult> {
  const provider = llmProvider();
  const call =
    provider === "prune"
      ? callPrune
      : provider === "gemini-direct"
        ? callGeminiDirect
        : null;
  if (!call) {
    return {
      ok: false,
      receipt: { provider: "none", model: "none", ok: false, latencyMs: 0, error: "No GEMINI_API_KEY or PRUNE_API_KEY configured" },
    };
  }
  const started = Date.now();
  const isRateLimit = (r: LlmResult) => (r.receipt.error || "").includes("429");
  let last = await call(prompt);
  if (last.ok) return last;
  if (isRateLimit(last)) {
    for (const waitMs of [4000, 10000]) {
      if (Date.now() - started > 30000) break;
      await new Promise((r) => setTimeout(r, waitMs));
      last = await call(prompt);
      if (last.ok) return last;
      if (!isRateLimit(last)) break;
    }
    return last;
  }
  await new Promise((r) => setTimeout(r, 1200));
  return call(prompt);
}
