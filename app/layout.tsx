import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    "https://scamsheild-umarshareef0165-7088s-projects.vercel.app"
  ),
  title: "ScamShield — Roman Urdu Scam Detector | HackOdisha 6.0",
  description:
    "Paste any WhatsApp or SMS message in Roman Urdu, Urdu, or English — a 6-agent pipeline gives a scam-or-safe verdict, highlights the manipulation tricks, and drafts a safe reply.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "ScamShield — Roman Urdu Scam Detector | HackOdisha 6.0",
    description:
      "Paste any WhatsApp or SMS message in Roman Urdu, Urdu, or English — a 6-agent pipeline gives a scam-or-safe verdict, highlights the manipulation tricks, and drafts a safe reply.",
    url: "/",
    siteName: "ScamShield",
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "ScamShield" }],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
