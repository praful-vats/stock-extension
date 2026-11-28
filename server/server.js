const express = require('express');
const cors = require('cors');
const yahooFinance = require('yahoo-finance2').default;

const app = express();
app.use(cors());

const starterQuotes = [
  { symbol: 'TSLA', price: 242.35, changePercent: '1.78' },
  { symbol: 'META', price: 498.76, changePercent: '0.92' },
  { symbol: 'AMZN', price: 185.93, changePercent: '-0.67' },
  { symbol: 'ADBE', price: 492.45, changePercent: '2.15' },
  { symbol: 'PEP', price: 172.13, changePercent: '-0.34' },
];

app.get('/', async (req, res) => {
  const query = req.query.symbols;
  if (query === undefined) return res.json(starterQuotes);
  if (typeof query !== 'string') return res.status(400).json({ error: 'Invalid symbols' });
  const symbols = [...new Set(query.split(',').filter(Boolean).map(value => value.trim().toUpperCase()))];
  if (symbols.some(symbol => symbol.length > 32 || !/^\^?[A-Z0-9]+(?:[.-][A-Z0-9]+)*$/.test(symbol))) {
    return res.status(400).json({ error: 'Invalid stock symbol' });
  }

  const quotes = new Map(starterQuotes.map(quote => [quote.symbol, quote]));
  const additional = symbols.filter(symbol => !quotes.has(symbol));
  if (additional.length) {
    try {
      const results = await yahooFinance.quote(additional, {}, {
        validateResult: false,
        fetchOptions: { signal: AbortSignal.timeout(8000) },
      });
      for (const quote of results) {
        quotes.set(quote.symbol, {
          symbol: quote.symbol,
          price: quote.regularMarketPrice ?? null,
          currency: quote.currency,
          changePercent: Number.isFinite(quote.regularMarketChangePercent)
            ? quote.regularMarketChangePercent.toFixed(2) : null,
        });
      }
    } catch (error) {
      console.warn('Additional stock quotes unavailable:', error.message);
    }
  }
  res.json(symbols.map(symbol => quotes.get(symbol) ?? { symbol, price: null, changePercent: null }));
});

if (require.main === module) {
  app.listen(3001, () => console.log('Stock quote server listening on port 3001'));
}

module.exports = app;
