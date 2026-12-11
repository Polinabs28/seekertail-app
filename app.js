'use strict';

/* ============================================================
   SeekerTail — Spare-Change Micro-Vault
   Solana Mobile × CoinGecko Long-Tail Hackathon
   Vanilla JS · localStorage · simulated universal Solana round-ups
   ============================================================ */

const STORAGE_KEY = 'seekertail.state.v1';
const CG_BASE = 'https://api.coingecko.com/api/v3';
const SOL_FALLBACK = 178.42;
const LONG_TAIL_MAX_MCAP = 1_500_000_000;
// Curated Solana-native universe. CoinGecko's broad solana-ecosystem category also
// tags stablecoins, LSTs and bridged majors, so we pin the long-tail universe and
// let CoinGecko supply live prices, caps, volume and sparklines for exactly these IDs.
const SOLANA_LONG_TAIL_IDS = [
  'pump-fun',
  'jupiter-exchange-solana',
  'render-token',
  'pyth-network',
  'raydium',
  'official-trump',
  'grass',
  'pudgy-penguins',
  'bonk',
  'dogwifcoin',
  'kamino',
  'meteora',
  'jito-governance-token',
  'orca',
  'fartcoin',
  'wormhole',
  'helium',
  'nosana',
  'tensor',
  'marinade',
  'drift-protocol',
  'hivemapper',
  'ai16z'
].join(',');
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const VIEWS = ['vault', 'discover', 'portfolio', 'activity'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const clamp = (n, min, max) => Math.min(max, Math.max(min, Number(n) || 0));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function randomB58(length) {
  const bytes = new Uint8Array(length);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i += 1) out += B58[bytes[i] % B58.length];
  return out;
}

