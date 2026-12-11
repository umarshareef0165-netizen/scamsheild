// ScamShield — deterministic pattern engine (self-contained, no imports).
// Pure rule-based analysis: language ID, scam-taxonomy pattern matching,
// link/phone/amount extraction, risk scoring, verdict, highlight spans.
// No fact is ever invented: every flag cites the exact matched phrase.
// Confidence is a heuristic decisiveness score, NOT a measured accuracy.

export type Language =
  | "Roman Urdu"
  | "Urdu (script)"
  | "English"
  | "Roman Urdu + English";
export type Verdict = "SCAM" | "SUSPICIOUS" | "SAFE";
export type TrickCategory =
  | "urgency"
  | "authority"
  | "payment"
  | "link"
  | "prize";

export interface TrickHit {
  category: TrickCategory;
  label: string;
  labelUr: string;
  phrase: string;
  weight: number;
}

export interface Highlight {
  start: number;
  end: number;
  text: string;
  category: TrickCategory;
  label: string;
}

export interface Extracted {
  urls: string[];
  phones: string[];
  amounts: string[];
}

export interface EngineResult {
  language: Language;
  riskScore: number; // 0–100 heuristic
  verdict: Verdict;
  confidence: number; // 0–100 heuristic decisiveness, not measured accuracy
  tricks: TrickHit[];
  categoriesHit: TrickCategory[];
  highlights: Highlight[];
  extracted: Extracted;
}

// [pattern source, category, weight, label, label in Roman Urdu, sensitive?]
// "sensitive" patterns (OTP / PIN / card / account / CNIC requests) are skipped
// when the message contains a safety disclaimer ("never share your OTP"),
// because legitimate bank alerts carry exactly that wording.
type PatternRow = [string, TrickCategory, number, string, string, boolean?];

