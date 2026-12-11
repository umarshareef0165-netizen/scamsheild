// ScamShield — one-click sample messages (hand-written, realistic).
// These are demo samples only, clearly labelled as samples in the UI.
// Each sample's expected verdict is asserted by tests/run-tests.mjs.

export interface Sample {
  id: string;
  label: "scam" | "legit";
  title: string;
  titleUr: string;
  text: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "sample-bank-otp",
    label: "scam",
    title: "Fake bank call — OTP demand",
    titleUr: "Jali bank call — OTP maang raha hai",
    text: "Dear customer, apka HBL account aaj raat 12 baje band ho jayega. Foran apna OTP aur PIN is number par bhejein warna account block kar diya jayega. State Bank ki taraf se urgent notice hai. Abhi call karein 0301-2345678.",
  },
  {
    id: "sample-prize",
    label: "scam",
    title: "Prize lure — you won Rs 50,000",
    titleUr: "Inaam ka lalach — Rs 50,000 jeet liye",
    text: "Mubarak ho! Aap ne Jazz lucky draw mein Rs 50,000 jeet liye hain. Inaam hasil karne ke liye is link par click karein http://jazz-prize-win.xyz/claim aur Rs 500 processing fee Easypaisa par bhejein. Aaj hi claim karein warna inaam khatam ho jayega!",
  },
  {
    id: "sample-job",
    label: "scam",
    title: "Fake job offer — work from home",
    titleUr: "Jali job offer — ghar baithe kamai",
    text: "Ghar baithe mahina Rs 80,000 kamayein! Part time job ke liye abhi apply karein. Pehle Rs 2,000 registration fee JazzCash par bhejein, phir apka kaam shuru ho jayega. Limited seats hain, jaldi karein! WhatsApp karein 0322-9876543.",
  },
  {
    id: "sample-bank-alert",
    label: "legit",
    title: "Real bank alert — debit notification",
    titleUr: "Asli bank alert — debit notification",
    text: "Dear customer, Rs 4,500 has been debited from your account ending 4821 at Metro Cash & Carry, Lahore on 11-Dec-2026 at 13:20. Available balance: Rs 86,240. If this was not you, call our helpline 111-111-425.",
  },
  {
    id: "sample-delivery",
    label: "legit",
    title: "Real delivery update",
    titleUr: "Asli delivery update",
    text: "Assalam-o-Alaikum, apka parcel TCS tracking number 1234567890 aaj dopahar 2 se 5 baje ke darmiyan deliver ho jayega. Rider aap ko call karega. Shukriya — Daraz Pakistan.",
  },
];