function hashString(str) {
  let hash = 2166136261;
  for (let i = 0; i < String(str).length; i += 1) {
    hash ^= String(str).charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/* ---------- Formatting ---------- */
const usdFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function money(value) {
  return usdFmt.format(Number(value) || 0);
}

function signedMoney(value) {
  const n = Number(value) || 0;
  return `${n >= 0 ? '+' : '-'}${money(Math.abs(n))}`;
}

function compactUsd(value) {
  const n = Math.abs(Number(value) || 0);
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

function fmtPrice(value) {
  const n = Number(value) || 0;
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  if (n >= 0.0001) return `$${n.toFixed(5)}`;
  return `$${n.toExponential(2)}`;
}

function pct(value) {
  const n = Number(value) || 0;
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function fmtUnits(value) {
  const n = Number(value) || 0;
  if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (n >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return n.toPrecision(3);
}

function shortAddr(address) {
  const value = String(address || '');
  if (value.length <= 12) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

function timeAgo(ts) {
  const diff = Date.now() - (Number(ts) || 0);
  if (diff < 45000) return 'just now';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function dayLabel(ts) {
  const date = new Date(Number(ts) || Date.now());
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (day === start) return 'Today';
  if (day === start - 86400000) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function sanitizeImage(url) {
  return typeof url === 'string' && /^https:\/\//i.test(url) ? url : '';
}

/* ---------- Mock long-tail dataset (never breaks the demo) ---------- */
const MOCK_SEEDS = [
  { id: 'pump-fun', symbol: 'PUMP', name: 'Pump.fun', price: 0.002343, change24: -6.42, change7: -8.66, marketCap: 819_600_000, volume: 61_000_000, rank: 70, trending: true },
  { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', price: 0.18993, change24: -7.5, change7: -17.58, marketCap: 630_400_000, volume: 45_000_000, rank: 82, trending: true },
  { id: 'render-token', symbol: 'RENDER', name: 'Render', price: 1.065, change24: -5.85, change7: -12.24, marketCap: 593_100_000, volume: 30_000_000, rank: 86, trending: false },
  { id: 'pyth-network', symbol: 'PYTH', name: 'Pyth Network', price: 0.04061, change24: -3.9, change7: -9.92, marketCap: 319_800_000, volume: 18_000_000, rank: 110, trending: false },
  { id: 'raydium', symbol: 'RAY', name: 'Raydium', price: 1.15, change24: -4.12, change7: -8.45, marketCap: 310_900_000, volume: 22_000_000, rank: 114, trending: false },
  { id: 'official-trump', symbol: 'TRUMP', name: 'Official Trump', price: 0.7321, change24: -5.62, change7: -9.73, marketCap: 229_800_000, volume: 12_000_000, rank: 129, trending: true },
  { id: 'grass', symbol: 'GRASS', name: 'Grass', price: 0.2986, change24: 5.39, change7: -4.44, marketCap: 219_100_000, volume: 9_000_000, rank: 133, trending: true },
  { id: 'pudgy-penguins', symbol: 'PENGU', name: 'Pudgy Penguins', price: 0.003206, change24: -5.23, change7: -17.7, marketCap: 201_500_000, volume: 15_000_000, rank: 143, trending: false },
  { id: 'bonk', symbol: 'BONK', name: 'Bonk', price: 0.00000186, change24: -1.55, change7: -7.76, marketCap: 164_000_000, volume: 8_000_000, rank: 160, trending: false },
  { id: 'dogwifcoin', symbol: 'WIF', name: 'dogwifhat', price: 0.1154, change24: -1.93, change7: -14.69, marketCap: 115_300_000, volume: 12_000_000, rank: 202, trending: false },
  { id: 'kamino', symbol: 'KMNO', name: 'Kamino', price: 0.01829, change24: -4.77, change7: -15.44, marketCap: 113_200_000, volume: 4_000_000, rank: 209, trending: true },
  { id: 'meteora', symbol: 'MET', name: 'Meteora', price: 0.1674, change24: -4.78, change7: 6.46, marketCap: 95_800_000, volume: 6_000_000, rank: 232, trending: true },
  { id: 'jito-governance-token', symbol: 'JTO', name: 'Jito', price: 0.1504, change24: -3.95, change7: -24.13, marketCap: 83_100_000, volume: 7_000_000, rank: 253, trending: false },
  { id: 'orca', symbol: 'ORCA', name: 'Orca', price: 0.9927, change24: -4.56, change7: -16.22, marketCap: 60_400_000, volume: 2_500_000, rank: 320, trending: false },
  { id: 'fartcoin', symbol: 'FARTCOIN', name: 'Fartcoin', price: 0.0559, change24: -5.48, change7: -28.68, marketCap: 55_900_000, volume: 11_000_000, rank: 339, trending: true },
  { id: 'wormhole', symbol: 'W', name: 'Wormhole', price: 0.007032, change24: -5.12, change7: -19.45, marketCap: 48_800_000, volume: 5_000_000, rank: 380, trending: false },
  { id: 'helium', symbol: 'HNT', name: 'Helium', price: 0.1805, change24: -3.49, change7: -5.52, marketCap: 37_400_000, volume: 1_200_000, rank: 437, trending: false },
  { id: 'nosana', symbol: 'NOS', name: 'Nosana', price: 0.2803, change24: 0.48, change7: -1.22, marketCap: 28_000_000, volume: 800_000, rank: 543, trending: false },
  { id: 'tensor', symbol: 'TNSR', name: 'Tensor', price: 0.01433, change24: -2.58, change7: -18.11, marketCap: 10_650_000, volume: 1_500_000, rank: 1007, trending: true },
  { id: 'marinade', symbol: 'MNDE', name: 'Marinade', price: 0.01713, change24: -3.92, change7: -7.44, marketCap: 9_360_000, volume: 300_000, rank: 1082, trending: false },
  { id: 'drift-protocol', symbol: 'DRIFT', name: 'Drift Protocol', price: 0.007062, change24: -5.48, change7: -24.98, marketCap: 5_180_000, volume: 600_000, rank: 1410, trending: false }
];

function synthesiseSpark(price, seed, driftPct = 0) {
  const points = [];
  let value = Math.max(Number(price) || 1, 0.000001) * (1 - (Number(driftPct) || 0) / 100);
  let stateSeed = seed || 1;
  for (let i = 0; i < 84; i += 1) {
    stateSeed = (stateSeed * 1664525 + 1013904223) % 4294967296;
    const noise = (stateSeed / 4294967296 - 0.5) * 0.012;
    value = Math.max(value * 0.55, value * (1 + noise));
    points.push(value);
  }
  const factor = (Number(price) || 1) / points[points.length - 1];
  return points.map((point) => point * factor);
}

const MOCK_TOKENS = MOCK_SEEDS.map((token) => ({
  ...token,
  image: '',
  sparkline: synthesiseSpark(token.price, hashString(token.id), token.change7),
  isMock: true
}));

/* ---------- Safety & Momentum score ---------- */
function standardDeviation(values) {
  if (!values.length) return 0.06;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function computeScore(token) {
  const spark = Array.isArray(token.sparkline) ? token.sparkline : [];
  const returns = [];
  for (let i = 1; i < spark.length; i += 1) {
    if (spark[i - 1] > 0) returns.push(spark[i] / spark[i - 1] - 1);
  }
  const volatility = returns.length > 2 ? Math.sqrt(returns.reduce((sum, r) => sum + r * r, 0) / returns.length) : 0.06;

  const change24 = clamp(token.change24, -60, 100);
  const change7 = clamp(token.change7, -80, 150);
  const turnover = token.marketCap > 0 ? clamp(token.volume / token.marketCap, 0, 2) : 0;

  const momentum = clamp(50 + change24 * 1.45 + change7 * 0.34 + Math.min(turnover, 0.6) * 32, 3, 99);
  const liquidity = clamp(Math.sqrt(Math.max(token.volume || 0, 250000) / 1e6) * 10, 4, 99);
  const safety = clamp(91 - Math.min(volatility, 0.2) * 420 - (token.marketCap < 20e6 ? 11 : 0) + Math.min(turnover, 0.4) * 26, 4, 99);
  const score = Math.round(momentum * 0.4 + safety * 0.35 + liquidity * 0.25);

  return {
    score,
    momentum: Math.round(momentum),
    safety: Math.round(safety),
    liquidity: Math.round(liquidity),
    volatility: volatility * 100,
    label: score >= 75 ? 'Prime' : score >= 55 ? 'Watch' : 'Risky',
    tone: score >= 75 ? 'prime' : score >= 55 ? 'watch' : 'risky'
  };
}

/* ---------- Market state ---------- */
const market = {
  tokens: [],
  byId: new Map(),
  source: 'demo',
  channel: 'direct',
  loading: true,
  updatedAt: null,
  solPrice: SOL_FALLBACK,
  trending: new Set(),
  error: null
};

function decorate(token) {
  return { ...token, ...computeScore(token) };
}

function setTokens(list) {
  market.tokens = list.map(decorate).sort((a, b) => b.score - a.score);
  market.byId = new Map(market.tokens.map((token) => [token.id, token]));
}

setTokens(MOCK_TOKENS);
market.trending = new Set(MOCK_TOKENS.filter((token) => token.trending).map((token) => token.id));

async function fetchJson(url, timeout = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

let marketRequest = 0;

// Prefer the Vercel serverless proxy (keeps COINGECKO_API_KEY server-side).
// On localhost, file://, GitHub Pages, or if the proxy is unavailable, fall back
// to the public CoinGecko API pinned to the curated Solana long-tail universe.
async function fetchMarketCoins() {
  if (/^https?:$/.test(window.location.protocol)) {
    try {
      const proxy = await fetchJson('/api/tokens', 7000);
      const coins = Array.isArray(proxy) ? proxy : proxy?.tokens;
      const viable = (Array.isArray(coins) ? coins : []).filter((coin) =>
        Number(coin.market_cap) > 0 &&
        Number(coin.market_cap) <= LONG_TAIL_MAX_MCAP &&
        (coin.market_cap_rank ?? 999) > 20 &&
        Number(coin.current_price) > 0
      );
      if (viable.length >= 3) return { coins, channel: 'vercel' };
    } catch {
      /* No Vercel function here — use the direct public API below. */
    }
  }

  const coins = await fetchJson(`${CG_BASE}/coins/markets?vs_currency=usd&ids=${SOLANA_LONG_TAIL_IDS}&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h,7d`);
  return { coins, channel: 'direct' };
}

async function loadMarket({ manual = false } = {}) {
  const requestId = ++marketRequest;
  market.loading = true;
  renderSource();

  const refreshBtn = $('#refresh-market');
  if (refreshBtn) refreshBtn.classList.add('spin');

  try {
    const [marketsResult, trendingResult, solResult] = await Promise.allSettled([
      fetchMarketCoins(),
      fetchJson(`${CG_BASE}/search/trending`),
      fetchJson(`${CG_BASE}/simple/price?ids=solana&vs_currencies=usd`)
    ]);

    if (requestId !== marketRequest) return;

    if (solResult.status === 'fulfilled' && solResult.value?.solana?.usd) {
      market.solPrice = Number(solResult.value.solana.usd) || SOL_FALLBACK;
    }

    const trendingIds = new Set();
    if (trendingResult.status === 'fulfilled') {
      (trendingResult.value?.coins || []).forEach(({ item }) => {
        if (item?.id) trendingIds.add(item.id);
      });
    }
    market.trending = trendingIds;

    const raw = marketsResult.status === 'fulfilled' && Array.isArray(marketsResult.value?.coins) ? marketsResult.value.coins : [];
    const channel = marketsResult.status === 'fulfilled' ? marketsResult.value?.channel : 'direct';
    const liveTokens = raw
      .filter((coin) => Number(coin.market_cap) > 0 && Number(coin.market_cap) <= LONG_TAIL_MAX_MCAP)
      .filter((coin) => (coin.market_cap_rank ?? 999) > 20)
      .map((coin) => {
        const price = Number(coin.current_price) || 0;
        const change7 = Number(coin.price_change_percentage_7d_in_currency) || 0;
        const sparkline = Array.isArray(coin.sparkline_in_7d?.price) && coin.sparkline_in_7d.price.length > 3
          ? coin.sparkline_in_7d.price.map(Number)
          : synthesiseSpark(price || 1, hashString(coin.id), change7);
        return {
          id: coin.id,
          symbol: String(coin.symbol || '').toUpperCase(),
          name: coin.name || String(coin.symbol || '').toUpperCase(),
          image: sanitizeImage(coin.image),
          price,
          change24: Number(coin.price_change_percentage_24h) || 0,
          change7,
          marketCap: Number(coin.market_cap) || 0,
          volume: Number(coin.total_volume) || 0,
          rank: coin.market_cap_rank || 999,
          sparkline,
          trending: trendingIds.has(coin.id),
          isMock: false
        };
      })
      .filter((coin) => coin.price > 0)
      .sort((a, b) => b.marketCap - a.marketCap)
      .slice(0, 30);

    if (liveTokens.length < 3) throw new Error('No long-tail tokens returned');

    setTokens(liveTokens);
    market.source = 'live';
    market.channel = channel || 'direct';
    market.error = null;
    market.updatedAt = Date.now();
  } catch (error) {
    if (requestId !== marketRequest) return;
    market.source = 'demo';
    market.error = error?.message || 'Network error';
    market.trending = new Set(MOCK_TOKENS.filter((token) => token.trending).map((token) => token.id));
    setTokens(MOCK_TOKENS);
    market.updatedAt = Date.now();
    if (manual) showToast('CoinGecko unavailable — showing curated demo data.', 'warn');
  } finally {
    if (requestId === marketRequest) {
      market.loading = false;
      if (refreshBtn) refreshBtn.classList.remove('spin');
      renderAll();
    }
  }
}

/* ---------- Persistent state ---------- */
const SEED_PRICES = {
  'jupiter-exchange-solana': 0.18993,
  kamino: 0.0182882,
  tensor: 0.01432574
};

function makeSeedTx(hoursAgo, parts) {
  return {
    id: `seed_${hoursAgo}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'auto-invest',
    amount: round2(parts.reduce((sum, part) => sum + part.amount, 0)),
    ts: Date.now() - hoursAgo * 3600000,
    status: 'confirmed',
    network: 'Solana devnet (simulated)',
    signature: randomB58(88),
    splits: parts.map((part) => ({
      id: part.id,
      symbol: part.symbol,
      name: part.name,
      amountUsd: part.amount,
      units: part.amount / SEED_PRICES[part.id],
      price: SEED_PRICES[part.id],
      score: part.score
    }))
  };
}

function createDefaultState() {
  return {
    vaultUsd: 12.84,
    autoInvest: true,
    roundUp: 1,
    roundRule: 5,
    simAmount: 4.6,
    simPreset: 'coffee',
    autoApproveLimit: 0.5,
    askAbove50: false,
    hideBalance: false,
    wallet: null,
    holdings: [
      { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', units: 6.32, costUsd: 1.2, lastPrice: 0.18993, image: '' },
      { id: 'kamino', symbol: 'KMNO', name: 'Kamino', units: 54.68, costUsd: 1.0, lastPrice: 0.0182882, image: '' },
      { id: 'tensor', symbol: 'TNSR', name: 'Tensor', units: 55.84, costUsd: 0.8, lastPrice: 0.01432574, image: '' }
    ],
    txs: [
      makeSeedTx(2, [
        { id: 'kamino', symbol: 'KMNO', name: 'Kamino', amount: 0.41, score: 78 },
        { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', amount: 0.32, score: 81 },
        { id: 'tensor', symbol: 'TNSR', name: 'Tensor', amount: 0.27, score: 72 }
      ]),
      makeSeedTx(26, [
        { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', amount: 0.36, score: 80 },
        { id: 'kamino', symbol: 'KMNO', name: 'Kamino', amount: 0.34, score: 77 },
        { id: 'tensor', symbol: 'TNSR', name: 'Tensor', amount: 0.3, score: 71 }
      ]),
      makeSeedTx(50, [
        { id: 'kamino', symbol: 'KMNO', name: 'Kamino', amount: 0.4, score: 76 },
        { id: 'tensor', symbol: 'TNSR', name: 'Tensor', amount: 0.31, score: 70 },
        { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', amount: 0.29, score: 79 }
      ])
    ],
    stats: { autoRuns: 3, totalInvested: 3, roundUps: 0, autoApproved: 0, declined: 0 }
  };
}

function loadState() {
  const base = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return {
      ...base,
      ...parsed,
      stats: { ...base.stats, ...(parsed.stats || {}) },
      holdings: Array.isArray(parsed.holdings) ? parsed.holdings : base.holdings,
      txs: Array.isArray(parsed.txs) ? parsed.txs : base.txs,
      wallet: parsed.wallet && parsed.wallet.address ? parsed.wallet : null,
      roundUp: [0.5, 1, 2].includes(parsed.roundUp) ? parsed.roundUp : 1,
      roundRule: [1, 5, 10].includes(Number(parsed.roundRule)) ? Number(parsed.roundRule) : 5,
      simAmount: Number.isFinite(Number(parsed.simAmount)) && Number(parsed.simAmount) >= 0 ? Number(parsed.simAmount) : 4.6,
      simPreset: ['coffee', 'swap', 'checkout', 'custom'].includes(parsed.simPreset) ? parsed.simPreset : 'coffee',
      autoApproveLimit: [0.5, 1].includes(Number(parsed.autoApproveLimit)) ? Number(parsed.autoApproveLimit) : 0.5,
      askAbove50: Boolean(parsed.askAbove50),
      vaultUsd: Number.isFinite(parsed.vaultUsd) ? parsed.vaultUsd : base.vaultUsd
    };
  } catch {
    return base;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage can be unavailable (private mode / file:// restrictions) */
  }
}

let state = loadState();
let scannerFilter = 'all';
let investBusy = false;
let pendingRoundUp = null;
let deferredInstallPrompt = null;

/* ---------- Markup helpers ---------- */
function downsample(points, maxPoints = 42) {
  if (!Array.isArray(points) || points.length < 2) return [1, 1];
  const step = Math.max(1, Math.floor(points.length / maxPoints));
  const sampled = [];
  for (let i = 0; i < points.length; i += step) sampled.push(Number(points[i]) || 0);
  const last = Number(points[points.length - 1]) || 0;
  if (sampled[sampled.length - 1] !== last) sampled.push(last);
  return sampled;
}

function sparkline(points, id, color = '#34f2a6', height = 38) {
  const data = downsample(points, 42);
  const width = 140;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pad = 3;
  const coords = data.map((value, index) => {
    const x = (index / Math.max(data.length - 1, 1)) * width;
    const y = pad + (1 - (value - min) / range) * (height - pad * 2);
    return [x, y];
  });
  const line = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;
  const gradientId = `g${hashString(`${id}-${color}`)}`;
  return `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity=".34"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="${area}" fill="url(#${gradientId})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

function avatarMarkup(token, small = false) {
  const initial = esc(String(token.symbol || token.name || '?').slice(0, 1).toUpperCase());
  const image = sanitizeImage(token.image);
  const img = image ? `<img src="${esc(image)}" alt="" loading="lazy" onerror="this.remove()" />` : '';
  return `<span class="avatar ${small ? 'avatar-sm' : ''}" aria-hidden="true">${initial}${img}</span>`;
}

function scoreBadge(token) {
  return `<span class="score-badge tone-${token.tone}" title="Safety & Momentum score">
    <span class="score-ring" style="--score:${clamp(token.score, 0, 100)}"><span class="score-num">${token.score}</span></span>
    ${esc(token.label)}
  </span>`;
}

function tokenCard(token, compact = false) {
  const up = Number(token.change24) >= 0;
  return `<button class="token-card ${token.trending ? 'is-trending' : ''}" data-token-id="${esc(token.id)}" aria-label="View ${esc(token.name)} details">
    <div class="flex items-center gap-2.5">
      ${avatarMarkup(token, compact)}
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5">
          <h3 class="truncate text-[12px] font-semibold text-white">${esc(token.name)}</h3>
          <span class="token-symbol">${esc(token.symbol)}</span>
          ${token.trending ? '<span class="trend-tag">🔥 hot</span>' : ''}
        </div>
        <p class="mcap-note mt-0.5 truncate">${compactUsd(token.marketCap)} mcap · #${esc(token.rank)}</p>
      </div>
      <div class="shrink-0 text-right">
        <p class="font-mono text-[11px] font-medium text-white">${fmtPrice(token.price)}</p>
        <p class="font-mono text-[9px] ${up ? 'pct-up' : 'pct-down'}">${pct(token.change24)}</p>
      </div>
    </div>
    <div class="mt-2 flex items-end justify-between gap-2">
      <div class="spark min-w-0 flex-1">${sparkline(token.sparkline, `token-${token.id}`, up ? '#34f2a6' : '#fb7185', 36)}</div>
      ${scoreBadge(token)}
    </div>
  </button>`;
}

function displayMoney(value) {
  return state.hideBalance ? '$••••' : money(value);
}

function getVetted(count = 3) {
  return [...market.tokens].sort((a, b) => b.score - a.score).slice(0, count);
}

function meter(label, value) {
  return `<div class="meter-row">
    <span>${esc(label)}</span>
    <div class="meter-track"><div class="meter-fill" style="width:${clamp(value, 0, 100)}%"></div></div>
    <em>${Math.round(value)}</em>
  </div>`;
}

/* ---------- Vault ---------- */
function renderVault() {
  const vaultBalance = $('#vault-balance');
  const vaultSol = $('#vault-sol');
  const toggle = $('#toggle-balance');
  if (!vaultBalance) return;

  vaultBalance.textContent = state.hideBalance ? '$••••••' : money(state.vaultUsd);
  vaultSol.textContent = state.hideBalance
    ? '≈ •••••• SOL'
    : `≈ ${(state.vaultUsd / Math.max(market.solPrice, 0.01)).toFixed(4)} SOL`;
  toggle.innerHTML = `<svg class="icon h-4 w-4"><use href="#i-${state.hideBalance ? 'eye-off' : 'eye'}"></use></svg>`;
  toggle.setAttribute('aria-label', state.hideBalance ? 'Show balance' : 'Hide balance');

  const vaultSpark = $('#vault-spark');
  if (vaultSpark) {
    vaultSpark.innerHTML = sparkline(synthesiseSpark(Math.max(state.vaultUsd, 1), 420, 12), 'vault', '#34f2a6', 48);
  }

  $$('#roundup-seg .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.roundup) === state.roundUp);
  });

  const autoLabel = $('#auto-label');
  const autoToggle = $('#auto-toggle');
  const engineState = $('#engine-state');
  const investBtn = $('#invest-btn');
  const investLabel = $('#invest-btn-label');

  if (autoLabel) {
    autoLabel.textContent = state.autoInvest ? 'ON' : 'OFF';
    autoLabel.classList.toggle('text-emerald-300', state.autoInvest);
    autoLabel.classList.toggle('text-white/35', !state.autoInvest);
  }
  if (autoToggle) {
    autoToggle.classList.toggle('is-on', state.autoInvest);
    autoToggle.setAttribute('aria-checked', String(state.autoInvest));
  }
  if (engineState) {
    engineState.textContent = state.autoInvest ? 'ON' : 'OFF';
    engineState.classList.toggle('is-off', !state.autoInvest);
  }
  if (investLabel) {
    investLabel.textContent = investBusy
      ? 'Executing micro-buys…'
      : state.autoInvest
        ? 'Trigger Round-Up Auto-Invest Now'
        : 'Auto-Invest is paused';
  }
  if (investBtn) investBtn.disabled = investBusy || !state.autoInvest;

  ['#daily-amount', '#invest-amount'].forEach((selector) => {
    const el = $(selector);
    if (el) el.textContent = money(state.roundUp);
  });

  const statInvested = $('#stat-invested');
  const statTokens = $('#stat-tokens');
  const statRuns = $('#stat-runs');
  if (statInvested) statInvested.textContent = displayMoney(state.stats.totalInvested || 0);
  if (statTokens) statTokens.textContent = String(state.holdings.length);
  if (statRuns) statRuns.textContent = String(state.stats.autoRuns || 0);

  const picks = $('#top-picks');
  if (picks) {
    const vetted = getVetted(3);
    picks.innerHTML = vetted.length
      ? vetted.map((token) => tokenCard(token, true)).join('')
      : `<div class="empty-state"><p class="text-[11px] text-white/45">Scanning long-tails…</p></div>`;
  }
}

/* ---------- Scanner ---------- */
function visibleTokens() {
  const query = String($('#token-search')?.value || '').trim().toLowerCase();
  return market.tokens.filter((token) => {
    if (scannerFilter === 'trending' && !token.trending) return false;
    if (scannerFilter === 'micro' && token.marketCap >= 100_000_000) return false;
    if (scannerFilter === 'momentum' && token.score < 70) return false;
    if (query && !`${token.name} ${token.symbol}`.toLowerCase().includes(query)) return false;
    return true;
  });
}

function renderScanner() {
  const list = $('#token-list');
  if (!list) return;

  const search = $('#token-search');
  const clear = $('#search-clear');
  if (clear) clear.classList.toggle('hidden', !search?.value);

  $$('#filters .filter-chip').forEach((chip) => {
    const active = chip.dataset.filter === scannerFilter;
    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-selected', String(active));
  });

  const tokens = visibleTokens();
  const count = $('#token-count');
  if (count) count.textContent = String(tokens.length);

  if (!tokens.length) {
    list.innerHTML = `<div class="empty-state">
      <span class="icon-tile"><svg class="icon h-4 w-4"><use href="#i-search"></use></svg></span>
      <p class="text-[12px] font-semibold text-white/70">No long-tails match</p>
      <p class="text-[10px] text-white/30">Try another search or clear the filters.</p>
      <button class="ghost-pill mt-1" data-filter="all">Clear filters</button>
    </div>`;
    return;
  }

  list.innerHTML = tokens.map((token) => tokenCard(token)).join('');
}

/* ---------- Portfolio ---------- */
function renderPortfolio() {
  const holdings = state.holdings
    .map((holding) => {
      const live = market.byId.get(holding.id);
      const price = Number(live?.price ?? holding.lastPrice ?? 0);
      const value = (Number(holding.units) || 0) * price;
      return {
        ...holding,
        image: live?.image || holding.image,
        price,
        value,
        pnl: value - (Number(holding.costUsd) || 0)
      };
    })
    .filter((holding) => holding.units > 0)
    .sort((a, b) => b.value - a.value);

  const total = holdings.reduce((sum, holding) => sum + holding.value, 0);
  const cost = holdings.reduce((sum, holding) => sum + (Number(holding.costUsd) || 0), 0);
  const pnl = total - cost;
  const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;

  const totalEl = $('#portfolio-total');
  const pnlEl = $('#portfolio-pnl');
  if (totalEl) totalEl.textContent = displayMoney(total);
  if (pnlEl) {
    pnlEl.className = 'mt-1.5 font-mono text-[11px]';
    pnlEl.innerHTML = `<span class="${pnl >= 0 ? 'pct-up' : 'pct-down'}">${state.hideBalance ? '$••••' : signedMoney(pnl)} (${pct(pnlPct)})</span> <span class="text-white/30">all-time</span>`;
  }

  const colors = ['#14f195', '#38bdf8', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf'];
  const restColor = '#64748b';
  const topHoldings = holdings.slice(0, 4);
  const restValue = holdings.slice(4).reduce((sum, holding) => sum + holding.value, 0);
  const donutHoldings = restValue > 0
    ? [...topHoldings, { symbol: 'Other', value: restValue, isRest: true }]
    : topHoldings;

  const donut = $('#portfolio-donut');
  if (donut) {
    if (total > 0) {
      let cursor = 0;
      const segments = donutHoldings.map((holding, index) => {
        const start = (cursor / total) * 100;
        cursor += holding.value;
        const end = (cursor / total) * 100;
        const color = holding.isRest ? restColor : colors[index % colors.length];
        return `${color} ${start.toFixed(2)}% ${end.toFixed(2)}%`;
      });
      donut.style.setProperty('--segments', `conic-gradient(${segments.join(', ')})`);
    } else {
      donut.style.setProperty('--segments', 'conic-gradient(rgba(255,255,255,.08) 0 100%)');
    }
  }

  const donutCount = $('#donut-count');
  if (donutCount) donutCount.textContent = String(holdings.length);

  const legend = $('#portfolio-legend');
  if (legend) {
    legend.innerHTML = donutHoldings.map((holding, index) => `
      <div class="legend-row">
        <span class="legend-dot" style="background:${holding.isRest ? restColor : colors[index % colors.length]}"></span>
        <b>${esc(holding.symbol)}</b>
        <em>${total > 0 ? ((holding.value / total) * 100).toFixed(1) : '0.0'}%</em>
      </div>
    `).join('') || '<p class="text-[9px] text-white/25">No positions yet</p>';
  }

  const investedEl = $('#portfolio-invested');
  const vaultEl = $('#portfolio-vault');
  if (investedEl) investedEl.textContent = displayMoney(state.stats.totalInvested || 0);
  if (vaultEl) vaultEl.textContent = displayMoney(state.vaultUsd);

  const holdingsCount = $('#holdings-count');
  if (holdingsCount) holdingsCount.textContent = `${holdings.length} asset${holdings.length === 1 ? '' : 's'}`;

  const list = $('#holdings-list');
  if (list) {
    list.innerHTML = holdings.length
      ? holdings.map((holding) => {
        const allocation = total > 0 ? (holding.value / total) * 100 : 0;
        return `<div class="holding-row">
          <div class="flex items-center gap-2.5">
            ${avatarMarkup({ ...holding, image: holding.image }, true)}
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline gap-1.5">
                <p class="truncate text-[11.5px] font-semibold text-white">${esc(holding.name)}</p>
                <span class="token-symbol">${esc(holding.symbol)}</span>
              </div>
              <p class="mcap-note mt-0.5">${fmtUnits(holding.units)} ${esc(holding.symbol)} · avg ${fmtPrice((holding.costUsd || 0) / Math.max(holding.units, 1e-9))}</p>
            </div>
            <div class="shrink-0 text-right">
              <p class="font-mono text-[11px] text-white">${displayMoney(holding.value)}</p>
              <p class="font-mono text-[8.5px] ${holding.pnl >= 0 ? 'pct-up' : 'pct-down'}">${state.hideBalance ? '$••••' : signedMoney(holding.pnl)}</p>
            </div>
          </div>
          <div class="mt-2 flex items-center gap-2">
            <div class="bar-track flex-1"><div class="bar-fill" style="width:${allocation.toFixed(1)}%"></div></div>
            <span class="font-mono text-[8px] text-white/30">${allocation.toFixed(1)}%</span>
          </div>
        </div>`;
      }).join('')
      : `<div class="empty-state">
          <span class="icon-tile"><svg class="icon h-4 w-4"><use href="#i-pie"></use></svg></span>
          <p class="text-[12px] font-semibold text-white/70">No holdings yet</p>
          <p class="text-[10px] leading-relaxed text-white/30">Simulate a Solana transaction or trigger Round-Up Auto-Invest to open your first micro-positions.</p>
          <button class="btn-primary mt-1 px-4" data-nav="vault"><svg class="icon h-3.5 w-3.5"><use href="#i-bolt"></use></svg>Open the vault</button>
        </div>`;
  }

  const nextRun = $('#next-run');
  const autoPill = $('#portfolio-auto-pill');
  if (nextRun) nextRun.textContent = `Daily at 9:00 AM · ${money(state.roundUp)}`;
  if (autoPill) {
    autoPill.textContent = state.autoInvest ? 'ON' : 'OFF';
    autoPill.classList.toggle('is-off', !state.autoInvest);
  }
}

/* ---------- Activity ---------- */
function renderActivity() {
  const list = $('#tx-list');
  if (!list) return;

  const txs = [...state.txs].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const totalEl = $('#activity-total');
  const runsEl = $('#activity-runs');
  const roundUpsEl = $('#activity-roundups');
  const countEl = $('#tx-count');
  if (totalEl) totalEl.textContent = displayMoney(state.stats.totalInvested || 0);
  if (runsEl) runsEl.textContent = String(state.stats.autoRuns || 0);
  if (roundUpsEl) roundUpsEl.textContent = String(state.stats.roundUps || 0);
  if (countEl) countEl.textContent = `${txs.length} record${txs.length === 1 ? '' : 's'}`;

  if (!txs.length) {
    list.innerHTML = `<div class="empty-state">
      <span class="icon-tile"><svg class="icon h-4 w-4"><use href="#i-activity"></use></svg></span>
      <p class="text-[12px] font-semibold text-white/70">No transactions yet</p>
      <p class="text-[10px] text-white/30">Your simulated Solana micro-buys will appear here.</p>
    </div>`;
    return;
  }

  const groups = new Map();
  txs.forEach((tx) => {
    const label = dayLabel(tx.ts);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(tx);
  });

  list.innerHTML = Array.from(groups.entries()).map(([label, items]) => `
    <div>
      <p class="tx-group-label">${esc(label)}</p>
      <div class="space-y-1.5">
        ${items.map((tx) => {
          const isRoundUp = tx.type === 'round-up';
          const isPayment = tx.type === 'payment';
          const isInvest = tx.type === 'auto-invest' || isRoundUp;
          const isTopUp = tx.type === 'topup';
          const title = isRoundUp
            ? `Round-Up · ${tx.sourceLabel || 'Solana transaction'}`
            : isPayment
              ? `Paid Exact · ${tx.sourceLabel || 'Solana transaction'}`
              : tx.type === 'auto-invest'
                ? 'Round-Up Auto-Invest'
                : 'Vault top-up';
          const amount = isInvest
            ? `-${money(tx.amount)}`
            : isTopUp
              ? `+${money(tx.amount)}`
              : money(tx.paymentAmount ?? tx.amount ?? 0);
          const subtitle = isRoundUp
            ? `${money(tx.paymentAmount ?? 0)} → ${money(tx.roundedTotal ?? 0)} · ${tx.consent === 'auto' ? 'auto-approved' : 'approved'} · ${timeAgo(tx.ts)}`
            : isPayment
              ? `No round-up · ${timeAgo(tx.ts)}`
              : tx.type === 'auto-invest'
                ? `${(tx.splits || []).length} long-tails · ${timeAgo(tx.ts)}`
                : `Demo funds · ${timeAgo(tx.ts)}`;
          const status = isPayment ? 'No round-up' : isRoundUp && tx.consent === 'auto' ? 'Auto-rounded' : 'Confirmed';
          const icon = isPayment ? 'wallet' : isTopUp ? 'plus' : isRoundUp ? 'sparkles' : 'bolt';
          return `<div class="tx-row">
            <div class="tx-icon ${isTopUp ? 'is-topup' : isPayment ? 'is-payment' : ''}">
              <svg class="icon h-4 w-4"><use href="#i-${icon}"></use></svg>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <p class="truncate text-[11px] font-semibold text-white">${esc(title)}</p>
                <p class="shrink-0 font-mono text-[10px] ${isTopUp ? 'text-emerald-300' : isPayment ? 'text-white/55' : 'text-white/80'}">${amount}</p>
              </div>
              <div class="mt-0.5 flex items-center justify-between gap-2">
                <p class="truncate text-[8.5px] text-white/30">${esc(subtitle)}</p>
                <span class="tx-status ${isPayment ? 'is-muted' : ''}"><svg class="icon h-2 w-2"><use href="#i-check"></use></svg>${status}</span>
              </div>
              <button class="tx-sig" data-copy="${esc(tx.signature)}" title="Copy transaction signature">
                <span class="truncate">${esc(shortAddr(tx.signature))}</span>
                <svg class="icon h-2.5 w-2.5 shrink-0"><use href="#i-copy"></use></svg>
              </button>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>
  `).join('');
}

/* ---------- Wallet & source ---------- */
function detectProviders() {
  const phantom = Boolean(window.phantom?.solana?.isPhantom || window.solana?.isPhantom);
  const solflare = Boolean(window.solflare);
  return { phantom, solflare };
}

function renderWallet() {
  const connected = Boolean(state.wallet?.address);
  const chip = $('#wallet-chip');
  const label = $('#wallet-chip-label');
  if (chip) chip.classList.toggle('is-connected', connected);
  if (label) label.textContent = connected ? shortAddr(state.wallet.address) : 'Connect';

  const connectedBox = $('#wallet-connected');
  if (connectedBox) connectedBox.classList.toggle('hidden', !connected);
  if (connected) {
    const providerName = state.wallet.provider === 'phantom'
      ? 'Phantom'
      : state.wallet.provider === 'solflare'
        ? 'Solflare'
        : 'Demo Seeker Wallet';
    const providerEl = $('#connected-provider');
    const addressEl = $('#connected-address');
    if (providerEl) providerEl.textContent = providerName;
    if (addressEl) addressEl.textContent = state.wallet.address;
  }

  const providers = detectProviders();
  const phantomStatus = $('#phantom-status');
  const solflareStatus = $('#solflare-status');
  if (phantomStatus) {
    phantomStatus.textContent = providers.phantom ? 'Detected' : 'Not installed';
    phantomStatus.classList.toggle('is-missing', !providers.phantom);
  }
  if (solflareStatus) {
    solflareStatus.textContent = providers.solflare ? 'Detected' : 'Not installed';
    solflareStatus.classList.toggle('is-missing', !providers.solflare);
  }
}

function renderSource() {
  const pill = $('#source-pill');
  const updated = $('#market-updated');
  if (pill) {
    pill.classList.remove('is-demo', 'is-loading');
    if (market.loading) {
      pill.classList.add('is-loading');
      pill.innerHTML = '<span class="live-dot"></span> Syncing…';
    } else if (market.source === 'live') {
      pill.innerHTML = `<span class="live-dot"></span> Live · CoinGecko${market.channel === 'vercel' ? ' API' : ''}`;
    } else {
      pill.classList.add('is-demo');
      pill.innerHTML = '<span class="live-dot"></span> Demo data';
    }
  }
  if (updated) updated.textContent = market.updatedAt ? `Updated ${timeAgo(market.updatedAt)}` : 'CoinGecko';
}

function renderAll() {
  renderVault();
  renderSimulator();
  renderConsentSettings();
  renderScanner();
  renderPortfolio();
  renderActivity();
  renderWallet();
  renderSource();
}

/* ---------- Navigation & sheets ---------- */
function navigate(tab, { push = true } = {}) {
  const target = VIEWS.includes(tab) ? tab : 'vault';
  $$('.view').forEach((view) => view.classList.toggle('is-active', view.dataset.view === target));
  $$('.nav-btn').forEach((button) => {
    const active = button.dataset.tab === target;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });
  const main = $('#main');
  if (main) main.scrollTop = 0;
  if (push) {
    const hash = `#${target}`;
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
  }
}

function openSheet(name) {
  closeSheets(true);
  const root = document.getElementById(`sheet-${name}`);
  if (!root) return;
  root.classList.remove('hidden');
  // Force a frame so the transform transition plays from the closed state.
  void root.offsetWidth;
  root.classList.add('is-open');
  const focusable = root.querySelector('button, [href], input');
  if (focusable) focusable.focus({ preventScroll: true });
}

function closeSheets(immediate = false) {
  $$('.sheet-root').forEach((root) => {
    if (root.classList.contains('hidden')) return;
    root.classList.remove('is-open');
    if (immediate) {
      root.classList.add('hidden');
      return;
    }
    window.setTimeout(() => {
      if (!root.classList.contains('is-open')) root.classList.add('hidden');
    }, 320);
  });
}

/* ---------- Toast & clipboard ---------- */
function showToast(message, tone = 'success') {
  const container = $('#toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${tone === 'warn' ? 'is-warn' : tone === 'error' ? 'is-error' : ''}`;
  const icon = tone === 'success' ? 'i-check' : 'i-info';
  toast.innerHTML = `<svg class="icon h-3.5 w-3.5"><use href="#${icon}"></use></svg><span>${esc(message)}</span>`;
  container.appendChild(toast);
  window.requestAnimationFrame(() => toast.classList.add('show'));
  window.setTimeout(() => {
    toast.classList.remove('show');
    window.setTimeout(() => toast.remove(), 300);
  }, 3300);
}

async function copyText(text) {
  const value = String(text || '');
  if (!value) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
    } else {
      throw new Error('Clipboard API unavailable');
    }
    showToast('Copied to clipboard');
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      showToast('Copied to clipboard');
    } catch {
      showToast('Copy is not available in this browser.', 'warn');
    }
  }
}

/* ---------- Vault actions ---------- */
function setRoundUp(value) {
  state.roundUp = [0.5, 1, 2].includes(Number(value)) ? Number(value) : 1;
  saveState();
  renderVault();
  renderPortfolio();
  showToast(`Daily round-up set to ${money(state.roundUp)}`);
}

function toggleAutoInvest() {
  state.autoInvest = !state.autoInvest;
  saveState();
  renderVault();
  renderPortfolio();
  showToast(
    state.autoInvest ? 'Auto-Invest is ON — spare change on autopilot.' : 'Auto-Invest paused. Your spare change will stay in the Micro-Vault.',
    state.autoInvest ? 'success' : 'warn'
  );
}

function toggleBalance() {
  state.hideBalance = !state.hideBalance;
  saveState();
  renderVault();
  renderPortfolio();
  renderActivity();
}

function topUp() {
  state.vaultUsd = round2((Number(state.vaultUsd) || 0) + 5);
  state.txs.unshift({
    id: `topup_${Date.now()}`,
    type: 'topup',
    amount: 5,
    ts: Date.now(),
    status: 'confirmed',
    network: 'Solana devnet (simulated)',
    signature: randomB58(88)
  });
  saveState();
  renderAll();
  showToast('$5.00 demo USDC added to your vault');
}

/* ---------- Universal Solana transaction round-up ---------- */
const SIM_PRESETS = {
  coffee: { label: 'Solana Pay Coffee', amount: 4.6, rule: 5 },
  swap: { label: 'DEX Token Swap', amount: 19.55, rule: 5 },
  checkout: { label: 'Store / NFT Checkout', amount: 85, rule: 5 }
};

function calculateRoundUp(amount, rule) {
  const payment = Math.max(0, round2(Number(amount) || 0));
  const step = [1, 5, 10].includes(Number(rule)) ? Number(rule) : 5;
  const rounded = round2(Math.ceil((payment + 1e-9) / step) * step);
  return { amount: payment, rule: step, rounded, spare: round2(rounded - payment) };
}

function currentSimRoundUp() {
  return calculateRoundUp(state.simAmount, state.roundRule);
}

function simSourceLabel() {
  return SIM_PRESETS[state.simPreset]?.label || 'Custom Solana Transaction';
}

// Smart Consent Threshold: frictionless at <= $0.50, always opt-in above $1.00.
function requiresRoundUpConsent(spare) {
  if (spare <= 0.5) return false;
  if (spare > 1) return true;
  if (state.askAbove50) return true;
  return spare > state.autoApproveLimit;
}

function renderSimulator() {
  const root = $('#sim-presets');
  if (!root) return;
  const calc = currentSimRoundUp();

  $$('[data-sim-preset]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.simPreset === state.simPreset);
  });
  $$('[data-sim-rule]').forEach((button) => {
    button.classList.toggle('is-active', Number(button.dataset.simRule) === state.roundRule);
  });

  const input = $('#sim-custom');
  if (input && document.activeElement !== input) input.value = calc.amount.toFixed(2);

  const payment = $('#sim-payment');
  const rounded = $('#sim-rounded');
  const spare = $('#sim-spare');
  const buttonAmount = $('#sim-btn-amount');
  if (payment) payment.textContent = money(calc.amount);
  if (rounded) rounded.textContent = money(calc.rounded);
  if (spare) spare.textContent = `+${money(calc.spare)}`;
  if (buttonAmount) buttonAmount.textContent = `+${money(calc.spare)}`;

  const note = $('#sim-consent-note');
  if (note) {
    if (calc.spare <= 0) {
      note.textContent = 'Already an exact amount — choose a custom amount to create spare change.';
    } else if (!requiresRoundUpConsent(calc.spare)) {
      note.textContent = `Auto-approved: +${money(calc.spare)} invests instantly with a toast, no popup.`;
    } else {
      note.textContent = `Opt-In: you'll be asked before +${money(calc.spare)} is deducted. Never forced.`;
    }
  }
}

function setSimPreset(key) {
  const preset = SIM_PRESETS[key];
  if (!preset) return;
  state.simPreset = key;
  state.simAmount = preset.amount;
  state.roundRule = preset.rule;
  saveState();
  renderSimulator();
}

function setSimRule(rule) {
  if (![1, 5, 10].includes(Number(rule))) return;
  state.roundRule = Number(rule);
  saveState();
  renderSimulator();
}

function updateSimAmount(value) {
  const amount = Number(value);
  state.simAmount = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  state.simPreset = 'custom';
  saveState();
  renderSimulator();
}

function simulateTransaction() {
  const calc = currentSimRoundUp();
  if (calc.amount <= 0) {
    showToast('Enter a valid Solana transaction amount first.', 'warn');
    return;
  }
  if (calc.spare <= 0) {
    showToast(`${money(calc.amount)} is already an exact amount — no spare change to round up.`);
    return;
  }

  const meta = { ...calc, sourceLabel: simSourceLabel() };
  if (requiresRoundUpConsent(calc.spare)) {
    pendingRoundUp = meta;
    openConsent(meta);
    return;
  }
  completeRoundUp(meta, 'auto');
}

function openConsent(meta) {
  const content = $('#consent-content');
  if (!content) return;
  content.innerHTML = `
    <div class="text-center">
      <div class="consent-shield"><svg class="icon h-6 w-6"><use href="#i-shield"></use></svg></div>
      <p class="mt-3 text-[9px] font-semibold uppercase tracking-[0.16em] text-emerald-300/70">Optional Round-Up · Smart Consent</p>
      <h2 id="consent-title" class="mt-2 font-display text-[19px] font-semibold leading-snug text-white">Round up +${money(meta.spare)} spare change from this ${money(meta.amount)} transaction?</h2>
      <p class="mt-2 text-[11px] leading-relaxed text-white/40">${esc(meta.sourceLabel)} · rounded to ${money(meta.rounded)}. You stay in control — larger round-ups are never forced.</p>
    </div>
    <div class="consent-summary mt-4">
      <div><span>Original payment</span><b>${money(meta.amount)}</b></div>
      <div><span>Rounded total</span><b>${money(meta.rounded)}</b></div>
      <div><span>Spare change to auto-invest</span><b class="text-emerald-300">+${money(meta.spare)}</b></div>
    </div>
    <div class="mt-4 space-y-2">
      <button id="consent-confirm" class="btn-primary w-full">
        <svg class="icon h-4 w-4"><use href="#i-check"></use></svg>
        Confirm &amp; Auto-Invest +${money(meta.spare)}
      </button>
      <button id="consent-decline" class="consent-decline w-full">No Thanks, Pay Exact ${money(meta.amount)}</button>
    </div>
    <p class="mt-3 text-center text-[9px] text-white/30">Declining pays only the exact ${money(meta.amount)} — no spare change leaves your Micro-Vault.</p>
  `;
  openSheet('consent');
}

function completeRoundUp(meta, consent) {
  if (!state.autoInvest) {
    closeSheets();
    showToast('Round-Up Auto-Invest is paused. Turn it on to invest spare change.', 'warn');
    return;
  }
  if (state.vaultUsd < meta.spare) {
    closeSheets();
    showToast(`Micro-Vault needs ${money(meta.spare)}. Add demo USDC first.`, 'warn');
    return;
  }

  const tx = settleInvestment(meta.spare, {
    type: 'round-up',
    consent,
    sourceLabel: meta.sourceLabel,
    paymentAmount: meta.amount,
    roundedTotal: meta.rounded,
    roundRule: meta.rule
  });
  pendingRoundUp = null;
  closeSheets();
  if (!tx) {
    showToast('Not enough vetted long-tails yet. Refresh the scanner.', 'warn');
    return;
  }
  renderAll();

  if (consent === 'auto') {
    // Frictionless path: NO modal, just a subtle toast.
    showToast(`Auto-rounded +${money(meta.spare)} spare change to Micro-Vault.`);
  } else {
    openReceipt(tx);
    showToast(`Round-up +${money(meta.spare)} auto-invested.`);
  }
}

function confirmRoundUp() {
  if (!pendingRoundUp) return;
  completeRoundUp(pendingRoundUp, 'confirmed');
}

function declineRoundUp() {
  if (!pendingRoundUp) {
    closeSheets();
    return;
  }
  const meta = pendingRoundUp;
  pendingRoundUp = null;
  closeSheets();

  state.txs.unshift({
    id: `payment_${Date.now()}`,
    type: 'payment',
    amount: 0,
    paymentAmount: meta.amount,
    roundedTotal: meta.rounded,
    sourceLabel: meta.sourceLabel,
    consent: 'declined',
    ts: Date.now(),
    status: 'declined',
    network: 'Solana devnet (simulated)',
    signature: randomB58(88)
  });
  state.stats.declined = (Number(state.stats.declined) || 0) + 1;
  saveState();
  renderAll();
  showToast(`Paid exact ${money(meta.amount)} — no round-up added.`);
}

function setAutoApproveLimit(value) {
  if (![0.5, 1].includes(Number(value))) return;
  state.autoApproveLimit = Number(value);
  saveState();
  renderConsentSettings();
  renderSimulator();
}

function toggleAskAbove50() {
  state.askAbove50 = !state.askAbove50;
  saveState();
  renderConsentSettings();
  renderSimulator();
}

function renderConsentSettings() {
  $$('[data-auto-limit]').forEach((button) => {
    button.classList.toggle('is-active', Number(button.dataset.autoLimit) === state.autoApproveLimit);
  });
  const toggle = $('#ask50-toggle');
  if (toggle) {
    toggle.classList.toggle('is-on', state.askAbove50);
    toggle.setAttribute('aria-checked', String(state.askAbove50));
  }
}

/* ---------- Micro-invest engine ---------- */
// Shared settlement path for the daily engine AND universal transaction round-ups.
// Every round-up is score-weighted across the top 3 vetted Solana long-tails.
function settleInvestment(amount, details = {}) {
  const vetted = getVetted(3);
  if (vetted.length < 3 || amount <= 0 || state.vaultUsd < amount) return null;

  const totalScore = vetted.reduce((sum, token) => sum + token.score, 0) || 1;
  let remaining = amount;
  const splits = vetted.map((token, index) => {
    const raw = amount * (token.score / totalScore);
    const allocation = index === vetted.length - 1 ? remaining : Math.min(round2(raw), remaining);
    remaining = round2(remaining - allocation);
    return {
      id: token.id,
      symbol: token.symbol,
      name: token.name,
      amountUsd: allocation,
      units: allocation / Math.max(token.price, 1e-9),
      price: token.price,
      score: token.score,
      image: token.image || ''
    };
  });

  splits.forEach((split) => {
    const existing = state.holdings.find((holding) => holding.id === split.id);
    if (existing) {
      existing.units = (Number(existing.units) || 0) + split.units;
      existing.costUsd = round2((Number(existing.costUsd) || 0) + split.amountUsd);
      existing.lastPrice = split.price;
      existing.name = split.name;
      existing.symbol = split.symbol;
      if (split.image) existing.image = split.image;
    } else {
      state.holdings.push({
        id: split.id,
        symbol: split.symbol,
        name: split.name,
        units: split.units,
        costUsd: split.amountUsd,
        lastPrice: split.price,
        image: split.image
      });
    }
  });

  const type = details.type || 'auto-invest';
  state.vaultUsd = round2(state.vaultUsd - amount);
  state.stats.autoRuns = (Number(state.stats.autoRuns) || 0) + 1;
  state.stats.totalInvested = round2((Number(state.stats.totalInvested) || 0) + amount);
  if (type === 'round-up') {
    state.stats.roundUps = (Number(state.stats.roundUps) || 0) + 1;
    if (details.consent === 'auto') state.stats.autoApproved = (Number(state.stats.autoApproved) || 0) + 1;
  }

  const tx = {
    id: `tx_${Date.now()}`,
    type,
    amount,
    ts: Date.now(),
    status: 'confirmed',
    network: 'Solana devnet (simulated)',
    signature: randomB58(88),
    sourceLabel: details.sourceLabel || '',
    paymentAmount: Number.isFinite(details.paymentAmount) ? details.paymentAmount : null,
    roundedTotal: Number.isFinite(details.roundedTotal) ? details.roundedTotal : null,
    roundRule: details.roundRule || null,
    consent: details.consent || 'auto',
    splits
  };
  state.txs.unshift(tx);
  saveState();
  return tx;
}

async function runAutoInvest() {
  if (investBusy) return;

  if (!state.autoInvest) {
    showToast('Auto-Invest is paused. Turn it on to trigger a round-up buy.', 'warn');
    return;
  }

  const amount = round2(state.roundUp);
  if (state.vaultUsd < amount) {
    showToast(`Micro-Vault needs ${money(amount)}. Add demo funds first.`, 'warn');
    return;
  }

  const vetted = getVetted(3);
  if (vetted.length < 3) {
    showToast('Not enough vetted long-tails yet. Refresh the scanner.', 'warn');
    return;
  }

  investBusy = true;
  const button = $('#invest-btn');
  const status = $('#invest-status');
  if (button) button.disabled = true;
  if (status) {
    status.classList.remove('hidden');
    status.textContent = 'Scanning CoinGecko long-tails…';
  }

  const steps = [
    'Scanning CoinGecko long-tails…',
    'Scoring safety & momentum…',
    `Splitting ${money(amount)} across 3 tokens…`,
    'Confirming on Solana (simulated)…'
  ];
  for (const step of steps) {
    if (status) status.textContent = step;
    await sleep(380);
  }

  const tx = settleInvestment(amount, { type: 'auto-invest', consent: 'auto' });

  investBusy = false;
  if (button) button.disabled = false;
  if (status) {
    status.classList.add('hidden');
    status.textContent = '';
  }
  if (!tx) {
    showToast('Unable to complete the micro-invest. Refresh and try again.', 'warn');
    return;
  }
  renderAll();
  openReceipt(tx);
  showToast('Round-up auto-invested across 3 long-tails 🎉');
}

function openReceipt(tx) {
  const content = $('#receipt-content');
  if (!content) return;
  const rows = (tx.splits || []).map((split) => {
    const live = market.byId.get(split.id);
    return `<div class="receipt-row">
      ${avatarMarkup({ ...live, symbol: split.symbol, image: live?.image || split.image }, true)}
      <div class="min-w-0 flex-1">
        <p class="text-[11px] font-semibold text-white">${esc(split.name)} <span class="token-symbol">${esc(split.symbol)}</span></p>
        <p class="mcap-note mt-0.5">${fmtUnits(split.units)} ${esc(split.symbol)} @ ${fmtPrice(split.price)}</p>
      </div>
      <div class="shrink-0 text-right">
        <p class="font-mono text-[11px] text-emerald-300">${money(split.amountUsd)}</p>
        <p class="font-mono text-[7.5px] text-white/30">score ${split.score}</p>
      </div>
    </div>`;
  }).join('');

  const isRoundUp = tx.type === 'round-up';
  const context = isRoundUp && tx.paymentAmount !== null
    ? `<div class="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-left">
        <div class="min-w-0">
          <p class="truncate text-[10px] font-semibold text-white/70">${esc(tx.sourceLabel || 'Solana transaction')}</p>
          <p class="mt-0.5 font-mono text-[8.5px] text-white/35">${money(tx.paymentAmount)} → ${money(tx.roundedTotal)}</p>
        </div>
        <span class="mini-pill shrink-0">${tx.consent === 'auto' ? 'Auto-approved' : 'You approved'}</span>
      </div>`
    : '';

  content.innerHTML = `
    <div class="text-center">
      <div class="receipt-check"><svg class="icon h-7 w-7"><use href="#i-check"></use></svg></div>
      <h2 id="receipt-title" class="mt-3 font-display text-[20px] font-semibold text-white">Round-up invested!</h2>
      <p class="mt-1 text-[11px] text-white/40">${money(tx.amount)} ${isRoundUp ? 'spare change ' : ''}split across ${(tx.splits || []).length} vetted long-tails</p>
    </div>
    ${context}
    <div class="mt-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3">${rows}</div>
    <div class="mt-3 flex items-center justify-between rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-3 py-2.5">
      <span class="text-[10px] text-white/50">Total invested</span>
      <span class="font-mono text-[13px] font-medium text-emerald-300">${money(tx.amount)}</span>
    </div>
    <div class="receipt-meta">Tx: ${esc(tx.signature)}<br/>${esc(tx.network || 'Solana devnet (simulated)')} · Confirmed just now</div>
    <div class="mt-3 grid grid-cols-2 gap-2">
      <button class="ghost-pill justify-center py-2.5" data-close-sheet>Done</button>
      <button class="btn-primary !py-2.5" data-nav="portfolio">View portfolio</button>
    </div>
  `;
  openSheet('receipt');
}

function openTokenDetail(tokenId) {
  const token = market.byId.get(tokenId) || MOCK_TOKENS.find((item) => item.id === tokenId);
  if (!token) return;
  const detail = $('#token-detail');
  if (!detail) return;
  const up = Number(token.change24) >= 0;

  detail.innerHTML = `
    <div class="flex items-start justify-between gap-3">
      <div class="flex min-w-0 items-center gap-3">
        ${avatarMarkup(token)}
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <h2 id="token-sheet-title" class="truncate font-display text-[18px] font-semibold text-white">${esc(token.name)}</h2>
            <span class="token-symbol">${esc(token.symbol)}</span>
          </div>
          <div class="mt-1 flex flex-wrap items-center gap-1.5">
            ${scoreBadge(token)}
            ${token.trending ? '<span class="trend-tag">🔥 trending</span>' : ''}
          </div>
        </div>
      </div>
      <button class="icon-btn shrink-0" data-close-sheet aria-label="Close token details">
        <svg class="icon h-4 w-4"><use href="#i-x"></use></svg>
      </button>
    </div>

    <div class="mt-4 flex items-end justify-between">
      <div>
        <p class="font-display text-[26px] font-semibold leading-none text-white">${fmtPrice(token.price)}</p>
        <p class="mt-1 font-mono text-[10px] ${up ? 'pct-up' : 'pct-down'}">${pct(token.change24)} 24h · ${pct(token.change7)} 7d</p>
      </div>
      <span class="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[8px] font-semibold text-white/50">#${esc(token.rank)} rank</span>
    </div>

    <div class="spark mt-3 h-16">${sparkline(token.sparkline, `detail-${token.id}`, up ? '#34f2a6' : '#fb7185', 64)}</div>

    <div class="mt-3 grid grid-cols-3 gap-1.5">
      <div class="detail-stat"><p>Market cap</p><span>${compactUsd(token.marketCap)}</span></div>
      <div class="detail-stat"><p>24h volume</p><span>${compactUsd(token.volume)}</span></div>
      <div class="detail-stat"><p>Volatility</p><span>${Number(token.volatility || 0).toFixed(2)}%</span></div>
    </div>

    <div class="card mt-3 p-3">
      <div class="flex items-center justify-between">
        <p class="text-[10px] font-semibold text-white/70">Safety &amp; Momentum breakdown</p>
        <span class="font-mono text-[10px] text-emerald-300">${token.score}/100</span>
      </div>
      <div class="mt-2.5 space-y-2">
        ${meter('Momentum', token.momentum)}
        ${meter('Safety', token.safety)}
        ${meter('Liquidity', token.liquidity)}
      </div>
    </div>

    <button class="btn-primary mt-3 w-full" data-invest-now>
      <svg class="icon h-4 w-4"><use href="#i-bolt"></use></svg>
      <span>Auto-invest ${money(state.roundUp)} across top 3</span>
      <span class="btn-amount">${money(state.roundUp)}</span>
    </button>
    <p class="mt-2 text-center text-[8.5px] leading-relaxed text-white/25">Simulated micro-buy · Safety &amp; Momentum is a hackathon heuristic, not financial advice.</p>
  `;

  detail.querySelector('[data-invest-now]')?.addEventListener('click', () => {
    closeSheets();
    runAutoInvest();
  });
  openSheet('token');
}

/* ---------- Wallet ---------- */
async function connectWallet(kind) {
  try {
    if (kind === 'phantom') {
      const provider = window.phantom?.solana?.isPhantom
        ? window.phantom.solana
        : window.solana?.isPhantom
          ? window.solana
          : null;
      if (!provider) {
        showToast('Phantom not detected. Use Demo Seeker Wallet to test instantly.', 'warn');
        return;
      }
      const response = await provider.connect();
      const address = (response?.publicKey || provider.publicKey)?.toString?.();
      if (!address) throw new Error('No public key returned');
      state.wallet = { provider: 'phantom', address, connectedAt: Date.now() };
    } else if (kind === 'solflare') {
      const provider = window.solflare;
      if (!provider) {
        showToast('Solflare not detected. Use Demo Seeker Wallet to test instantly.', 'warn');
        return;
      }
      const response = typeof provider.connect === 'function' ? await provider.connect() : null;
      const address = (response?.publicKey || provider.publicKey)?.toString?.();
      if (!address) throw new Error('No public key returned');
      state.wallet = { provider: 'solflare', address, connectedAt: Date.now() };
    } else {
      state.wallet = { provider: 'demo', address: `SeeK${randomB58(40)}`, connectedAt: Date.now() };
    }

    saveState();
    renderWallet();
    closeSheets();
    showToast(kind === 'demo' ? 'Demo Seeker Wallet connected' : `${kind[0].toUpperCase() + kind.slice(1)} connected`);
  } catch {
    showToast('Wallet connection was cancelled.', 'warn');
  }
}

function disconnectWallet() {
  const provider = state.wallet?.provider;
  state.wallet = null;
  saveState();
  renderWallet();
  closeSheets();
  try {
    if (provider === 'phantom') {
      (window.phantom?.solana || window.solana)?.disconnect?.();
    } else if (provider === 'solflare') {
      window.solflare?.disconnect?.();
    }
  } catch {
    /* ignore provider disconnect errors */
  }
  showToast('Wallet disconnected');
}

/* ---------- Demo reset ---------- */
function resetDemo() {
  if (!window.confirm('Reset SeekerTail demo data? This clears your simulated vault, holdings and activity.')) return;
  state = createDefaultState();
  saveState();
  renderAll();
  navigate('vault');
  closeSheets();
  showToast('Demo data reset');
}

/* ---------- PWA ---------- */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(window.location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const button = $('#install-btn');
    if (button) {
      button.classList.remove('hidden');
      button.classList.add('flex');
    }
  });
}

async function installApp() {
  if (!deferredInstallPrompt) {
    showToast('Use your browser menu → Add to Home Screen.', 'warn');
    return;
  }
  deferredInstallPrompt.prompt();
  try {
    await deferredInstallPrompt.userChoice;
  } catch {
    /* ignore */
  }
  deferredInstallPrompt = null;
  const button = $('#install-btn');
  if (button) {
    button.classList.add('hidden');
    button.classList.remove('flex');
  }
}

/* ---------- Events ---------- */
function handleDocumentClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const nav = target.closest('[data-nav]');
  if (nav) {
    closeSheets();
    navigate(nav.dataset.nav);
    return;
  }

  const tabButton = target.closest('[data-tab]');
  if (tabButton) {
    closeSheets();
    navigate(tabButton.dataset.tab);
    return;
  }

  const token = target.closest('[data-token-id]');
  if (token) {
    openTokenDetail(token.dataset.tokenId);
    return;
  }

  const close = target.closest('[data-close-sheet]');
  if (close) {
    closeSheets();
    return;
  }

  const wallet = target.closest('[data-wallet]');
  if (wallet) {
    connectWallet(wallet.dataset.wallet);
    return;
  }

  const copy = target.closest('[data-copy]');
  if (copy) {
    copyText(copy.dataset.copy);
    return;
  }

  const copyAddress = target.closest('[data-copy-address]');
  if (copyAddress) {
    copyText(state.wallet?.address || '');
    return;
  }

  const roundup = target.closest('[data-roundup]');
  if (roundup) {
    setRoundUp(Number(roundup.dataset.roundup));
    return;
  }

  const simPreset = target.closest('[data-sim-preset]');
  if (simPreset) {
    setSimPreset(simPreset.dataset.simPreset);
    return;
  }

  const simRule = target.closest('[data-sim-rule]');
  if (simRule) {
    setSimRule(Number(simRule.dataset.simRule));
    return;
  }

  const autoLimit = target.closest('[data-auto-limit]');
  if (autoLimit) {
    setAutoApproveLimit(Number(autoLimit.dataset.autoLimit));
    return;
  }

  if (target.closest('#consent-confirm')) {
    confirmRoundUp();
    return;
  }

  if (target.closest('#consent-decline')) {
    declineRoundUp();
    return;
  }

  const filter = target.closest('[data-filter]');
  if (filter) {
    scannerFilter = filter.dataset.filter || 'all';
    renderScanner();
  }
}

function bindEvents() {
  $('#wallet-chip')?.addEventListener('click', () => {
    renderWallet();
    openSheet('wallet');
  });
  $('#auto-toggle')?.addEventListener('click', toggleAutoInvest);
  $('#invest-btn')?.addEventListener('click', runAutoInvest);
  $('#simulate-btn')?.addEventListener('click', simulateTransaction);
  $('#sim-custom')?.addEventListener('input', (event) => updateSimAmount(event.target.value));
  $('#consent-settings-btn')?.addEventListener('click', () => {
    renderConsentSettings();
    openSheet('settings');
  });
  $('#ask50-toggle')?.addEventListener('click', toggleAskAbove50);
  $('#topup-btn')?.addEventListener('click', topUp);
  $('#toggle-balance')?.addEventListener('click', toggleBalance);
  $('#refresh-market')?.addEventListener('click', () => loadMarket({ manual: true }));
  $('#reset-btn')?.addEventListener('click', resetDemo);
  $('#disconnect-btn')?.addEventListener('click', disconnectWallet);
  $('#install-btn')?.addEventListener('click', installApp);

  const search = $('#token-search');
  search?.addEventListener('input', () => {
    const clear = $('#search-clear');
    if (clear) clear.classList.toggle('hidden', !search.value);
    renderScanner();
  });
  $('#search-clear')?.addEventListener('click', () => {
    if (search) {
      search.value = '';
      search.focus();
    }
    $('#search-clear')?.classList.add('hidden');
    renderScanner();
  });

  window.addEventListener('hashchange', () => {
    navigate(window.location.hash.slice(1) || 'vault', { push: false });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeSheets();
  });

  document.addEventListener('click', handleDocumentClick);
}

/* ---------- Boot ---------- */
function init() {
  const today = $('#today-label');
  if (today) {
    today.textContent = new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric'
    });
  }

  bindEvents();
  renderAll();
  navigate(window.location.hash.slice(1) || 'vault', { push: false });
  loadMarket();
  registerServiceWorker();
  setupInstallPrompt();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
