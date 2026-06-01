import { ChatMessage, AIStreamChunk } from '@fin/shared';
import apiClient from './client';

export interface ChatSession {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface StreamChatParams {
  sessionId?: string;
  message: string;
  context?: {
    symbol?: string;
    accountId?: string;
  };
  onChunk: (chunk: AIStreamChunk) => void;
  onDone: (sessionId: string) => void;
  onError: (error: string) => void;
}

export async function streamChat(params: StreamChatParams): Promise<void> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('fin_access_token') : null;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const response = await fetch(`${apiUrl}/ai/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({
      sessionId: params.sessionId,
      message: params.message,
      context: params.context,
    }),
  });

  if (!response.ok) {
    params.onError(`HTTP ${response.status}: ${response.statusText}`);
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    params.onError('No response body');
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;
          try {
            const chunk: AIStreamChunk & { sessionId?: string } = JSON.parse(data);
            if (chunk.type === 'done' && chunk.sessionId) {
              params.onDone(chunk.sessionId);
            } else {
              params.onChunk(chunk);
            }
          } catch {
            // Skip malformed chunks
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function getSessions(): Promise<ChatSession[]> {
  const response = await apiClient.get('/ai/sessions');
  return response.data.data;
}

export async function getMessages(sessionId: string): Promise<ChatMessage[]> {
  const response = await apiClient.get(`/ai/sessions/${sessionId}/messages`);
  return response.data.data;
}

export async function deleteSession(sessionId: string): Promise<void> {
  await apiClient.delete(`/ai/sessions/${sessionId}`);
}
