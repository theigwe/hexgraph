import type { Metadata } from "next";
import { TxTraceView } from "@/components/tx-trace-view";

type PageProps = {
  params: Promise<{
    hash: string;
  }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { hash } = await params;
  const h = hash.toLowerCase();
  const short = `${h.slice(0, 10)}…${h.slice(-8)}`;

  return {
    title: short,
    description: `Inspect the EVM call tree, frame detail, and token transfers for transaction ${h}`,
    openGraph: {
      title: `${short} | HexGraph`,
      description: `Inspect the EVM call tree, frame detail, and token transfers for transaction ${h}`
    },
    twitter: {
      card: "summary",
      title: `${short} | HexGraph`,
      description: `Inspect the EVM call tree, frame detail, and token transfers for transaction ${h}`
    }
  };
}

export default async function TxHashPage({ params }: PageProps) {
  const { hash } = await params;

  return <TxTraceView hash={hash} />;
}
