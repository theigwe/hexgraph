export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center px-6 py-20">
      <section className="w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-10 shadow-2xl shadow-slate-950/50">
        <p className="text-sm uppercase tracking-[0.2em] text-emerald-400">TX Visual Tracer</p>
        <h1 className="mt-4 text-4xl font-bold text-slate-50">Next.js App Router Starter</h1>
        <p className="mt-4 max-w-2xl text-slate-300">
          TypeScript + Tailwind is configured. Set <code>ETH_RPC_URL</code> in your environment to
          begin wiring chain tracing APIs.
        </p>
      </section>
    </main>
  );
}
