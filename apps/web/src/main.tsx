import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const API_BASE = String((import.meta as any).env?.VITE_API_URL || '').replace(/\/+$/, '');
if (API_BASE && typeof window !== 'undefined') {
  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && (input.startsWith('/api/') || input.startsWith('/storage/'))) {
      return origFetch(`${API_BASE}${input}`, init);
    }
    return origFetch(input, init);
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
