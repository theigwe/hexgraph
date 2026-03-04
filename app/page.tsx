"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

const SOCIALS = [
  {
    label: "GitHub",
    href: "https://github.com/theigwe",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden>
        <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
      </svg>
    )
  },
  {
    label: "X (Twitter)",
    href: "https://x.com/_theigwe",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden>
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.747l7.73-8.835L2.25 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    )
  },
  {
    label: "LinkedIn",
    href: "https://linkedin.com/in/theigwe",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden>
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
      </svg>
    )
  }
];

// Set to a real Ethereum mainnet tx hash to enable the "Try an example" link
const EXAMPLE_TX_HASH: `0x${string}` | null =
  "0xc3fbd16c26030f071929742ac7b2e8a1bfa6ad7a71b7aa74f9c3c5eb227c70b4";

const FEATURES = [
  {
    label: "Call Tree",
    description: "Visualize nested internal calls as an interactive tree",
    icon: (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="h-5 w-5"
        aria-hidden
      >
        <path
          d="M8 2v4M4 7v1a1 1 0 001 1h6a1 1 0 001-1V7M4 14v-1a1 1 0 011-1h1M12 14v-1a1 1 0 00-1-1h-1"
          strokeLinecap="round"
        />
      </svg>
    )
  },
  {
    label: "Frame Detail",
    description: "Inspect gas, input/output, and decoded ABI for each call",
    icon: (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="h-5 w-5"
        aria-hidden
      >
        <rect x="2" y="2" width="12" height="12" rx="1.5" />
        <path d="M5 6h6M5 9.5h4" strokeLinecap="round" />
      </svg>
    )
  },
  {
    label: "Transfer Breakdown",
    description: "All native ETH and ERC-20 token transfers in one view",
    icon: (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="h-5 w-5"
        aria-hidden
      >
        <path d="M3 5h10M3 11h10" strokeLinecap="round" />
        <path d="M10 3l3 2-3 2M6 13l-3-2 3-2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
];

export default function HomePage() {
  const router = useRouter();
  const [hash, setHash] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const errorId = useId();

  const navigate = (txHash: string) => {
    setError(null);
    setIsNavigating(true);
    router.push(`/tx/${txHash}`);
  };

  const handleSubmit = (event: { preventDefault(): void }) => {
    event.preventDefault();
    const normalized = hash.trim().toLowerCase();

    if (!TX_HASH_REGEX.test(normalized)) {
      setError("Enter a valid 0x-prefixed transaction hash (32 bytes).");
      return;
    }

    navigate(normalized);
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").trim().toLowerCase();
    if (TX_HASH_REGEX.test(pasted)) {
      event.preventDefault();
      navigate(pasted);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-6 py-24">
      {/* dot-grid */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle,theme(colors.slate.700)_1px,transparent_1px)] opacity-[0.18] [background-size:28px_28px]"
      />
      {/* emerald spotlight from top */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 h-[50vh] bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,theme(colors.emerald.950/80),transparent)]"
      />

      {/* ── hero ── */}
      <div className="relative z-10 flex w-full max-w-xl flex-col items-center text-center">
        {/* network badge */}
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-700/60 bg-slate-900/70 px-4 py-1.5 text-xs font-medium text-slate-400 backdrop-blur-sm">
          <span className="relative flex h-2 w-2" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          Ethereum Mainnet
        </span>

        {/* title */}
        <h1 className="mt-8 bg-gradient-to-br from-white via-slate-200 to-emerald-400 bg-clip-text text-7xl font-black tracking-tight text-transparent">
          HexGraph
        </h1>

        {/* tagline */}
        <p className="mt-4 text-lg font-medium text-emerald-400">X-ray vision for the EVM.</p>

        {/* description */}
        <p className="mt-3 max-w-sm leading-relaxed text-slate-400">
          Drop a transaction hash and instantly see every internal call, decoded input, gas detail,
          and token transfer.
        </p>

        {/* form */}
        <form onSubmit={handleSubmit} className="mt-10 w-full space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            {/* input with focus glow */}
            <div className="group relative flex-1">
              <div
                aria-hidden
                className="absolute -inset-px rounded-lg bg-gradient-to-r from-emerald-600 to-teal-500 opacity-0 blur-sm transition duration-300 group-focus-within:opacity-40"
              />
              <input
                id="txHash"
                value={hash}
                onChange={(event) => {
                  setHash(event.target.value);
                  if (error) setError(null);
                }}
                onPaste={handlePaste}
                placeholder="0x..."
                inputMode="search"
                className={`relative w-full rounded-lg border bg-slate-950 px-4 py-3 pr-9 font-mono text-sm text-slate-100 outline-none transition focus:ring-2 focus:ring-emerald-500/30 ${
                  error
                    ? "border-rose-500"
                    : "border-slate-700 focus:border-emerald-600/70"
                }`}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
              />
              {hash && (
                <button
                  type="button"
                  onClick={() => {
                    setHash("");
                    setError(null);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-200"
                  aria-label="Clear input"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isNavigating}
              className="rounded-lg border border-emerald-600/50 bg-emerald-500/15 px-6 py-3 text-sm font-semibold text-emerald-300 transition hover:border-emerald-500/70 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isNavigating ? "Opening…" : "Open Trace"}
            </button>
          </div>

          {error ? (
            <p id={errorId} role="alert" className="text-sm text-rose-400">
              {error}
            </p>
          ) : null}

          {EXAMPLE_TX_HASH && (
            <p className="text-xs text-slate-600">
              Not sure?{" "}
              <button
                type="button"
                onClick={() => navigate(EXAMPLE_TX_HASH!)}
                className="text-emerald-500 underline-offset-2 hover:underline"
              >
                Try an example transaction
              </button>
            </p>
          )}
        </form>
      </div>

      {/* ── feature cards ── */}
      <div className="relative z-10 mt-16 grid w-full max-w-xl grid-cols-1 gap-3 sm:grid-cols-3">
        {FEATURES.map(({ label, description, icon }) => (
          <div
            key={label}
            className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 backdrop-blur-sm transition hover:border-slate-700"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
              {icon}
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-200">{label}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>
          </div>
        ))}
      </div>

      {/* ── footer ── */}
      <footer className="relative z-10 mt-12 flex items-center gap-1">
        {SOCIALS.map(({ label, href, icon }, index) => (
          <>
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:text-slate-300"
            >
              {icon}
            </a>
            {index < SOCIALS.length - 1 && (
              <span className="h-3.5 w-px bg-slate-800" aria-hidden />
            )}
          </>
        ))}
      </footer>
    </main>
  );
}
