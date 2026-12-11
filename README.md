# SeekerTail 🦎

**Spare-Change Micro-Vault for Solana long-tails.**
A mobile-first Progressive Web App that rounds up **any Solana transaction** — Solana Pay, DEX swaps, NFT / store checkouts, DeFi, or transfers — and micro-invests the spare change across vetted Solana long-tail tokens.

**Native Solana Seeker wallet:** SeekerTail connects directly to the device’s built-in **Seed Vault Wallet** via **Mobile Wallet Adapter (MWA) / Seeker Connect**. The dashboard shows **Seeker Seed Vault • Active** and presents the built-in wallet balance directly in-app with a consumer mobile fintech style. External wallets remain secondary in **Settings**.

**Core user protection: Smart Consent Threshold — spare change ≤ $0.50 is handled automatically; round-ups > $1.00 are delegated to the device’s native Seed Vault prompt.**

Auto-invested spare change is split across the **Top 3 CoinGecko volume-filtered Solana long-tail tokens**, excluding stablecoins and mega-caps.

Built for the **Solana Mobile × CoinGecko Long-Tail Hackathon**.

---

## Why SeekerTail?

Spare-change saving should feel effortless, but it should never feel forced:

1. Make a normal Solana payment, swap, checkout, or transfer.
2. SeekerTail rounds the amount up to the nearest **$1 / $5 / $10**.
3. Spare change **≤ $0.50** is handled automatically; round-ups **> $1.00** are approved through the device’s native **Seed Vault prompt**.
4. The spare change is split across the **Top 3 CoinGecko volume-filtered Solana long-tail tokens**, with stablecoins and mega-caps excluded, using a transparent Safety & Momentum score for allocation.

Everything is simulated locally in the browser. No real funds move, and no private keys are requested.

---

## Features

### 1. Universal Solana Transaction Round-Up

The **Simulate Any Solana Transaction** card supports Solana Pay, DEX swaps, NFTs, DeFi, and transfers — not just meme-coin buys.

Quick presets:

| Preset | Payment | Rounded total | Spare change | Default behavior |
| --- | ---: | ---: | ---: | --- |
| **Solana Pay Coffee** | $4.60 | $5.00 | **+$0.40** | Auto-rounded, no popup |
| **DEX Token Swap** | $19.55 | $20.00 | **+$0.45** | Auto-rounded, no popup |
| **Store / NFT Checkout** | $85.00 | $90.00 | **+$5.00** | Optional confirmation modal |

You can also enter a **custom amount** and choose the round-up rule: **Nearest $1, Nearest $5, or Nearest $10**.

### 2. Smart Consent Threshold (user protection)

| Calculated spare change | What happens |
| --- | --- |
| **≤ $0.50** | Auto-round and save/invest immediately through the native wallet flow. **No popup** — only a subtle toast such as `Auto-rounded +$0.40 spare change to Micro-Vault.` |
| **$0.51–$1.00** | Controlled by the **Auto-Approve Limit** and the optional **Ask above $0.50** setting. |
| **> $1.00** | Approval is delegated natively to the device’s **Seed Vault prompt** via MWA / Seeker Connect before any spare change is deducted. The hackathon demo represents that prompt with an optional confirmation modal. |

The demo confirmation card asks, for example:

> **Round up +$5.00 spare change from this $85.00 transaction?**

The user can choose:

- **Confirm & Auto-Invest +$5.00** — round up and invest the spare change.
- **No Thanks, Pay Exact $85.00** — pay only the exact amount, with no round-up.

Declining is recorded in Activity as **Paid Exact · No round-up**, proving that larger round-ups are never forced.

**Settings** (gear icon on the simulator card):

- **Auto-Approve Limit:** `≤ $0.50` (default) or `≤ $1.00`.
- **Ask above $0.50:** extra protection for the $0.51–$1.00 range.
- Anything **above $1.00 always requires native Seed Vault approval**, regardless of settings.
- **External wallet options** are kept secondary in the same Settings sheet; the built-in Seeker Seed Vault Wallet remains primary.

### 3. Round-Up Auto-Invest engine

