import { Watchlist, WatchlistItem, AssetClass, Exchange } from '@fin/shared';
import apiClient from './client';

export async function getWatchlists(): Promise<Watchlist[]> {
  const response = await apiClient.get('/watchlists');
  return response.data.data;
}

export async function getWatchlist(id: string): Promise<Watchlist> {
  const response = await apiClient.get(`/watchlists/${id}`);
  return response.data.data;
}

export async function createWatchlist(name: string): Promise<Watchlist> {
  const response = await apiClient.post('/watchlists', { name });
  return response.data.data;
}

export async function updateWatchlist(id: string, name: string): Promise<Watchlist> {
  const response = await apiClient.patch(`/watchlists/${id}`, { name });
  return response.data.data;
}

export async function deleteWatchlist(id: string): Promise<void> {
  await apiClient.delete(`/watchlists/${id}`);
}

export async function addToWatchlist(
  watchlistId: string,
  symbol: string,
  assetClass: AssetClass,
  exchange?: Exchange,
): Promise<WatchlistItem> {
  const response = await apiClient.post(`/watchlists/${watchlistId}/items`, {
    symbol,
    assetClass,
    exchange: exchange || 'NASDAQ',
  });
  return response.data.data ?? response.data;
}

// Alias used in watchlists page
export const addWatchlistItem = addToWatchlist;

export async function removeFromWatchlist(watchlistId: string, itemId: string): Promise<void> {
  await apiClient.delete(`/watchlists/${watchlistId}/items/${itemId}`);
}

// Alias used in watchlists page
export const deleteWatchlistItem = removeFromWatchlist;
