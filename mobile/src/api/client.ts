import { config } from '@/config';
import { useAuth } from '@/stores/auth';

import type { AuthResponse } from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  auth?: boolean;
  signal?: AbortSignal;
};

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const session = useAuth.getState().session;
  if (!session) return null;
  refreshInFlight ??= (async () => {
    try {
      const response = await fetch(`${config.apiUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
      if (!response.ok) {
        if (response.status === 401) await useAuth.getState().clear();
        return null;
      }
      const data = (await response.json()) as AuthResponse;
      await useAuth.getState().setSession(data);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function validAccessToken(): Promise<string | null> {
  const session = useAuth.getState().session;
  if (!session) return null;
  const expiresAt = Date.parse(session.accessTokenExpiresAt);
  if (Number.isFinite(expiresAt) && expiresAt - Date.now() < 60_000) return refreshAccessToken();
  return session.accessToken;
}

/** Returns a fresh access token for non-fetch transports (SignalR). */
export const getAccessToken = validAccessToken;

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${config.apiUrl}${path}`;
  if (!query) return url;
  const params = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return params.length ? `${url}?${params.join('&')}` : url;
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const problem = (await response.json()) as { title?: string; detail?: string; errors?: Record<string, string[]> };
    const firstError = problem.errors ? Object.values(problem.errors)[0]?.[0] : undefined;
    return new ApiError(response.status, problem.detail ?? firstError ?? problem.title ?? response.statusText, problem.errors);
  } catch {
    return new ApiError(response.status, response.statusText || `Request failed (${response.status})`);
  }
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, auth = true, signal } = options;

  const send = async (token: string | null) =>
    fetch(buildUrl(path, query), {
      method,
      signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  let token = auth ? await validAccessToken() : null;
  let response = await send(token);
  if (response.status === 401 && token) {
    token = await refreshAccessToken();
    if (token) response = await send(token);
  }

  if (!response.ok) throw await parseError(response);
  if (response.status === 204 || response.status === 202) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