const PATTERNS: PatternRow[] = [
  // ---- URGENCY (pressure to act now) ----
  ["foran|fori\\s+(tor|taur)|turant|abhi\\s+(hi|karein|karo|bhejo|bhejain|join)", "urgency", 10, "Act-now pressure", "Abhi karo ka dabao"],
  ["aaj\\s+(hi|raat|shaam)", "urgency", 8, "Today-only deadline", "Aaj hi ki deadline"],
  ["24\\s*(ghante|hours?)|48\\s*(ghante|hours?)|\\d+\\s*ghante\\s*(mein|main|left|tak)?", "urgency", 12, "Short countdown", "Chhota countdown"],
  ["aakhri\\s+(mauqa|chance|din)|last\\s+chance|last\\s+day|final\\s+(notice|warning|chance)", "urgency", 12, "Last-chance threat", "Aakhri mauqa ki dhamki"],
  ["account\\s+(band|block|close|suspend)", "urgency", 14, "Account-block threat", "Account band ki dhamki"],
  ["service\\s+band|sim\\s+band|number\\s+band", "urgency", 12, "Service-block threat", "Service band ki dhamki"],
  ["warna|otherwise|nahi\\s+to|else\\s+your", "urgency", 6, "Or-else wording", "Warna wali wording"],
  ["immediately|urgent(ly)?|emergency|asap", "urgency", 8, "Urgency words", "Jaldi wale lafz"],
  ["\\bkal\\s+tak\\b|within\\s+\\d+\\s*hours?|\\d+\\s*(minute|mint)s?\\s*(mein|main|left)", "urgency", 8, "Tight deadline", "Sakht deadline"],
  ["legal\\s+action|kanooni\\s+karwai|court\\s+notice|arrest|police\\s+case", "urgency", 12, "Legal-threat pressure", "Kanooni dhamki"],
  // ---- AUTHORITY (impersonating a trusted body) ----
  ["state\\s+bank|\\bSBP\\b|central\\s+bank", "authority", 14, "Claims to be State Bank", "State Bank hone ka dawa"],
  ["\\bFBR\\b|tax\\s+department|income\\s+tax", "authority", 14, "Claims to be tax authority", "Tax department hone ka dawa"],
  ["\\bNADRA\\b|nadra\\s+office", "authority", 14, "Claims to be NADRA", "NADRA hone ka dawa"],
  ["\\bFIA\\b|cybercrime|cyber\\s+crime", "authority", 14, "Claims to be FIA / cybercrime", "FIA hone ka dawa"],
  ["\\bJazz\\b|\\bTelenor\\b|\\bZong\\b|\\bUfone\\b|\\bJazzCash\\b|\\bEasypaisa\\b", "authority", 10, "Claims to be a telecom / wallet", "Telecom ya wallet hone ka dawa"],
  ["\\bHBL\\b|\\bUBL\\b|\\bMeezan\\b|\\bAlfalah\\b|\\bAskari\\b|\\bMCB\\b|bank\\s+ki\\s+taraf\\s+se|bank\\s+se\\s+bol", "authority", 12, "Claims to be a bank", "Bank hone ka dawa"],
  ["\\bpolice\\b|\\bthana\\b|\\bSHO\\b", "authority", 12, "Claims to be police", "Police hone ka dawa"],
  ["customer\\s+(care|service|support)|helpline|head\\s+office|official\\s+(team|account|representative)", "authority", 8, "Official-sounding sender", "Official lagne wala sender"],
  ["\\bTCS\\b|\\bLeopards\\b|courier\\s+(service|company)|delivery\\s+company", "authority", 8, "Claims to be a courier", "Courier hone ka dawa"],
  ["\\bBISP\\b|ehsaas\\s+program|benazir\\s+income", "authority", 12, "Claims to be a welfare program", "Welfare program hone ka dawa"],
  // ---- PAYMENT (asks for money, codes, or credentials) ----
  ["\\bOTP\\b|one\\s*time\\s+password|verification\\s+code", "payment", 18, "Asks for OTP / verification code", "OTP maang raha hai", true],
  ["\\bPIN\\b|\\bpin\\s+code\\b|password\\s+(bata|bhej|share|send)", "payment", 18, "Asks for PIN / password", "PIN ya password maang raha hai", true],
  ["\\bCVV\\b|card\\s+number|card\\s+ki\\s+details|expiry\\s+date", "payment", 16, "Asks for card details", "Card details maang raha hai", true],
  ["account\\s+number|account\\s+no\\.?|a/c\\s+no", "payment", 12, "Asks for account number", "Account number maang raha hai", true],
  ["\\bcnic\\s+(number|no\\.?|bhej|bata|share|verify|send|chahiye)|cnic.{0,30}(bhej|bata|share|verify|chahiye)|id\\s+card\\s+number", "payment", 20, "Asks for CNIC", "CNIC maang raha hai", true],
  ["(bank|account)\\s+details", "payment", 16, "Asks for bank / account details", "Bank ya account details maang raha hai", true],
  ["paisa\\s+bhej(?!\\s*diye)|paisay\\s+bhej(?!\\s*diye)|paisa\\s*bhejo|paisay\\s*bhejo|paisa\\s*bhejain|send\\s+money|transfer\\s+(money|amount)", "payment", 16, "Asks you to send money", "Paisa bhejne ko keh raha hai"],
  ["processing\\s+fee|registration\\s+fee|training\\s+fee|advance\\s+(payment|fee|jama)|security\\s+deposit|fee\\s+jama\\s*(kar|karein|karo)", "payment", 16, "Demands an advance fee", "Advance fee maang raha hai"],
  ["easypaisa|jazzcash|bank\\s+transfer|wire\\s+transfer|western\\s+union|moneygram", "payment", 8, "Names a payment channel", "Payment channel ka naam"],
  ["verify\\s+(your|apna|apni)\\s+(account|identity|card)|account\\s+verify\\s*(kar|karein|karo)", "payment", 12, "Asks to verify account", "Account verify karne ko keh raha hai"],
  ["refund\\s+(claim|receive|get)|paisa\\s+wapis|amount\\s+wapis", "payment", 10, "Refund bait", "Refund ka lalach"],
  ["investment|invest\\s+kar|paisa\\s+double|double\\s+your\\s+money|guaranteed\\s+profit", "payment", 18, "Investment / money-doubling pitch", "Investment ya paisa double ka dawa"],
  ["crypto|bitcoin|usdt|trading\\s+profit|forex", "payment", 12, "Crypto / trading pitch", "Crypto ya trading ka dawa"],
  // ---- LINK (suspicious link or click instruction) ----
  ["https?://\\S+|www\\.\\S+", "link", 8, "Contains a link", "Link maujood hai"],
  ["bit\\.ly|tinyurl|t\\.co|goo\\.gl|cutt\\.ly|shorturl|is\\.gd", "link", 14, "Shortened link", "Chhota kiya hua link"],
  ["click\\s+(here|karein|karo|karain|on\\s+the\\s+link)|link\\s+par\\s+click|link\\s+kholo|link\\s+open", "link", 12, "Tells you to click a link", "Link par click karne ko keh raha hai"],
  ["\\.xyz|\\.top|\\.online|\\.site|\\.club|\\.buzz|\\.shop", "link", 12, "Suspicious link ending", "Mashkook link ending"],
  ["update\\s+(your|apna|apni)\\s+(details|information|kyc)|kyc\\s+update|details\\s+update", "link", 10, "KYC / details-update lure", "KYC update ka lalach"],
  ["download\\s+(the\\s+)?(app|apk|file)|apk\\s+download|install\\s+kar", "link", 10, "Asks to download a file/app", "File ya app download karne ko keh raha hai"],
  ["login\\s+(kar|karein|karo|here)|sign\\s+in\\s+to\\s+verify", "link", 8, "Login lure", "Login ka lalach"],
  // ---- PRIZE (you won something) ----
  ["jeet\\s*(gaye|gaya|liya|liye|li|chukay|chuke)|you\\s+(have\\s+)?won|you\\s+are\\s+a\\s+winner", "prize", 16, "Claims you won", "Jeetne ka dawa"],
  ["congratulations|mubarak\\s*(ho)?|badhai", "prize", 10, "Congratulations opener", "Mubarak wala shuru"],
  ["inaam|prize|lucky\\s+draw|lottery|bumper\\s+prize|cash\\s+prize", "prize", 12, "Prize / lottery lure", "Inaam ya lottery ka lalach"],
  ["iphone\\s+jeeto|car\\s+jeeti|bike\\s+jeeta|free\\s+(iphone|car|gift)", "prize", 14, "Free expensive gift lure", "Muft mehenga gift ka lalach"],
  ["aap\\s+ko\\s+chuna\\s+gaya|you\\s+(have\\s+been\\s+)?selected|selected\\s+for", "prize", 12, "Claims you were selected", "Select hone ka dawa"],
  ["rs\\.?\\s*\\d[\\d,]*\\s*(ka\\s+)?(inaam|prize|jeet|cash)|\\$\\s*\\d+|pkr\\s*\\d+", "prize", 10, "Names a prize amount", "Inaam ki raqam batata hai"],
  ["ghar\\s+baithe|work\\s+from\\s+home|daily\\s+earning|rs\\.?\\s*[\\d,]+\\s*(mahina|month|roz|daily)|mahina\\s+rs\\.?\\s*[\\d,]+|part\\s*time\\s+job|data\\s+entry\\s+job|typing\\s+job", "prize", 14, "Too-good job / earnings lure", "Zyada kamai wali job ka lalach"],
  ["rozana\\s+rs|daily\\s+(rs|earning|income)|rs\\.?\\s*[\\d,]+\\s*(rozana|daily|mahina|kamayein|kamao)", "prize", 10, "Daily-earnings lure", "Rozana kamai ka lalach"],
  ["bina\\s+(guarantee|zamanat|kisi\\s+zamanat)", "prize", 8, "No-guarantee loan lure", "Bina guarantee loan ka lalach"],
  ["login\\s+ki\\s+koshish|account.{0,20}(hack|hacked|compromise)", "urgency", 10, "Account-compromise scare", "Account hack ka darr"],
  ["otp.*(bhej|send|share|bata)|\\bpin\\b.*(bhej|send|share|bata)", "payment", 12, "OTP/PIN send demand", "OTP/PIN bhejne ka hukm", true],
  ["easy\\s+loan|fori\\s+loan|bina\\s+guarantee|loan\\s+approved", "prize", 12, "Easy-loan lure", "Asaan loan ka lalach"],
  ["free\\s+recharge|free\\s+(balance|data|internet)|muft\\s+recharge|muft\\s+balance|balance\\s+free", "prize", 14, "Free recharge lure", "Muft recharge ka lalach"],
  ["\\bdonate\\b|charity|madad\\s+(kar|chahiye)|help\\s+the\\s+(poor|needy)|zakat|ilaj\\s+ke\\s+liye", "prize", 10, "Charity appeal", "Charity ki appeal"],
  // ---- Additional coverage: demand phrasings seen in real scam reports ----
  ["rs\\.?\\s*[\\d,]+.{0,30}(bhejein|bhejo|bhej\\s*dein)", "payment", 12, "Amount + send demand", "Raqam bhejne ka hukm"],
  ["is\\s+number\\s+par\\s+(bhejein|bhejo|call|SMS|message)", "payment", 10, "Send to this number", "Is number par bhejne ko keh raha hai"],
  ["ghalti\\s+se|galti\\s+se|wrongly\\s+(credited|sent)", "payment", 12, "Wrongly-credited trick", "Ghalti se paisa aane ka bahana"],
  ["wapis.{0,30}(bhej|bhejo|send)", "payment", 12, "Send the money back", "Wapis bhejne ko keh raha hai"],
  ["lagayein|lagao", "payment", 10, "Invest-now wording", "Paisa lagane ko keh raha hai"],
  ["rs\\.?\\s*[\\d,]+\\s*(pao|payein|milega)", "prize", 10, "Promised return amount", "Wapsi ki raqam ka wada"],
  ["\\d+\\s*din\\s*mein", "urgency", 8, "Days-countdown", "Dinon ka countdown"],
  ["daily\\s+\\d+%\\s*profit|\\d+%\\s*(profit|return)", "prize", 12, "Daily percent-profit promise", "Rozana percent profit ka wada"],
  ["se\\s+shuru\\s+karein|start\\s+with\\s+rs", "payment", 8, "Start-with-this-amount pitch", "Is raqam se shuru karne ko keh raha hai"],
  ["join\\s+(karein|karo|now|abhi)", "urgency", 6, "Join-now push", "Join karne ka dabao"],
  ["100%\\s+guaranteed", "payment", 8, "100% guaranteed claim", "100% guarantee ka dawa"],
  ["rozana\\s+[\\d,]+\\s*kamayein|daily\\s+[\\d,]+\\s*(earn|kamayein)", "prize", 10, "Daily earnings promise", "Rozana kamai ka wada"],
  ["double\\s+(offer|your|money)|send\\s+\\d+.*get\\s+\\d+.*back", "payment", 14, "Money-doubling offer", "Paisa double karne ki offer"],
  ["only\\s+\\d+\\s+hours?\\s+left|offer\\s+sirf\\s+aaj", "urgency", 8, "Only-hours-left pressure", "Sirf kuch ghante ki offer"],
  ["sim.{0,25}band|band\\s+hone\\s+wali", "urgency", 12, "SIM-block threat", "SIM band ki dhamki"],
  ["jari\\s+rakhne|continue\\s+(your|the)\\s+service", "urgency", 8, "Keep-service-going pressure", "Service jari rakhne ka dabao"],
  ["connection\\s+kaat|bijli\\s+band|meter\\s+kaat", "urgency", 12, "Utility cut-off threat", "Connection kaatne ki dhamki"],
  ["case\\s+(khatam|close|khatm)", "urgency", 8, "Close-the-case pressure", "Case khatam karne ka dabao"],
  ["fine\\s+se\\s+bachne", "urgency", 10, "Avoid-the-fine pressure", "Fine se bachne ka dabao"],
  ["tax\\s+pending|payment\\s+pending|bill\\s+pending", "authority", 8, "Pending tax/payment claim", "Pending tax ya payment ka dawa"],
  ["pending\\s+hai", "urgency", 6, "Pending claim", "Pending hone ka dawa"],
  ["parcel.{0,25}(ruka|held|stuck)", "urgency", 8, "Parcel-held claim", "Parcel rukne ka dawa"],
  ["parcel\\s+deliver\\s+nahi|deliver.*nahi.*ho", "urgency", 8, "Delivery-failed claim", "Delivery fail hone ka dawa"],
  ["redelivery", "link", 8, "Redelivery lure", "Dobara delivery ka lalach"],
  ["fee\\s+pay\\s*karein|fee\\s+pay\\s+kar", "payment", 12, "Pay-the-fee demand", "Fee pay karne ka hukm"],
  ["delivery[-\\s]fee|custom\\s*fee|customs\\s*fee|clearance\\s*fee", "payment", 14, "Customs/delivery fee demand", "Custom ya delivery fee maang raha hai"],
  ["pay\\s+via|pay\\s+here", "link", 8, "Pay-via-link instruction", "Link se pay karne ko keh raha hai"],
  ["qist\\s+(tayyar|hasil|milne|ready)", "authority", 10, "Instalment-ready claim", "Qist tayyar hone ka dawa"],
  ["sms\\s+karein|sms\\s+kar", "payment", 6, "SMS-this-number instruction", "SMS karne ko keh raha hai"],
  ["free\\s+payein|free\\s+milega|free\\s+balance", "prize", 8, "Free money lure", "Muft paisa ka lalach"],
  ["payment\\s+na\\s+ki|pay\\s+na\\s+ki|pay\\s+na\\s+kiya|na\\s+ki\\s+to", "urgency", 8, "Pay-or-else threat", "Na pay ki to dhamki"],
  ["\\bFIR\\b|fir\\s+darj", "authority", 12, "FIR threat", "FIR ki dhamki"],
  ["tax\\s+return\\s+incomplete|income\\s+tax\\s+return", "authority", 8, "Tax-return claim", "Tax return ka dawa"],
  ["atm\\s+card.*block|card.*block\\s+ho", "urgency", 12, "Card-block threat", "Card block ki dhamki"],
  ["password.{0,30}(bhej|bata|share)", "payment", 18, "Asks for password", "Password maang raha hai", true],
  ["pay\\s+karein", "payment", 8, "Pay-now instruction", "Pay karne ko keh raha hai"],
  ["sirf\\s+rs", "prize", 6, "Only-this-much lure", "Sirf itni raqam ka lalach"],
  ["rs\\.?\\s*[\\d,]+\\s*-\\s*[\\d,]+", "prize", 8, "Earnings range promise", "Kamai ki range ka wada"],
  ["delivery\\s+charges", "payment", 14, "Delivery-charges demand", "Delivery charges maang raha hai"],
  ["(fee|deposit)\\s+pehle|pehle.{0,25}(fee|deposit)", "payment", 10, "Fee-first demand", "Pehle fee maang raha hai"],
  ["link\\s*:", "link", 6, "Bare link instruction", "Link diya gaya hai"],
  ["\\*\\d+#", "link", 8, "USSD code instruction", "USSD code dial karne ko keh raha hai"],
  ["aaj\\s+pay\\s+karein", "payment", 8, "Pay-today demand", "Aaj pay karne ka hukm"],
  ["jazzcash\\s+karein|easypaisa\\s+karein", "payment", 10, "Pay via wallet instruction", "Wallet se bhejne ko keh raha hai"],
  ["operation\\s+(hai|ke\\s+liye)", "prize", 10, "Medical emergency appeal", "Operation ki appeal"],
  // ---- Cross-cutting strong signals ----
  ["\\b03\\d{9}\\b|\\+92\\s*3\\d{9}", "payment", 6, "Contains a Pakistani mobile number", "Mobile number maujood hai"],
  ["\\b\\d{4}[-\\s]\\d{7}\\b|\\b0800[-\\s]?\\d{4}\\b", "payment", 6, "Contains a phone-like number", "Phone jaisa number maujood hai"],
  ["\\b\\d{5}[-\\s]\\d{7}[-\\s]\\d\\b", "payment", 6, "Contains a CNIC-like number", "CNIC jaisa number maujood hai"],
  ["!{2,}|\\?{2,}", "urgency", 3, "Excessive punctuation", "Zyada punctuation"],
];