- Every accepted round-up is split and score-weighted across the **Top 3 CoinGecko volume-filtered Solana long-tail tokens**, excluding stablecoins and mega-caps.
- Updates the Micro-Vault balance, portfolio holdings, cost basis, live valuation, P&L, allocation donut, and Activity ledger.
- The original daily engine remains available as **Trigger Round-Up Auto-Invest Now** with a **$0.50 / $1.00 / $2.00** daily amount.
- Receipts show the source transaction (`$4.60 → $5.00`), consent status, token splits, and a simulated Solana signature.
- State persists in `localStorage` under `seekertail.state.v1`.

### 4. Live CoinGecko long-tail scanner

Frontend data order:

1. **`GET /api/tokens`** — the Vercel serverless proxy (keeps the API key server-side).
2. **Direct public CoinGecko fetch** — used automatically on localhost, `file://`, GitHub Pages, or when the proxy is unavailable.
3. **Built-in fallback dataset** — keeps the app fully usable if CoinGecko rate-limits or the network is unavailable.

The direct fallback uses a curated Solana-native universe (`SOLANA_LONG_TAIL_IDS`) and:

- `GET /api/v3/coins/markets?vs_currency=usd&ids=...&sparkline=true&price_change_percentage=24h,7d`
- `GET /api/v3/search/trending`
- `GET /api/v3/simple/price?ids=solana&vs_currencies=usd`

The scanner uses CoinGecko volume-filtered market data (`order=volume_desc` on the Vercel proxy), excludes stablecoins and mega-caps, and filters to low-to-mid caps (`market cap ≤ $1.5B`, rank > 20), with search, Trending / Micro cap / Momentum 70+ filters, and a live/demo source badge.

### 5. Long-Tail Safety & Momentum Score

Each token receives a transparent 0–100 score computed in the browser:

| Factor | Weight | Inputs |
| --- | --- | --- |
| **Momentum** | 40% | 24h change, 7d change, volume turnover |
| **Safety** | 35% | Sparkline volatility, market-cap depth, low-cap penalty |
| **Liquidity** | 25% | 24h volume (log-scaled) |

Labels: **Prime** (75+), **Watch** (55–74), **Risky** (<55). Tap any token for the full breakdown.

### 6. Solana Mobile / wallet UX

- 430px centered app shell on desktop, full-screen on phones with safe-area insets.
- Dark emerald / Solana gradient theme; bottom navigation: **Vault · Discover · Portfolio · Activity**.
- Installable PWA with offline app-shell caching and maskable icons.
- A native **Seeker Seed Vault • Active** status badge replaces the dashboard’s old Connect button, with the built-in Solana Mobile wallet balance shown directly in-app with a consumer mobile fintech style.
- Direct **Seed Vault Wallet** integration through **Mobile Wallet Adapter (MWA) / Seeker Connect**: automatic handling at **≤ $0.50** and native device approval at **> $1.00**.
- **Phantom** (`window.phantom.solana` / `window.solana`), **Solflare** (`window.solflare`), and **Demo Seeker Wallet** remain secondary under **Settings → External wallet options**.
- No private keys are ever requested, stored, or transmitted.

---

## Quick start (local)

No dependencies and no build step for the frontend.

```bash
cd C:\Users\admin\seekertail-app
start index.html
```

For the full PWA experience, serve over HTTP:

```bash
python -m http.server 5173
# open http://localhost:5173
```

On localhost without Vercel, `/api/tokens` returns 404, so the frontend automatically falls back to the direct public CoinGecko API. On `file://`, the proxy and service worker are skipped; the app still runs with direct CoinGecko + fallback data.

### Test the round-up flow

1. Open **Vault** → **Simulate Any Solana Transaction**.
2. Tap **Solana Pay Coffee** → **Simulate & Round Up**. The **+$0.40** invests immediately with only a toast.
3. Tap **Store / NFT Checkout** → **Simulate & Round Up**. The optional demo modal represents the native Seed Vault prompt before investing **+$5.00**.
4. Choose **No Thanks, Pay Exact $85.00** to verify that no round-up is forced.
5. Review **Portfolio** and **Activity**. Secondary wallets, including **Demo Seeker Wallet**, are available through **Settings → External wallet options**.

---

## Vercel deployment & CoinGecko API key

### 1. Deploy

1. Push this folder to a GitHub repository.
2. In Vercel: **Add New → Project → Import** the repo.
3. Framework preset: **Other**. Build command: *(none)*. Output directory: `.` (root).
4. Deploy. Vercel serves the static frontend and automatically deploys `api/tokens.js` as **`/api/tokens`**.

