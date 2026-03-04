import { TxTraceView } from "@/components/tx-trace-view";

type PageProps = {
  params: Promise<{
    hash: string;
  }>;
};

export default async function TxHashPage({ params }: PageProps) {
  const { hash } = await params;

  return <TxTraceView hash={hash} />;
}