const ROMAN_URDU_MARKERS = [
  "aap", "ap", "ka", "ki", "ke", "hai", "hain", "ho", "gaya", "gayi", "gaye",
  "karo", "karein", "karain", "karna", "mera", "meri", "mere", "tumhara",
  "tumhari", "tumhare", "jaldi", "paisa", "paisay", "paisey", "rupay", "rupee",
  "jeet", "jeeta", "jeeti", "inaam", "bhai", "yaar", "kya", "nahi", "nahin",
  "aur", "se", "mein", "main", "pe", "ko", "ye", "wo", "abhi", "aaj", "kal",
  "raat", "din", "mahina", "hazar", "lakh", "bata", "batao", "bhej", "bhejo",
  "bhejain", "karo", "khatam", "band", "kholo", "dekho", "sunno", "mujhe",
  "humara", "hamara", "apna", "apni", "apne", "liye", "saath", "agar", "toh",
  "phir", "bhi", "sirf", "bilkul", "zaroor", "matlab",
];

const URDU_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g;

export function detectLanguage(text: string): Language {
  const letters = text.replace(/[^A-Za-z\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g, "");
  if (!letters) return "English";
  const urduChars = (text.match(URDU_SCRIPT_RE) || []).length;
  if (urduChars / Math.max(1, letters.length) > 0.2) return "Urdu (script)";
  const tokens = text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (!tokens.length) return "English";
  const markerHits = tokens.filter((t) => ROMAN_URDU_MARKERS.includes(t)).length;
  const ratio = markerHits / tokens.length;
  const englishMarkers = tokens.filter((t) =>
    ["the", "you", "your", "and", "for", "with", "please", "click", "account", "bank", "verify", "now", "today", "won", "prize"].includes(t)
  ).length;
  if (ratio >= 0.12 && markerHits >= 2) {
    return englishMarkers >= 4 && ratio < 0.25 ? "Roman Urdu + English" : "Roman Urdu";
  }
  return "English";
}

export function extractEntities(text: string): Extracted {
  const urls = Array.from(
    new Set(text.match(/https?:\/\/[^\s)>\]]+|www\.[^\s)>\]]+|bit\.ly\/[^\s)>\]]+|tinyurl\.com\/[^\s)>\]]+/gi) || [])
  );
  const phones = Array.from(
    new Set(text.match(/\+?92[ -]?3\d{2}[ -]?\d{7}|03\d{2}[ -]?\d{7}|\b\d{4}[ -]\d{7}\b/g) || [])
  );
  const amounts = Array.from(
    new Set(text.match(/(?:Rs\.?|PKR|PKR\.?|rupees?|rupay)\s*[\d,]+(?:\.\d+)?|[\d,]+\s*(?:rupees?|rupay|hazar|lakh)/gi) || [])
  );
  return { urls, phones, amounts };
}

