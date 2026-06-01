import { AuthUser, TokenPair } from '@fin/shared';
import apiClient from './client';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

export interface AuthResponse {
  user: AuthUser;
  tokens: TokenPair;
}

export async function login(data: LoginRequest): Promise<AuthResponse> {
  const response = await apiClient.post('/auth/login', data);
  return response.data.data;
}

export async function register(data: RegisterRequest): Promise<AuthResponse> {
  const response = await apiClient.post('/auth/register', data);
  return response.data.data;
}

export async function logout(refreshToken: string): Promise<void> {
  await apiClient.post('/auth/logout', { refreshToken });
}

export async function refreshToken(token: string): Promise<TokenPair> {
  const response = await apiClient.post('/auth/refresh', { refreshToken: token });
  return response.data.data;
}

export async function getMe(): Promise<AuthUser> {
  const response = await apiClient.get('/auth/me');
  return response.data.data;
}
