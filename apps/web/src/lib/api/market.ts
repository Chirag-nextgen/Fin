import apiClient from './client';

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1D' | '1W';

export async function getQuote(symbol: string, assetClass?: string): Promise<any> {
  const response = await apiClient.get(`/market-data/quote/${encodeURIComponent(symbol)}`, {
    params: assetClass ? { assetClass } : {},
  });
  return response.data.data ?? response.data;
}

export async function getQuotes(symbols: string[], assetClass?: string): Promise<any[]> {
  const response = await apiClient.get('/market-data/quotes', {
    params: { symbols: symbols.join(','), ...(assetClass ? { assetClass } : {}) },
  });
  return response.data.data ?? response.data;
}

export async function getHistory(
  symbol: string,
  timeframe: Timeframe | string,
  from?: string,
  to?: string,
  assetClass?: string,
): Promise<any[]> {
  const response = await apiClient.get(`/market-data/history/${encodeURIComponent(symbol)}`, {
    params: { timeframe, from, to, ...(assetClass ? { assetClass } : {}) },
  });
  return response.data.data ?? response.data;
}

export async function searchSymbols(query: string, assetClass?: string): Promise<any[]> {
  const response = await apiClient.get('/market-data/search', {
    params: { q: query, ...(assetClass ? { assetClass } : {}) },
  });
  return response.data.data ?? response.data;
}

// Alias for backward compatibility
export const searchAssets = searchSymbols;

export async function getMovers(
  market: string,
  direction?: 'gainers' | 'losers',
  limit?: number,
): Promise<any[]> {
  const response = await apiClient.get(`/market-data/movers/${market}`, {
    params: { ...(direction ? { direction } : {}), ...(limit ? { limit } : {}) },
  });
  const result = response.data.data ?? response.data;
  // Handle both array response and { gainers, losers } shape
  if (Array.isArray(result)) return result;
  if (direction === 'gainers') return result.gainers ?? [];
  if (direction === 'losers') return result.losers ?? [];
  return [...(result.gainers ?? []), ...(result.losers ?? [])];
}

export async function getNews(symbol: string): Promise<any[]> {
  const response = await apiClient.get(`/market-data/news/${encodeURIComponent(symbol)}`);
  return response.data.data ?? response.data;
}

export async function getIndicators(symbol: string, timeframe: string = '1D'): Promise<any> {
  const response = await apiClient.get(`/market-data/indicators/${encodeURIComponent(symbol)}`, {
    params: { timeframe },
  });
  return response.data.data ?? response.data;
}
