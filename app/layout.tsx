import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL ?? "https://hexray.xyz"),
  title: {
    default: "HexGraph",
    template: "%s | HexGraph"
  },
  description:
    "X-ray vision for the EVM. Inspect every internal call, decoded input, gas detail, and token transfer in any Ethereum transaction.",
  keywords: [
    "ethereum",
    "evm",
    "transaction tracer",
    "call tree",
    "blockchain debugger",
    "web3",
    "smart contract",
    "trace",
    "defi"
  ],
  authors: [{ name: "theigwe", url: "https://github.com/theigwe" }],
  creator: "theigwe",
  openGraph: {
    type: "website",
    siteName: "HexGraph",
    title: "HexGraph — X-ray vision for the EVM",
    description:
      "Inspect every internal call, decoded input, gas detail, and token transfer in any Ethereum transaction.",
    locale: "en_US"
  },
  twitter: {
    card: "summary",
    title: "HexGraph — X-ray vision for the EVM",
    description:
      "Inspect every internal call, decoded input, gas detail, and token transfer in any Ethereum transaction.",
    creator: "@_theigwe"
  },
  robots: {
    index: true,
    follow: true
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
