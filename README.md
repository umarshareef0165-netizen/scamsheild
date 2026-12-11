# ScamShield — Roman Urdu Scam-Message Detector

**HackOdisha 6.0** · 36-hour online hackathon · Solo build

Paste a WhatsApp / SMS message (Roman Urdu and/or English) and ScamShield tells you
whether it is a scam — with the manipulation tricks highlighted in the message, a plain
Roman Urdu + English explanation of *why*, and a safe reply you can send back.

Live demo: **https://scamsheild-umarshareef0165-7088s-projects.vercel.app**

> Note on the name: the project, repo and Vercel app are spelled **scamsheild**
> (a typo baked in at scaffold time — kept consistent everywhere on purpose).

## What it does

- **6-agent pipeline** — 1. Normalizer · 2. Pattern Hunter · 3. Verifier
  (link/domain checks + known-good facts, e.g. State Bank never asks for OTP) ·
  4. Judge · 5. Explainer (Roman Urdu + English) · 6. Safe-Reply Drafter.
- **Verdict + confidence** — SCAM / SUSPICIOUS / SAFE with a 0–100 risk score.
  Agents 1–3 are always deterministic; agents 4–6 use the live model when a key
  is configured.
- **Honest mode badge** — with no API key the app runs a deterministic
  rule engine and says so in the UI (**DETERMINISTIC**). It never pretends to
  be live AI. With a key it shows **LIVE** and the provider receipt.
- **Sample messages** — hand-written realistic scam + legit messages, one tap to try.
- **Verdict history** — saved in your browser (localStorage), nothing leaves your device.
- **Evaluation page** (`/evaluation`) — runs the deterministic engine over a
  40-message held-out test set and shows the measured confusion counts and misses.

## LLM wiring

- `PRUNE_API_KEY` set → calls go through **Prune** (`https://api.withprune.com/v1`,
  OpenAI-compatible chat completions). Prune receipts (cost, shield flags) are
  captured when returned and shown in the UI — never invented.
- Otherwise `GEMINI_API_KEY` set → direct **Gemini** (`gemini-2.5-flash` by default,
  override with `GEMINI_MODEL` / `PRUNE_MODEL`).
- Neither set → deterministic fallback, labelled DETERMINISTIC.

## Measured results (not claims)

Deterministic engine, measured on the hand-written sets in `data/`:

| Set | Scam caught | Legit kept safe | Accuracy |
| --- | --- | --- | --- |
| Seed dataset (60: 30 scam + 30 legit) | 30/30 | 30/30 | 100% |
| Held-out test set (40: 20 scam + 20 legit) | 20/20 | 20/20 | 100% |

These are measurements on 100 hand-written messages — not a claim about
real-world accuracy. The live `/api/evaluate` endpoint re-runs the held-out
measurement so anyone can check it.

## Adaption dataset

`data/scam-dataset.json` — 30 hand-written Roman Urdu scam + 30 legit messages.
`data/test-set.json` — 20 + 20 held-out messages, written separately and never
used to tune the patterns. See `data/README.md` for the Invent-a-Dataset
submission shape (seed → expand via Forge/Blueprint/Expand toward ~500–1,000 →
evaluate baseline vs improved on the fixed 40-message set).

## Run it locally

```bash
npm install
npm test        # verdict tests on samples + both datasets + LLM client stubs
npm run dev     # http://localhost:3000
```

Optional env (copy `.env.example` to `.env.local`):

```bash
GEMINI_API_KEY=...   # direct Gemini
PRUNE_API_KEY=...    # route through Prune instead (takes precedence)
```

## Stack

Next.js 15 + TypeScript + Tailwind CSS. Deployed on Vercel (free tier).

## Why this exists

Scam SMS/WhatsApp messages in Pakistan overwhelmingly arrive in Roman Urdu —
"Apka account block ho raha hai, OTP bhejein" — and most scam detectors are
trained on English. ScamShield is built for the message as it actually arrives.
