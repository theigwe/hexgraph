# HexGraph

> X-ray vision for the EVM.

HexGraph is an open-source, developer-focused transaction tracer for Ethereum. Paste any transaction hash and instantly get a visual breakdown of every internal call, decoded function input, gas detail, and token transfer — all in one place.

**Live demo →** [hexgraph.igwe.online](https://hexgraph.igwe.online)

---

## Features

- **Interactive call tree** — browse every internal call frame, collapsed or expanded, with call type, function name, and address
- **Call graph** — ReactFlow-powered DAG of the full call chain with edge highlighting
- **Transfer graph** — radial visualisation of all native ETH and ERC-20 transfers within the transaction
- **Frame detail panel** — gas used, input/output data, decoded ABI arguments, error state
- **Inline hash navigation** — edit or paste a new hash directly in the header to switch transactions without leaving the page
- **Paste-and-go** — pasting a valid hash anywhere on the page navigates immediately
- **30 s server-side cache** — repeat lookups are served instantly without hitting the RPC again
- **SEO-ready** — per-page Open Graph + Twitter card metadata generated from the transaction hash

---

## Tech stack

| Layer | Library |
|---|---|
| Framework | [Next.js 15](https://nextjs.org) (App Router) |
| UI | [React 19](https://react.dev) |
| Styling | [Tailwind CSS 3](https://tailwindcss.com) |
| Graph | [ReactFlow 11](https://reactflow.dev) |
| Ethereum | [viem 2](https://viem.sh) |
| Language | TypeScript 5 |
| Deployment | Netlify + `@netlify/plugin-nextjs` |

---

## Prerequisites

- **Node.js 20+**
- **npm** (or any compatible package manager)
- An Ethereum RPC endpoint that supports **`debug_traceTransaction`**
  - [Alchemy](https://www.alchemy.com) — enable "Debug & Trace" add-on
  - [QuickNode](https://www.quicknode.com) — enable "Debug & Trace" add-on
  - A self-hosted node (Erigon, Geth with `--gcmode=archive`)

---

## Getting started

```bash
# 1. Clone
git clone https://github.com/theigwe/hexgraph.git
cd hexgraph

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env.local
# → fill in ETH_RPC_URL (required) and optionally NEXT_PUBLIC_BASE_URL

# 4. Run the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `ETH_RPC_URL` | Yes | — | RPC endpoint with `debug_traceTransaction` support |
| `NEXT_PUBLIC_BASE_URL` | No | `https://hexgraph.xyz` | Canonical URL used for SEO metadata |
| `RPC_TIMEOUT_MS` | No | `8000` | Per-request RPC timeout in milliseconds |
| `TRACE_CACHE_TTL_MS` | No | `30000` | Server-side trace cache TTL in milliseconds |

---

## Project structure

```
app/
├── app/
│   ├── api/
│   │   ├── health/           # GET /api/health — liveness check
│   │   └── tx/[hash]/        # GET /api/tx/:hash — trace endpoint
│   ├── tx/[hash]/            # /tx/:hash — trace page
│   ├── globals.css
│   ├── layout.tsx            # Root layout + global SEO metadata
│   └── page.tsx              # Landing / hash input page
├── components/
│   └── tx-trace-view.tsx     # Main trace UI (call tree, graphs, detail panel)
├── lib/
│   ├── abi-registry.ts       # Minimal ABI registry for decoding known selectors
│   ├── debug-trace.ts        # viem wrapper for debug_traceTransaction
│   ├── trace-result.ts       # Shared TraceResult type
│   └── transfers.ts          # Native + ERC-20 transfer extraction
├── .env.example
├── cspell.json
├── netlify.toml
├── next.config.ts
├── tailwind.config.ts
└── tsconfig.json
```

---

## Scripts

```bash
npm run dev           # Start dev server (http://localhost:3000)
npm run build         # Production build
npm run start         # Start production server
npm run lint          # ESLint check
npm run lint:fix      # ESLint auto-fix
npm run typecheck     # TypeScript type check (no emit)
npm run format        # Prettier format
npm run format:check  # Prettier check (CI)
```

---

## Deployment

The project ships with a [`netlify.toml`](./netlify.toml) pre-configured for zero-config deployment.

1. Push the repo to GitHub
2. Import the project into [Netlify](https://app.netlify.com) — point the **Base directory** to `app/`
3. Set the required environment variables in **Site → Environment variables**:
   - `ETH_RPC_URL`
   - `NEXT_PUBLIC_BASE_URL` (your Netlify URL or custom domain)
4. Deploy — Netlify installs `@netlify/plugin-nextjs` automatically and maps API routes to serverless functions

---

## Contributing

Contributions, issues, and feature requests are welcome.

1. Fork the repo
2. Create a branch: `git checkout -b feat/your-feature`
3. Make your changes and run `npm run typecheck && npm run lint`
4. Commit: `git commit -m "feat: describe your change"`
5. Open a pull request

Please keep PRs focused and include a clear description of the problem being solved.

---

## License

MIT © [theigwe](https://github.com/theigwe)

---

## Author

Built by **theigwe**

[![GitHub](https://img.shields.io/badge/GitHub-theigwe-181717?logo=github)](https://github.com/theigwe)
[![X](https://img.shields.io/badge/X-_theigwe-000000?logo=x)](https://x.com/_theigwe)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-theigwe-0A66C2?logo=linkedin)](https://linkedin.com/in/theigwe)
