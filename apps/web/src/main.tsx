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

if (typeof window !== 'undefined' && typeof Response !== 'undefined') {
  Response.prototype.json = async function () {
    const ct = String(this.headers?.get('content-type') || '').toLowerCase();
    const rawText = await this.text();
    const trimmed = rawText.trim();
    if (ct.includes('text/html') || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.startsWith('<')) {
      throw new Error(
        `API returned HTML instead of JSON (HTTP ${this.status || 404}). Make sure the backend API is running or redeployed.`
      );
    }
    if (!trimmed) {
      throw new Error(`Empty response from server (HTTP ${this.status || 500}).`);
    }
    return JSON.parse(rawText);
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