### 2. Add the server-side key

In the Vercel project dashboard:

1. **Settings → Environment Variables**.
2. Add **`COINGECKO_API_KEY`** with your CoinGecko Demo API key.
3. Enable it for **Production** (and Preview/Development if desired).
4. Redeploy the project.

Or with the Vercel CLI:

```bash
vercel env add COINGECKO_API_KEY
vercel deploy --prod
```

For local serverless development:

```bash
# .env.local — already ignored by .gitignore
COINGECKO_API_KEY=your_demo_key_here

vercel dev
```

**Never put the key in `app.js` or other client-side code.** The browser only calls the same-origin `/api/tokens` endpoint.

### What `/api/tokens` does

- Reads `process.env.COINGECKO_API_KEY` on the server.
- Fetches:

  `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=25&page=1`

- Sends the key via the **`x-cg-demo-api-key`** header.
- Filters out stablecoins and mega-caps, including **SOL, USDC, USDT, WBTC, and WETH** (plus other common USD-pegged assets).
- Returns the cleaned market array as JSON.
- Sets **`Cache-Control: s-maxage=300, stale-while-revalidate=600`** for Vercel edge caching.

### GitHub Pages

GitHub Pages is static-only, so it cannot run `api/tokens.js`. That is fine: the frontend automatically uses the direct public CoinGecko fallback.

1. Push the folder to a repository.
2. **Settings → Pages → Deploy from a branch** → `main` / root.
3. Open `https://<user>.github.io/<repo>/`.

All asset paths are relative (`./`), so the app works from a subpath.

---

## Project structure

```
seekertail-app/
├── index.html              # App shell, views, simulator, consent + wallet sheets
├── styles.css              # Solana/emerald mobile theme + simulator styles
├── app.js                  # State, CoinGecko loading, scoring, round-up engine
├── api/
│   └── tokens.js           # Vercel serverless CoinGecko proxy (/api/tokens)
├── manifest.webmanifest    # PWA manifest
├── sw.js                   # Offline app-shell service worker
├── icons/                  # SVG + PNG PWA icons
├── generate-icons.ps1      # Re-generate PNG icons (Windows)
├── vercel.json             # Static hosting + service-worker cache headers
├── .gitignore              # Ignores .env, .env.local, node_modules, .vercel
└── README.md
```

---

## Local data model

`localStorage["seekertail.state.v1"]`:

```json
{
  "vaultUsd": 12.84,
  "autoInvest": true,
  "roundUp": 1,
  "roundRule": 5,
  "simAmount": 4.6,
  "simPreset": "coffee",
  "autoApproveLimit": 0.5,
  "askAbove50": false,
  "wallet": { "provider": "demo", "address": "SeeK..." },
  "holdings": [
    { "id": "kamino", "symbol": "KMNO", "units": 54.68, "costUsd": 1.0, "lastPrice": 0.0183 }
  ],
  "txs": [
    {
      "type": "round-up",
      "amount": 0.4,
      "sourceLabel": "Solana Pay Coffee",
      "paymentAmount": 4.6,
      "roundedTotal": 5,
      "consent": "auto",
      "signature": "...",
      "splits": []
    }
  ],
  "stats": { "autoRuns": 3, "totalInvested": 3, "roundUps": 0, "autoApproved": 0, "declined": 0 }
}
```

Use **Activity → Reset** to restore the seeded demo state.

---

## Production path to real round-ups

1. Use the direct Mobile Wallet Adapter (MWA) / Seeker Connect session with Solana Seeker’s built-in Seed Vault Wallet; keep external wallets secondary in Settings.
2. Build the original Solana Pay / Jupiter / DeFi transaction plus the round-up transfer.
3. Handle spare change ≤ $0.50 automatically and delegate round-ups > $1.00 to the device’s native Seed Vault approval prompt.
4. Send through the native wallet session and confirm via Solana RPC.
5. Split the accepted spare change across the Top 3 CoinGecko volume-filtered Solana long-tail tokens (excluding stablecoins and mega-caps), then store confirmed signatures in the existing Activity ledger shape.

---

## Disclaimer

SeekerTail is a hackathon prototype. All balances, trades, round-ups, wallet addresses (unless a real wallet is connected), and signatures are simulated. Long-tail tokens are highly volatile. Nothing here is financial advice.
