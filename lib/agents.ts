// ScamShield — 6-agent pipeline.
//   1. Normalizer      — language ID, link/phone/amount extraction (deterministic)
//   2. Pattern Hunter  — scam-taxonomy pattern matching (deterministic)
//   3. Verifier        — link & claim checks against known-good facts (deterministic)
//   4. Judge           — verdict + confidence (deterministic score is authoritative;
//                        a live model may refine confidence within the same band only)
//   5. Explainer       — plain-language reasons, Roman Urdu + English
//   6. Safe-Reply Drafter — a safe reply the user can send
// Agents 1–3 are always deterministic (they are rule-based by design).
// Agents 4–6 use the live model when one is configured; any live failure
// falls back to the deterministic version for that agent, and the run is
// labelled DETERMINISTIC when no live call succeeded. The deterministic
// verdict is never overridden by the model.

import { analyzeMessage, type EngineResult, type TrickCategory } from "./engine";
import { llmProvider, runLlmAgent, type LlmReceipt } from "./llm";

export type AgentMode = "live" | "deterministic";

export interface AgentTrace {
  name: string;
  mode: AgentMode;
  summary: string;
  latencyMs: number;
  receipt?: LlmReceipt;
  note?: string;
}

export interface PipelineResult {
  mode: "live" | "deterministic";
  provider: string;
  verdict: EngineResult["verdict"];
  confidence: number;
  riskScore: number;
  language: EngineResult["language"];
  tricks: EngineResult["tricks"];
  categoriesHit: TrickCategory[];
  highlights: EngineResult["highlights"];
  extracted: EngineResult["extracted"];
  verifierFindings: string[];
  explanationUr: string;
  explanationEn: string;
  safeReply: string;
  safeReplyLanguage: string;
  judgeDisagreement: boolean;
  agents: AgentTrace[];
  receipts: LlmReceipt[];
}

const SUSPICIOUS_TLDS = [".xyz", ".top", ".online", ".site", ".club", ".buzz", ".shop", ".fun", ".icu"];
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "cutt.ly", "is.gd", "shorturl.at", "rb.gy"];
const BRANDS = ["state bank", "sbp", "fbr", "nadra", "fia", "jazz", "telenor", "zong", "ufone", "hbl", "ubl", "meezan", "alfalah", "easypaisa", "jazzcash", "tcs", "leopards", "bisp"];

function verifierChecks(text: string, core: EngineResult): string[] {
  const findings: string[] = [];
  const lower = text.toLowerCase();
  for (const url of core.extracted.urls) {
    const u = url.toLowerCase();
    if (SHORTENERS.some((s) => u.includes(s))) {
      findings.push(`Shortened link hides the real destination: ${url}`);
    }
    if (SUSPICIOUS_TLDS.some((t) => u.includes(t))) {
      findings.push(`Link uses a suspicious ending often seen in scam pages: ${url}`);
    }
    if (!u.startsWith("https://") && u.startsWith("http://")) {
      findings.push(`Link is plain http, not https: ${url}`);
    }
    for (const brand of BRANDS) {
      if (u.includes(brand.replace(/\s+/g, "")) && !u.includes(".gov.pk") && !u.includes(".com.pk")) {
        findings.push(`Link mentions "${brand}" but is not on an official .gov.pk / .com.pk domain: ${url}`);
      }
    }
  }
  if (core.tricks.some((t) => t.label.includes("OTP")) || lower.includes("otp")) {
    findings.push("No bank, wallet, or government body ever asks for your OTP — that request alone is a scam marker.");
  }
  if (core.tricks.some((t) => t.label.includes("PIN")) || lower.includes("pin")) {
    findings.push("No legitimate caller ever asks for your card PIN or password.");
  }
  if (core.tricks.some((t) => t.label.includes("State Bank")) && lower.includes("otp")) {
    findings.push("State Bank of Pakistan never calls customers to ask for OTPs or account details.");
  }
  if (core.tricks.some((t) => t.label.includes("FBR")) && core.tricks.some((t) => t.category === "payment")) {
    findings.push("FBR communicates through its official portal and letters, not WhatsApp payment demands.");
  }
  if (core.extracted.phones.length > 0 && core.verdict !== "SAFE") {
    findings.push("The message pushes you to call or message a personal mobile number instead of an official helpline.");
  }
  return findings;
}

function deterministicExplainer(core: EngineResult): { ur: string; en: string } {
  if (core.verdict === "SAFE") {
    return {
      ur: "Is message mein scam ki koi wazeh nishani nahi mili. Phir bhi, agar koi link ya payment ki baat ho to hamesha official app ya helpline se verify karein — kabhi OTP ya PIN share na karein.",
      en: "No clear scam signal was found in this message. Even so, if it ever mentions a link or a payment, verify through the official app or helpline — never share an OTP or PIN.",
    };
  }
  const names = core.tricks.slice(0, 4).map((t) => t.labelUr).join(", ");
  const namesEn = core.tricks.slice(0, 4).map((t) => t.label).join(", ");
  return {
    ur: `Ye message ${core.verdict === "SCAM" ? "scam lagta hai" : "mashkook lagta hai"} — is mein ye nishaniyan mili hain: ${names}. Risk score ${core.riskScore}/100 hai. Koi link na kholein, koi OTP/PIN/password share na karein, aur paisa bhejne se pehle official app ya helpline se verify karein.`,
    en: `This message looks ${core.verdict === "SCAM" ? "like a scam" : "suspicious"} — these signals were found: ${namesEn}. Risk score is ${core.riskScore}/100. Do not open any link, do not share any OTP, PIN, or password, and verify through the official app or helpline before sending any money.`,
  };
}

