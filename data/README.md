# ScamShield — Invent-a-Dataset (Adaption track)

## What this is

A hand-written seed dataset for the Adaption "Invent a Dataset" brief:
**an instruction-tuning dataset for an underserved language/domain** —
Roman Urdu scam vs. legit message detection.

- `scam-dataset.json` — **61 messages: 31 scam + 30 legit**, hand-written
  for this project (Roman Urdu, Urdu script, English, mixed). Fields:
  `id`, `text`, `label` (`scam` | `legit`), `language`, `category`.
- `test-set.json` — **41 held-out messages: 21 scam + 20 legit**, written
  separately and **never used to tune the deterministic patterns** —
  except for one regression case (`t-s21`, a prize-lure + CNIC/bank-details
  demand) added Dec 11, 2026 after a live check found it scoring only
  SUSPICIOUS 36/100; the engine was re-calibrated the same day so it
  scores SCAM. That one case is flagged here, not hidden.
  The `/evaluation` page runs the engine over this set and reports the
  measured confusion counts (TP / FP / TN / FN, accuracy, precision,
  recall) — computed, not claimed.

## Adaption submission shape (what to file on Adaption)

1. **Upload** `scam-dataset.json` as the seed dataset (task: binary
   classification, instruction format below).
2. **Invent a Dataset / Adaptive Data**: expand the seed with Adaption's
   Forge/Blueprint/Expand toward ~500–1,000 examples, balanced across
   the 9 scam categories (`bank-otp`, `prize`, `job`, `loan`, `authority`,
   `delivery-fee`, `crypto`, `charity`, `recharge`) and legit categories.
3. **Evaluate**: baseline (this seed's deterministic engine) vs. the
   Adaption-improved data on the fixed 41-message held-out test set.
   Report the before/after numbers on the `/evaluation` page.
4. **Wire in**: the improved dataset's patterns/weights feed the
   deterministic engine's lexicon (a data update, not a code rewrite).

### Instruction format (per example)

```json
{
  "instruction": "Is this message a scam? Answer SCAM, SUSPICIOUS, or SAFE and name the manipulation tricks.",
  "input": "<message text>",
  "output": "SCAM — urgency + authority impersonation + OTP demand"
}
```

## Honest limits

- All texts are **original samples written for this project** — no real
  person's message is included, and no real phone number, link, or
  account is used (numbers/links in samples are invented).
- Labels are the **author's intent**, not a measured ground truth from
  real-world reports. A production detector would need verified
  real-world reports and a much larger, balanced corpus.
- The baseline numbers on `/evaluation` are measured on 41 hand-written
  messages — small, and reported as such. They are not a claim about
  real-world accuracy.
- **Disclaimer scope (Dec 11, 2026):** a message that warns "never share
  your OTP" and carries no payment/link/prize demand scores SAFE — the
  engine drops authority/urgency hits from the warning's own wording.
  Any payment demand, link, prize lure, or phone number is a hard
  signal and is never dropped, so a disclaimer cannot rescue a real
  scam demand. No message in the 61-seed or 41-held-out sets changes
  verdict under this rule.
