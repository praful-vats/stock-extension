import { editWatchlist, readWatchlist } from './watchlist-store.js';

const form = document.getElementById('add-stock');
const input = document.getElementById('symbol');
const list = document.getElementById('symbols');
const status = document.getElementById('status');

function report(text, error = false) {
  status.textContent = text;
  status.dataset.error = String(error);
}

function render(symbols) {
  const rows = symbols.map(symbol => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'symbol';
    label.textContent = symbol;
    const button = document.createElement('button');
    button.className = 'remove';
    button.textContent = 'Remove';
    button.dataset.symbol = symbol;
    button.setAttribute('aria-label', `Remove ${symbol}`);
    row.append(label, button);
    return row;
  });
  list.replaceChildren(...rows);
  document.getElementById('empty').hidden = symbols.length > 0;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const symbol = await editWatchlist(input.value, 'add');
    input.value = '';
    report(`Added ${symbol}.`);
  } catch (error) {
    report(error.message, true);
  }
  input.focus();
});

list.addEventListener('click', async event => {
  const button = event.target.closest('button[data-symbol]');
  if (!button) return;
  try {
    const symbol = await editWatchlist(button.dataset.symbol, 'remove');
    report(`Removed ${symbol}.`);
    input.focus();
  } catch (error) {
    report(error.message, true);
  }
});

async function refresh() {
  try {
    render(await readWatchlist());
  } catch {
    report('Could not load your watchlist. Reopen the extension to retry.', true);
  }
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.watchlist) refresh();
});
refresh();
