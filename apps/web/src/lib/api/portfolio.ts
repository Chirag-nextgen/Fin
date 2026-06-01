import apiClient from './client';

export async function getPositions(accountId: string): Promise<any[]> {
  const response = await apiClient.get('/portfolio', { params: { accountId } });
  return response.data.data ?? response.data;
}

export async function getStats(accountId: string): Promise<any> {
  const response = await apiClient.get('/portfolio/stats', { params: { accountId } });
  return response.data.data ?? response.data;
}

export async function getPerformance(accountId: string, range: string = '1M'): Promise<any[]> {
  const response = await apiClient.get('/portfolio/performance', { params: { accountId, range } });
  return response.data.data ?? response.data;
}

export async function getAllocation(accountId: string): Promise<any> {
  const response = await apiClient.get('/portfolio/allocation', { params: { accountId } });
  return response.data.data ?? response.data;
}
