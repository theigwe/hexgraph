"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

export default function HomePage() {
  const router = useRouter();
  const [hash, setHash] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = hash.trim().toLowerCase();

    if (!TX_HASH_REGEX.test(normalized)) {
      setError("Enter a valid 0x-prefixed transaction hash (32 bytes).");
      return;
    }

    setError(null);
    router.push(`/tx/${normalized}`);
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-6 py-20">
      <section className="w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-10 shadow-2xl shadow-slate-950/50">
        <p className="text-sm uppercase tracking-[0.2em] text-emerald-400">TX Visual Tracer</p>
        <h1 className="mt-4 text-4xl font-bold text-slate-50">Trace Any Transaction</h1>
        <p className="mt-4 max-w-2xl text-slate-300">
          Paste an EVM transaction hash to inspect its call tree, detailed frame data, and transfer
          breakdown.
        </p>

        <form onSubmit={onSubmit} className="mt-8 space-y-3">
          <label htmlFor="txHash" className="block text-sm font-medium text-slate-200">
            Transaction Hash
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="txHash"
              value={hash}
              onChange={(event) => setHash(event.target.value)}
              placeholder="0x..."
              className="w-full rounded-md border border-slate-700 bg-slate-950 px-4 py-3 font-mono text-sm text-slate-100 outline-none ring-emerald-500 transition focus:border-emerald-500 focus:ring-2"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="submit"
              className="rounded-md border border-emerald-600 bg-emerald-500/20 px-5 py-3 text-sm font-medium text-emerald-200 transition hover:bg-emerald-500/30"
            >
              Open Trace
            </button>
          </div>
          {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        </form>
      </section>
    </main>
  );
}
