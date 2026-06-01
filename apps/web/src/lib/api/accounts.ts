import { VirtualAccount } from '@fin/shared';
import apiClient from './client';

export interface LedgerEntry {
  id: string;
  accountId: string;
  type: string;
  amount: string;
  balance: string;
  description: string;
  createdAt: string;
}

export async function getAccounts(): Promise<VirtualAccount[]> {
  const response = await apiClient.get('/accounts');
  return response.data.data;
}

export async function getAccount(accountId: string): Promise<VirtualAccount> {
  const response = await apiClient.get(`/accounts/${accountId}`);
  return response.data.data;
}

export async function createAccount(data: {
  name: string;
  currency: string;
  initialBalance: string;
}): Promise<VirtualAccount> {
  const response = await apiClient.post('/accounts', data);
  return response.data.data;
}

export async function resetAccount(
  accountId: string,
  newBalance?: string
): Promise<VirtualAccount> {
  const response = await apiClient.post(`/accounts/${accountId}/reset`, { newBalance });
  return response.data.data;
}

export async function getLedger(
  accountId: string,
  page: number = 1,
  pageSize: number = 20
): Promise<LedgerEntry[]> {
  const response = await apiClient.get(`/accounts/${accountId}/ledger`, {
    params: { page, pageSize },
  });
  return response.data.data;
}
