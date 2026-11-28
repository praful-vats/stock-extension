import { act, render, screen } from '@testing-library/react';
import App from './App';
import { reserveTickerSpace } from './pageLayout';

jest.mock('./pageLayout', () => ({ TICKER_HEIGHT: 28, reserveTickerSpace: jest.fn() }));

const originalChrome = window.chrome;
const originalFetch = global.fetch;
const quotes = [{ symbol: 'TSLA', price: 242.35, changePercent: 1.78 }];

beforeEach(() => {
  window.chrome = { runtime: { id: 'stock-ticker', sendMessage: jest.fn() } };
  global.fetch = jest.fn();
  reserveTickerSpace.mockReset();
});

afterEach(() => {
  window.chrome = originalChrome;
  global.fetch = originalFetch;
  jest.useRealTimers();
});

test('loads quotes through the worker and releases page space on unmount', async () => {
  const host = document.createElement('stock-street-ticker');
  const release = jest.fn();
  reserveTickerSpace.mockReturnValue(release);
  window.chrome.runtime.sendMessage.mockResolvedValue({ quotes });

  const { unmount } = render(<App host={host} />);
  expect(screen.getByText('Loading...')).toBeInTheDocument();
  expect(await screen.findByText(/TSLA: \$242\.35/)).toBeInTheDocument();
  expect(window.chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: 'get-stock-quotes' });
  expect(global.fetch).not.toHaveBeenCalled();
  expect(reserveTickerSpace).toHaveBeenCalledWith(host);
  expect(reserveTickerSpace).toHaveBeenCalledTimes(1);
  unmount();
  expect(release).toHaveBeenCalledTimes(1);
});

test('retries a failed worker request without contacting localhost from the tab', async () => {
  jest.useFakeTimers();
  window.chrome.runtime.sendMessage
    .mockRejectedValueOnce(new Error('Worker unavailable'))
    .mockResolvedValueOnce({ error: 'Quote server offline' })
    .mockResolvedValue({ quotes });

  const { unmount } = render(<App host={document.createElement('stock-street-ticker')} />);
  await act(async () => {});
  expect(screen.getByText(/Quotes unavailable/)).toBeInTheDocument();
  await act(async () => { jest.advanceTimersByTime(10000); });
  expect(screen.getByText(/Quotes unavailable/)).toBeInTheDocument();
  await act(async () => { jest.advanceTimersByTime(10000); });
  expect(screen.getByText(/TSLA: \$242\.35/)).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
  unmount();
  jest.advanceTimersByTime(10000);
  expect(window.chrome.runtime.sendMessage).toHaveBeenCalledTimes(3);
});

test('updates an open tab after edits and ignores quotes from the previous list', async () => {
  const storageEvents = { addListener: jest.fn(), removeListener: jest.fn() };
  window.chrome.storage = { onChanged: storageEvents };
  let finishOldRequest;
  window.chrome.runtime.sendMessage
    .mockImplementationOnce(() => new Promise(resolve => { finishOldRequest = resolve; }))
    .mockResolvedValueOnce({ quotes: [] })
    .mockResolvedValueOnce({ quotes: [{ symbol: 'INFY.NS', currency: 'INR', price: 1700, changePercent: null }] });

  const host = document.createElement('stock-street-ticker');
  host.style.setProperty('display', 'block', 'important');
  const release = jest.fn();
  reserveTickerSpace.mockReturnValue(release);
  const { unmount } = render(<App host={host} />);
  const onChange = storageEvents.addListener.mock.calls[0][0];

  await act(async () => { onChange({ watchlist: { newValue: [] } }, 'local'); });
  expect(host.style.display).toBe('none');
  expect(release).toHaveBeenCalledTimes(1);
  await act(async () => {
    onChange({ watchlist: { newValue: ['INFY.NS'] } }, 'local');
    finishOldRequest({ quotes });
  });
  expect(host.style.display).toBe('block');
  expect(screen.getByText(/INFY.NS: INR 1700/)).toBeInTheDocument();
  expect(screen.queryByText(/TSLA/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  unmount();
  expect(storageEvents.removeListener).toHaveBeenCalledWith(onChange);
});