function mergeHighlights(
  raw: { start: number; end: number; text: string; category: TrickCategory; label: string; weight: number }[]
): Highlight[] {
  const sorted = [...raw].sort((a, b) => a.start - b.start || b.weight - a.weight || b.end - a.end - (b.end - b.start));
  const kept: Highlight[] = [];
  for (const h of sorted) {
    const overlaps = kept.some((k) => h.start < k.end && h.end > k.start);
    if (!overlaps) kept.push({ start: h.start, end: h.end, text: h.text, category: h.category, label: h.label });
  }
  return kept.sort((a, b) => a.start - b.start);
}

// Demand verbs: send / tell / share / verify / give / deposit / enter.
// "maang/manga/asks" are deliberately NOT here — "kisi ne OTP manga"
// (someone asked for the OTP) reports a demand, it is not one.
const DEMAND_VERB_RE = /\b(bhej\w*|bata\w*|batayein|share|send|verify|dein|chahiye|jama|darj)\b/gi;

function verbIsNegated(text: string, verbStart: number, verbEnd: number): boolean {
  // Negation immediately before the verb: "never share", "do not share",
  // "kabhi na batao". (The /i flag matters: sentence-initial "Never"
  // must match — missing it was a real bug found by the Dec 11 tests.)
  const before = text.slice(Math.max(0, verbStart - 12), verbStart);
  if (/\b(never|not|na|nahi|nahin|don't|mat)\s*$/i.test(before)) return true;
  // Negation immediately after the verb: "do not", "share na karein".
  // (A bare trailing "na" — "bhejein na" — is a softener, not a negation.)
  const after = text.slice(verbEnd, verbEnd + 14);
  if (/^\s*(not|never)\b/i.test(after)) return true;
  if (/^\s*na\s+(karein|karo|batayein|batao|share)\b/i.test(after)) return true;
  return false;
}

// True when a sensitive-pattern match is a real demand on the reader:
// a demand verb inside the match itself ("cnic ... bhejein"), or
// within 30 chars before/after it, not negated. The windows never
// cross a sentence boundary — a demand verb in the previous sentence
// ("... bhejein. Never share your OTP") does not make the OTP a
// demand. ("Rs. 500" is not a boundary: the terminator must not be
// followed by a digit.)
function isDemanded(text: string, start: number, end: number, matched: string): boolean {
  const checkWindow = (windowText: string, windowStart: number): boolean => {
    for (const v of windowText.matchAll(DEMAND_VERB_RE)) {
      const vs = windowStart + (v.index ?? 0);
      if (!verbIsNegated(text, vs, vs + v[0].length)) return true;
    }
    return false;
  };
  if (checkWindow(matched, start)) return true;
  const afterRaw = text.slice(end, end + 30);
  const after = afterRaw.split(/[.!?]\s+(?![0-9])/)[0];
  if (checkWindow(after, end)) return true;
  const beforeRaw = text.slice(Math.max(0, start - 30), start);
  const beforeParts = beforeRaw.split(/[.!?]\s+(?![0-9])/);
  const before = beforeParts[beforeParts.length - 1];
  if (checkWindow(before, start - before.length)) return true;
  return false;
}

export function analyzeMessage(text: string): EngineResult {
  const language = detectLanguage(text);
  const extracted = extractEntities(text);
  // Legitimate bank alerts carry "never share your OTP" wording. A
  // sensitive request (OTP / PIN / card / account / CNIC) is only a
  // signal when it is actually DEMANDED. A warning that merely mentions
  // the code ("Never share your OTP", "Bank kabhi OTP nahi maangta")
  // is not a demand — that match is skipped. A real demand ("CNIC
  // number bhejein", "OTP batao") is never skipped, even when the same
  // message carries a disclaimer, so a scammer cannot dodge detection
  // by adding a "never share" line. Demand = a send/tell/share/verify
  // verb in the match itself or within 30 chars of it, not negated
  // ("never", "not", "na", "nahi" next to the verb).
  const hasDisclaimer =
    /never\s+(share|ask|send)|do\s+not\s+share|kabhi\s+(share\s+)?na\s*(karein|karo|batayein|batao)|kisi\s+ko\s+na\s*(batayein|batao|share)|never\s+asks?\s+for/i.test(
      text
    );
  const tricks: TrickHit[] = [];
  const rawHighlights: { start: number; end: number; text: string; category: TrickCategory; label: string; weight: number }[] = [];

  for (const [source, category, weight, label, labelUr, sensitive] of PATTERNS) {
    const re = new RegExp(source, "giu");
    let m: RegExpExecArray | null;
    let first: RegExpExecArray | null = null;
    while ((m = re.exec(text)) !== null) {
      // Disclaimer gate (per match, not per message): skip a sensitive
      // match that is only a mention inside a warning; keep every real
      // demand. See isDemanded() below.
      if (sensitive && hasDisclaimer && !isDemanded(text, m.index, m.index + m[0].length, m[0])) {
        if (m[0].length === 0) re.lastIndex++;
        continue;
      }
      if (!first) first = m;
      rawHighlights.push({
        start: m.index,
        end: m.index + m[0].length,
        text: m[0],
        category,
        label,
        weight,
      });
      if (m[0].length === 0) re.lastIndex++;
      if (rawHighlights.length > 400) break;
    }
    if (first) {
      tricks.push({ category, label, labelUr, phrase: first[0], weight });
    }
  }

  // Disclaimer scope (Dec 11, 2026 calibration): a message that warns
  // "never share your OTP" is a warning, not a demand — sensitive
  // mentions are already skipped per match above. If such a message
  // ALSO has no payment / link / prize signal at all, its only hits
  // are authority/urgency wording from the warning itself ("HBL",
  // "helpline", "foran") — drop those too, so a bank warning that
  // quotes scam vocabulary is not flagged SUSPICIOUS. Any payment
  // demand, link, prize lure, or phone number is a hard signal and is
  // NEVER dropped, so a scammer cannot dodge detection by adding a
  // disclaimer. Verified: no message in the 61-seed or 41-held-out
  // sets changes verdict under this rule (the 3 disclaimer messages
  // in the sets are legit and already SAFE).
  const hasHardSignal = tricks.some(
    (t) => t.category === "payment" || t.category === "link" || t.category === "prize"
  );
  if (hasDisclaimer && !hasHardSignal) {
    const keep = (c: TrickCategory) => c !== "urgency" && c !== "authority";
    for (let i = tricks.length - 1; i >= 0; i--) if (!keep(tricks[i].category)) tricks.splice(i, 1);
    for (let i = rawHighlights.length - 1; i >= 0; i--) if (!keep(rawHighlights[i].category)) rawHighlights.splice(i, 1);
  }

  const categoriesHit = Array.from(new Set(tricks.map((t) => t.category))) as TrickCategory[];
  let riskScore = tricks.reduce((s, t) => s + t.weight, 0);
  // Small bonuses for stacked evidence — but never beyond 100.
  if (extracted.urls.length > 0 && tricks.some((t) => t.category === "link")) riskScore += 4;
  if (extracted.phones.length > 0) riskScore += 2;
  riskScore = Math.min(100, riskScore);

  let verdict: Verdict;
  if (riskScore >= 45) verdict = "SCAM";
  else if (riskScore >= 25) verdict = "SUSPICIOUS";
  else verdict = "SAFE";

  let confidence: number;
  if (verdict === "SCAM") {
    confidence = Math.min(95, 62 + Math.round((riskScore - 45) * 0.7) + categoriesHit.length * 2);
  } else if (verdict === "SUSPICIOUS") {
    confidence = Math.min(82, 52 + Math.round(Math.abs(riskScore - 35) * 0.8) + categoriesHit.length * 2);
  } else {
    confidence = Math.min(92, 62 + Math.round((25 - riskScore) * 0.7) + (5 - categoriesHit.length) * 2);
  }

  return {
    language,
    riskScore,
    verdict,
    confidence,
    tricks,
    categoriesHit,
    highlights: mergeHighlights(rawHighlights),
    extracted,
  };
}
