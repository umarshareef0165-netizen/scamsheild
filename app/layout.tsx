import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScamShield — Roman Urdu Scam Detector | HackOdisha 6.0",
  description:
    "Paste any WhatsApp or SMS message in Roman Urdu, Urdu, or English — a 6-agent pipeline gives a scam-or-safe verdict, highlights the manipulation tricks, and drafts a safe reply.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
