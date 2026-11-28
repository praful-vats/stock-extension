import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { TICKER_HEIGHT } from './pageLayout';

const hostTag = 'stock-street-ticker';

if (document.body && !document.documentElement.querySelector(`:scope > ${hostTag}`)) {
  const host = document.createElement(hostTag);
  host.id = 'stock-ticker-container';
  host.style.cssText = `
    all: initial !important;
    display: block !important;
    position: fixed !important;
    inset: 0 0 auto !important;
    height: ${TICKER_HEIGHT}px !important;
    background: black !important;
    overflow: hidden !important;
    z-index: 2147483647 !important;
  `;
  document.documentElement.append(host);
  const root = ReactDOM.createRoot(host.attachShadow({ mode: 'open' }));
  root.render(<React.StrictMode><App host={host} /></React.StrictMode>);
}