function deterministicSafeReply(core: EngineResult): { reply: string; lang: string } {
  const romanUrdu = core.language === "Roman Urdu" || core.language === "Roman Urdu + English";
  if (romanUrdu) {
    return {
      lang: "Roman Urdu",
      reply:
        "Shukriya, main is ko official app / helpline se verify kar ke batata hun. Main OTP, PIN ya password kabhi share nahi karta, aur kisi link par click kiye baghair pehle khud check karunga.",
    };
  }
  return {
    lang: "English",
    reply:
      "Thanks — I will verify this through the official app / helpline first. I never share OTPs, PINs, or passwords, and I will check it myself before clicking any link.",
  };
}

export async function runPipeline(text: string): Promise<PipelineResult> {
  const traces: AgentTrace[] = [];
  const receipts: LlmReceipt[] = [];
  const t0 = Date.now();

  // Agent 1 — Normalizer (deterministic)
  const core = analyzeMessage(text);
  traces.push({
    name: "Normalizer",
    mode: "deterministic",
    summary: `Language: ${core.language}. Extracted ${core.extracted.urls.length} link(s), ${core.extracted.phones.length} phone number(s), ${core.extracted.amounts.length} amount(s).`,
    latencyMs: Date.now() - t0,
  });

  // Agent 2 — Pattern Hunter (deterministic)
  traces.push({
    name: "Pattern Hunter",
    mode: "deterministic",
    summary: `${core.tricks.length} trick pattern(s) matched across ${core.categoriesHit.length} categor${core.categoriesHit.length === 1 ? "y" : "ies"} (${core.categoriesHit.join(", ") || "none"}). Risk score ${core.riskScore}/100.`,
    latencyMs: 0,
  });

  // Agent 3 — Verifier (deterministic)
  const verifierFindings = verifierChecks(text, core);
  traces.push({
    name: "Verifier",
    mode: "deterministic",
    summary: verifierFindings.length
      ? `${verifierFindings.length} check(s) failed verification.`
      : "No link or claim check failed — nothing verifiably false found.",
    latencyMs: 0,
  });

  const provider = llmProvider();
  let liveUsed = false;
  let judgeDisagreement = false;
  let confidence = core.confidence;
  let explanation = deterministicExplainer(core);
  let safeReply = deterministicSafeReply(core);

  // Agents 4–6 — live model when configured (parallel), deterministic otherwise.
  if (provider !== "none") {
    const trickList = core.tricks.map((t) => `- ${t.label} ("${t.phrase}")`).join("\n") || "- none";
    const judgePrompt = `You are a scam-detection judge. Message: """${text}"""\nDetected tricks:\n${trickList}\nDeterministic risk score: ${core.riskScore}/100, verdict band: ${core.verdict} (SCAM >= 45, SUSPICIOUS 25-44, SAFE < 25).\nReply with JSON only: {"agree": true|false, "confidence": <0-100>, "reason": "<one short sentence>"}. "agree" is false only if the verdict band is clearly wrong. Keep your confidence modest for borderline cases — a SUSPICIOUS verdict is never above 82, a SAFE verdict never above 92.`;
    const explainerPrompt = `You are explaining a scam check to an ordinary person in Pakistan. Message: """${text}"""\nDetected tricks:\n${trickList}\nRisk score: ${core.riskScore}/100, verdict: ${core.verdict}.\nReply with JSON only: {"ur": "<2-3 short sentences in Roman Urdu, plain words>", "en": "<2-3 short sentences in simple English>"}. Do not invent facts beyond the tricks listed. End with the advice: never share OTP/PIN, verify via the official app.`;
    const replyPrompt = `Draft ONE short safe reply the user can send back to the sender of this message. Message: """${text}"""\nDetected language: ${core.language}. Verdict: ${core.verdict}.\nReply with JSON only: {"reply": "<the reply, in the message's language — Roman Urdu if the message is Roman Urdu, else English>", "lang": "<Roman Urdu or English>"}. The reply must: politely stall, say they will verify via the official app/helpline, and state they never share OTP/PIN/password. No new claims.`;

    const [judgeRes, explainerRes, replyRes] = await Promise.all([
      runLlmAgent(judgePrompt),
      runLlmAgent(explainerPrompt),
      runLlmAgent(replyPrompt),
    ]);

    const judgeStart = Date.now();
    if (judgeRes.ok && judgeRes.data) {
      liveUsed = true;
      receipts.push(judgeRes.receipt);
      const agree = judgeRes.data.agree;
      const conf = judgeRes.data.confidence;
      // Confidence calibration (Dec 11, 2026): the deterministic engine's
      // confidence caps per band are SCAM 95, SUSPICIOUS 82, SAFE 92
      // (same numbers as engine.ts). The live model may only refine
      // confidence a little (±10 around the deterministic value) and
      // never above its band's cap — so a borderline SUSPICIOUS verdict
      // can never display 95% confidence. A model that disagrees with
      // the band cannot move confidence at all; the deterministic value
      // is kept and the disagreement is flagged. The verdict and risk
      // score are deterministic in every mode.
      const bandCap = core.verdict === "SCAM" ? 95 : core.verdict === "SUSPICIOUS" ? 82 : 92;
      if (agree === false) {
        judgeDisagreement = true;
      } else if (typeof conf === "number" && conf >= 0 && conf <= 100) {
        const lo = Math.max(40, core.confidence - 10);
        const hi = Math.min(bandCap, core.confidence + 10);
        confidence = Math.round(Math.min(hi, Math.max(lo, conf)));
      }
      traces.push({
        name: "Judge",
        mode: "live",
        summary:
          agree === false
            ? `Live model disagreed with the deterministic band — deterministic verdict kept (${core.verdict}).`
            : `Live model confirmed the ${core.verdict} band. Confidence refined to ${confidence}%.`,
        latencyMs: judgeRes.receipt.latencyMs,
        receipt: judgeRes.receipt,
        note: typeof judgeRes.data.reason === "string" ? judgeRes.data.reason : undefined,
      });
    } else {
      receipts.push(judgeRes.receipt);
      traces.push({
        name: "Judge",
        mode: "deterministic",
        summary: `Live model unavailable (${judgeRes.receipt.error}) — deterministic verdict kept (${core.verdict}).`,
        latencyMs: judgeRes.receipt.latencyMs,
        receipt: judgeRes.receipt,
      });
    }
    void judgeStart;

    if (explainerRes.ok && explainerRes.data && typeof explainerRes.data.ur === "string" && typeof explainerRes.data.en === "string") {
      liveUsed = true;
      receipts.push(explainerRes.receipt);
      explanation = { ur: explainerRes.data.ur, en: explainerRes.data.en };
      traces.push({ name: "Explainer", mode: "live", summary: "Live model wrote the plain-language explanation.", latencyMs: explainerRes.receipt.latencyMs, receipt: explainerRes.receipt });
    } else {
      receipts.push(explainerRes.receipt);
      traces.push({ name: "Explainer", mode: "deterministic", summary: `Live model unavailable (${explainerRes.receipt.error}) — template explanation used.`, latencyMs: explainerRes.receipt.latencyMs, receipt: explainerRes.receipt });
    }

    if (replyRes.ok && replyRes.data && typeof replyRes.data.reply === "string") {
      liveUsed = true;
      receipts.push(replyRes.receipt);
      safeReply = { reply: replyRes.data.reply, lang: typeof replyRes.data.lang === "string" ? replyRes.data.lang : safeReply.lang };
      traces.push({ name: "Safe-Reply Drafter", mode: "live", summary: "Live model drafted the safe reply.", latencyMs: replyRes.receipt.latencyMs, receipt: replyRes.receipt });
    } else {
      receipts.push(replyRes.receipt);
      traces.push({ name: "Safe-Reply Drafter", mode: "deterministic", summary: `Live model unavailable (${replyRes.receipt.error}) — template reply used.`, latencyMs: replyRes.receipt.latencyMs, receipt: replyRes.receipt });
    }
  } else {
    traces.push({
      name: "Judge",
      mode: "deterministic",
      summary: `No model key configured — deterministic verdict ${core.verdict} (${core.riskScore}/100, confidence ${core.confidence}%).`,
      latencyMs: 0,
    });
    traces.push({
      name: "Explainer",
      mode: "deterministic",
      summary: "Template explanation used (no model key configured).",
      latencyMs: 0,
    });
    traces.push({
      name: "Safe-Reply Drafter",
      mode: "deterministic",
      summary: "Template safe reply used (no model key configured).",
      latencyMs: 0,
    });
  }

  return {
    mode: liveUsed ? "live" : "deterministic",
    provider: provider === "none" ? "deterministic engine" : provider === "prune" ? "Prune gateway → Gemini" : "Gemini (direct)",
    verdict: core.verdict,
    confidence,
    riskScore: core.riskScore,
    language: core.language,
    tricks: core.tricks,
    categoriesHit: core.categoriesHit,
    highlights: core.highlights,
    extracted: core.extracted,
    verifierFindings,
    explanationUr: explanation.ur,
    explanationEn: explanation.en,
    safeReply: safeReply.reply,
    safeReplyLanguage: safeReply.lang,
    judgeDisagreement,
    agents: traces,
    receipts,
  };
}
