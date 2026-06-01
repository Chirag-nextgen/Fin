import apiClient from './client';

export async function createOrder(data: any): Promise<any> {
  const response = await apiClient.post('/orders', data);
  return response.data.data ?? response.data;
}

export async function getOrders(
  accountId?: string,
  status?: string,
  page: number = 1,
  pageSize: number = 20,
): Promise<any> {
  const response = await apiClient.get('/orders', {
    params: { accountId, status, page, pageSize },
  });
  return response.data.data ?? response.data;
}

export async function getOrder(orderId: string): Promise<any> {
  const response = await apiClient.get(`/orders/${orderId}`);
  return response.data.data ?? response.data;
}

export async function cancelOrder(orderId: string): Promise<any> {
  const response = await apiClient.delete(`/orders/${orderId}`);
  return response.data.data ?? response.data;
}
