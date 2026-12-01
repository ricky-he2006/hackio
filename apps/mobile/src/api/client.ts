import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { fetch as expoFetch } from 'expo/fetch';

/** The Disco API (server/). Override with EXPO_PUBLIC_API_URL, e.g. a LAN IP for a physical phone. */
export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.apiUrl as string) || 'http://127.0.0.1:3001').replace(/\/$/, '');
export const absolute = (path: string) => (/^https?:/i.test(path) ? path : API_URL + path);

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function request<T = any>(token: string | null, path: string, data?: unknown): Promise<T> {
  const response = await fetch(API_URL + '/api' + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  let result: any = null;
  try { result = await response.json(); } catch { /* non-JSON */ }
  if (!response.ok) throw new ApiError(result?.error || 'Please try again.', response.status);
  return result as T;
}

/**
 * Server-sent revision pings (GET /api/events). The payload carries no app data, only "something changed";
 * the store refetches /api/state. Uses expo/fetch on native, which supports streamed bodies.
 */
export function subscribe(token: string, onPing: () => void, onUnauthorized: () => void): () => void {
  let stopped = false;
  const controller = new AbortController();
  (async () => {
    const streamFetch = (Platform.OS === 'web' ? fetch : expoFetch) as typeof fetch;
    while (!stopped) {
      try {
        const response = await streamFetch(API_URL + '/api/events', { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: controller.signal });
        if (response.status === 401) { onUnauthorized(); return; }
        if (!response.ok || !response.body) throw new Error('Disconnected');
        const reader = response.body.getReader(), decoder = new TextDecoder();
        let buffer = '';
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index;
          while ((index = buffer.indexOf('\n\n')) >= 0) {
            const chunk = buffer.slice(0, index);
            buffer = buffer.slice(index + 2);
            if (chunk.startsWith('data: ')) onPing();
          }
        }
      } catch { /* reconnect quietly */ }
      if (!stopped) await new Promise(r => setTimeout(r, 2000));
    }
  })();
  return () => { stopped = true; controller.abort(); };
}
