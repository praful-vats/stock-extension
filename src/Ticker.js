import { useEffect, useLayoutEffect, useState } from 'react';
import tickerFont from './fonts/vectrex-regular.ttf';
import { reserveTickerSpace, TICKER_HEIGHT } from './pageLayout';

const fontUrl = window.chrome?.runtime?.getURL
  ? window.chrome.runtime.getURL(`static/media/${tickerFont.split('/').pop()}`)
  : tickerFont;

// The standalone React page loads this bundle with a script tag. An injected
// content script has no script tag and must always go through the worker.
const isStandalonePage = Boolean(document.currentScript) && !window.chrome?.runtime?.id;

async function requestQuotes() {
  if (isStandalonePage) {
    const response = await fetch('http://localhost:3001/');
    if (!response.ok) throw new Error(`Quote server returned HTTP ${response.status}`);
    return response.json();
  }
  const reply = await window.chrome.runtime.sendMessage({ type: 'get-stock-quotes' });
  if (!Array.isArray(reply?.quotes)) throw new Error(reply?.error || 'No quote response');
  return reply.quotes;
}

const styles = `
  @font-face {
    font-family: StockTickerFont;
    src: url('${fontUrl}') format('truetype');
    font-display: block;
  }
  #stock-ticker-wrapper {
    white-space: nowrap;
    width: max-content;
    min-width: 100%;
    height: ${TICKER_HEIGHT}px;
    animation: tickerScroll 60s linear infinite;
  }
  .stock-ticker-item {
    display: inline-block;
    height: ${TICKER_HEIGHT}px;
    line-height: ${TICKER_HEIGHT}px;
    color: white;
    font: 15px/${TICKER_HEIGHT}px StockTickerFont, Arial, sans-serif;
    padding: 0 4px;
    box-sizing: border-box;
    vertical-align: middle;
    margin-top: 2px;
  }
  .stock-ticker-up { color: rgb(111, 198, 81); }
  .stock-ticker-down { color: #ff4d4d; }
  @keyframes tickerScroll {
    from { transform: translate3d(100vw, 0, 0); }
    to { transform: translate3d(-100%, 0, 0); }
  }
`;

function Ticker({ host }) {
  const [stocks, setStocks] = useState(null);
  const [status, setStatus] = useState('Loading...');

  const empty = stocks?.length === 0;
  useLayoutEffect(() => {
    if (!empty) return reserveTickerSpace(host);
    const display = host.style.getPropertyValue('display');
    const priority = host.style.getPropertyPriority('display');
    host.style.setProperty('display', 'none', 'important');
    return () => host.style.setProperty('display', display, priority);
  }, [host, empty]);

  useEffect(() => {
    let generation = 0;
    let timer;
    async function fetchStocks() {
      clearTimeout(timer);
      const request = ++generation;
      try {
        const quotes = await requestQuotes();
        if (request === generation) setStocks(quotes);
      } catch {
        if (request === generation) setStatus('Quotes unavailable · retrying…');
      }
      if (request === generation) timer = setTimeout(fetchStocks, 10000);
    }
    function watchlistChanged(changes, area) {
      if (area !== 'local' || !changes.watchlist) return;
      const symbols = changes.watchlist.newValue;
      if (Array.isArray(symbols)) {
        // Drop removed symbols immediately, even while the feed is offline.
        setStocks(previous => {
          const bySymbol = new Map(previous?.map(quote => [quote.symbol, quote]));
          return symbols.map(symbol => bySymbol.get(symbol) ?? { symbol, price: null, changePercent: null });
        });
      }
      fetchStocks();
    }
    const storageEvents = isStandalonePage ? undefined : window.chrome?.storage?.onChanged;
    storageEvents?.addListener(watchlistChanged);
    fetchStocks();
    return () => {
      generation++;
      storageEvents?.removeListener(watchlistChanged);
      clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <style>{styles}</style>
      <div id="stock-ticker-wrapper">
        {stocks === null ? <div className="stock-ticker-item">{status}</div> : stocks.map((stock, index) => (
          <div className="stock-ticker-item" key={`${stock.symbol}-${index}`}>
            {stock.symbol}: {stock.price == null ? 'Quote unavailable' :
              `${stock.currency && stock.currency !== 'USD' ? stock.currency + ' ' : '$'}${stock.price}`}{' '}
            <span className={stock.changePercent > 0 ? 'stock-ticker-up' : 'stock-ticker-down'}>
              {stock.changePercent != null
                ? `${stock.changePercent > 0 ? '▲' : '▼'} ${stock.changePercent}%`
                : ''}
            </span>{'\u00a0\u00a0'}
          </div>
        ))}
      </div>
    </>
  );
}

export default Ticker;
