# ScamShield — Invent-a-Dataset (Adaption track)

## What this is

A hand-written seed dataset for the Adaption "Invent a Dataset" brief:
**an instruction-tuning dataset for an underserved language/domain** —
Roman Urdu scam vs. legit message detection.

- `scam-dataset.json` — **60 messages: 30 scam + 30 legit**, hand-written
  for this project (Roman Urdu, Urdu script, English, mixed). Fields:
  `id`, `text`, `label` (`scam` | `legit`), `language`, `category`.
- `test-set.json` — **40 held-out messages: 20 scam + 20 legit**, written
  separately and **never used to tune the deterministic patterns**.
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
   Adaption-improved data on the fixed 40-message held-out test set.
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
- The baseline numbers on `/evaluation` are measured on 40 hand-written
  messages — small, and reported as such. They are not a claim about
  real-world accuracy.
