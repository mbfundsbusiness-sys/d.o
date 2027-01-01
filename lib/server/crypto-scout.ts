import type { SupabaseClient } from '@supabase/supabase-js';
import { generateText } from 'ai';
import { gatewayFallback, model } from '@/lib/ai/models';

// The daily crypto market scout. It pulls live market data from free public APIs
// (CoinGecko, and the Fear & Greed index from alternative.me, no keys needed) and
// has the fast model write a short research note. It has no news feed or web
// browsing, so the note sticks to what the data shows.

const UA = { headers: { accept: 'application/json', 'user-agent': 'do-crypto-scout' } };

async function getJSON<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { ...UA, signal: AbortSignal.timeout(10_000), cache: 'no-store' });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

type Coin = {
  symbol: string;
  name: string;
  current_price: number;
  market_cap_rank: number;
  total_volume: number;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
};

const pct = (n: number | null | undefined) => (n == null ? 'n/a' : `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`);
const usd = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}bn` : n >= 1 ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : `$${n.toPrecision(3)}`);

/** Plain-text market snapshot for the model; null when no source answered. */
export async function marketSnapshot(): Promise<string | null> {
  const base = 'https://api.coingecko.com/api/v3';
  const [global, markets, trending, fng] = await Promise.all([
    getJSON<{ data: { total_market_cap: { usd: number }; market_cap_change_percentage_24h_usd: number; market_cap_percentage: Record<string, number> } }>(`${base}/global`),
    getJSON<Coin[]>(`${base}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=50&page=1&price_change_percentage=24h,7d`),
    getJSON<{ coins: { item: { symbol: string; name: string; market_cap_rank: number | null } }[] }>(`${base}/search/trending`),
    getJSON<{ data: { value: string; value_classification: string }[] }>('https://api.alternative.me/fng/?limit=7'),
  ]);
  if (!global && !markets && !fng) return null;

  const lines: string[] = [];
  if (global) {
    const g = global.data;
    lines.push(
      `Total market cap ${usd(g.total_market_cap.usd)} (${pct(g.market_cap_change_percentage_24h_usd)} 24h). Dominance: BTC ${g.market_cap_percentage.btc?.toFixed(1)}%, ETH ${g.market_cap_percentage.eth?.toFixed(1)}%.`
    );
  }
  if (fng?.data?.length) lines.push(`Fear & Greed, last 7 days (newest first): ${fng.data.map((d) => `${d.value} ${d.value_classification}`).join(', ')}.`);
  if (markets?.length) {
    lines.push('Top 10 by market cap (price, 24h, 7d):');
    for (const c of markets.slice(0, 10)) lines.push(`  ${c.symbol.toUpperCase()} ${usd(c.current_price)} ${pct(c.price_change_percentage_24h_in_currency)} ${pct(c.price_change_percentage_7d_in_currency)}`);
    const movers = [...markets].filter((c) => c.price_change_percentage_24h_in_currency != null);
    movers.sort((a, b) => (b.price_change_percentage_24h_in_currency ?? 0) - (a.price_change_percentage_24h_in_currency ?? 0));
    const fmt = (c: Coin) => `${c.symbol.toUpperCase()} (#${c.market_cap_rank}) ${pct(c.price_change_percentage_24h_in_currency)}`;
    lines.push(`Biggest 24h gainers in the top 50: ${movers.slice(0, 5).map(fmt).join(', ')}.`);
    lines.push(`Biggest 24h losers in the top 50: ${movers.slice(-5).reverse().map(fmt).join(', ')}.`);
  }
  if (trending?.coins?.length) lines.push(`Trending searches on CoinGecko: ${trending.coins.slice(0, 7).map((c) => `${c.item.symbol} (${c.item.name}${c.item.market_cap_rank ? `, #${c.item.market_cap_rank}` : ''})`).join(', ')}.`);
  return lines.join('\n');
}

const SYSTEM = `You are the user's crypto market scout in D.O. They trade crypto among other markets and are learning the crypto market. Write today's scout note from the data only. Format:
1. One line: the state of the market (direction, breadth, sentiment).
2. BTC and ETH: where they are and how the week looks.
3. What stands out: the notable movers and trending coins, and what might be behind each if the data suggests it. Label anything that is your inference, not data.
4. What to watch today: two or three concrete things worth checking on the charts.
5. One thing to learn: a short explanation of one crypto concept today's data shows (e.g. dominance, funding, sentiment extremes, low-cap pumps).
No trade calls, no buy/sell advice, no price targets. You have no news feed: never invent news or events. Under 220 words. Plain text, no headings or emoji.`;

export async function scoutReport(): Promise<string> {
  const snap = await marketSnapshot();
  if (!snap) return 'Crypto scout: the market data sources did not answer just now. Try again in a few minutes.';
  const { text } = await generateText({
    model: model('fast'),
    providerOptions: gatewayFallback('fast'),
    // The model reasons before it writes, and reasoning counts against this cap: 700 cut notes off mid-sentence.
    maxOutputTokens: 4000,
    system: SYSTEM,
    prompt: `Market data (${new Date().toISOString().slice(0, 16)} UTC):\n${snap}`,
  });
  return text.trim();
}

export const scoutMessageId = (date: string, userId: string) => `scout-${date}-${userId.slice(0, 8)}`;

/** Writes today's scout note into the Freelance chat once. Returns the text, or null if already written. */
export async function dailyScout(db: SupabaseClient, userId: string, date: string): Promise<string | null> {
  const id = scoutMessageId(date, userId);
  const { data } = await db.from('chat_messages').select('id').eq('id', id).maybeSingle();
  if (data) return null;
  const text = await scoutReport();
  await db
    .from('chat_messages')
    .upsert({ id, user_id: userId, assistant: 'freelance', role: 'assistant', parts: [{ type: 'text', text: `Crypto scout, ${date}\n\n${text}` }] }, { onConflict: 'id', ignoreDuplicates: true });
  return text;
}
