const starterSymbols = ['TSLA', 'META', 'AMZN', 'ADBE', 'PEP'];

export async function readWatchlist() {
  const { watchlist } = await chrome.storage.local.get({ watchlist: starterSymbols });
  return watchlist;
}

export function editWatchlist(value, action) {
  const symbol = value.trim().toUpperCase();
  if (!/^\^?[A-Z0-9]+(?:[.-][A-Z0-9]+)*$/.test(symbol) || symbol.length > 32) {
    throw new Error('Enter a stock symbol such as AAPL or RELIANCE.NS.');
  }
  // The toolbar popup and the options page can both be open.
  return navigator.locks.request('stock-street-watchlist', async () => {
    const symbols = await readWatchlist();
    if (action === 'add' && symbols.includes(symbol)) {
      throw new Error(`${symbol} is already on your watchlist.`);
    }
    const watchlist = action === 'add' ? [...symbols, symbol] : symbols.filter(item => item !== symbol);
    await chrome.storage.local.set({ watchlist });
    return symbol;
  });
}
