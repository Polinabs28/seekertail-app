/**
 * SeekerTail — Vercel Serverless CoinGecko proxy.
 *
 * Keeps COINGECKO_API_KEY on the server and returns a cleaned Solana-ecosystem
 * market list to the browser. Deploys as /api/tokens on Vercel (Node 18+).
 */
const COINGECKO_MARKETS_URL =
  'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=25&page=1';

// Stablecoins, wrapped majors, and mega-caps are not long-tail investments.
const BLOCKED_IDS = new Set([
  'solana',
  'usd-coin',
  'tether',
  'wrapped-bitcoin',
  'weth',
  'wrapped-ether',
  'ethereum',
  'bitcoin',
  'dai',
  'ethena-usde',
  'paypal-usd',
  'first-digital-usd',
  'usds',
  'usdd',
  'true-usd',
  'paxos-standard',
  'gemini-dollar',
  'frax',
  'binance-usd'
]);

const BLOCKED_SYMBOLS = new Set([
  'SOL',
  'USDC',
  'USDT',
  'WBTC',
  'WETH',
  'ETH',
  'BTC',
  'DAI',
  'USDE',
  'SUSDE',
  'PYUSD',
  'FDUSD',
  'USDS',
  'USDD',
  'TUSD',
  'USDP',
  'GUSD',
  'FRAX',
  'BUSD',
  'USD1',
  'USDH',
  'SOFIUSD'
]);

function isLongTailCandidate(coin) {
  const id = String(coin?.id || '').toLowerCase();
  const symbol = String(coin?.symbol || '').toUpperCase();
  const name = String(coin?.name || '');
  const rank = Number(coin?.market_cap_rank ?? 999);
  const marketCap = Number(coin?.market_cap ?? 0);

  if (!id || !symbol || marketCap <= 0) return false;
  if (BLOCKED_IDS.has(id) || BLOCKED_SYMBOLS.has(symbol)) return false;
  if (/stable\s*coin/i.test(name)) return false;
  if (rank <= 20) return false; // mega-cap guard (SOL, BTC, ETH, etc.)
  return true;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  try {
    const headers = { accept: 'application/json' };
    if (process.env.COINGECKO_API_KEY) {
      headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
    }

    const upstream = await fetch(COINGECKO_MARKETS_URL, { headers });
    if (!upstream.ok) {
      throw new Error(`CoinGecko responded with HTTP ${upstream.status}`);
    }

    const coins = await upstream.json();
    const tokens = (Array.isArray(coins) ? coins : []).filter(isLongTailCandidate);

    res.status(200).json(tokens);
  } catch (error) {
    res.status(502).json({
      error: 'CoinGecko upstream unavailable',
      message: error?.message || 'Unknown upstream error'
    });
  }
};
