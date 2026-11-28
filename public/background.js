import { readWatchlist } from './watchlist-store.js';

async function fetchQuotes(symbols) {
  const url = new URL('http://localhost:3001/');
  url.searchParams.set('symbols', symbols.join(','));
  const response = await fetch(url, { credentials: 'omit', redirect: 'error' });
  if (!response.ok) throw new Error(`Quote server returned HTTP ${response.status}`);
  const quotes = await response.json();
  if (!Array.isArray(quotes)) throw new Error('Unexpected quote response');
  const bySymbol = new Map(quotes.map(quote => [quote.symbol, quote]));
  return symbols.map(symbol => bySymbol.get(symbol) ?? { symbol, price: null, changePercent: null });
}

// Open tabs share one quote request per watchlist during their polling interval.
let latest;
async function getStockQuotes() {
  const symbols = await readWatchlist();
  if (!symbols.length) return [];
  const key = symbols.join(',');
  if (!latest || latest.key !== key || Date.now() >= latest.expires) {
    latest = { key, expires: Date.now() + 10000, result: fetchQuotes(symbols) };
  }
  return latest.result;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'get-stock-quotes') return false;
  getStockQuotes().then(
    quotes => sendResponse({ quotes }),
    error => sendResponse({ error: error.message })
  );
  return true;
});
