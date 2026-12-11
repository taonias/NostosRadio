export type UserRole = 'listener' | 'moderator' | 'admin';

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  language: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

// Same-origin by default (proxied by Vite in dev and Nginx in production).
// Optionally override at build time with VITE_API_URL (e.g. https://api.nostosradio.gr).
const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function parseError(status: number, statusText: string, text: string): string {
  try {
    const json = JSON.parse(text);
    if (json.detail) return json.detail;
    if (json.title) return json.title;
    if (json.errors) {
      return Object.entries(json.errors)
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
        .join(' | ');
    }
  } catch {
    // ignore non-JSON error bodies
  }
  return text || statusText || `HTTP ${status}`;
}

/**
 * HTTP client for the web admin console.
 * Tokens are kept strictly in memory (never written to localStorage or sessionStorage).
 */
export class AdminClient {
  private refreshPromise: Promise<Session | null> | null = null;

  constructor(
    private getSession: () => Session | null,
    private onSessionUpdate: (s: Session | null) => void,
  ) {}

  async request<T = unknown>(
    path: string,
    opts: { method?: string; body?: unknown; auth?: boolean } = {},
  ): Promise<T> {
    const session = this.getSession();
    const url = `${API_BASE}${path}`;
    const method = opts.method ?? 'GET';
    const useAuth = opts.auth ?? true;

    const buildHeaders = (token?: string): Record<string, string> => {
      const h: Record<string, string> = { Accept: 'application/json' };
      if (opts.body !== undefined) h['Content-Type'] = 'application/json';
      if (useAuth && token) h['Authorization'] = `Bearer ${token}`;
      return h;
    };

    const bodyStr = opts.body !== undefined ? JSON.stringify(opts.body) : undefined;
    let res = await fetch(url, {
      method,
      headers: buildHeaders(session?.accessToken),
      body: bodyStr,
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });

    if (res.status === 401 && useAuth && session?.refreshToken) {
      const refreshed = await this.tryRefresh(session);
      if (refreshed) {
        res = await fetch(url, {
          method,
          headers: buildHeaders(refreshed.accessToken),
          body: bodyStr,
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
        });
      }
    }

    const text = await res.text();
    if (!res.ok) {
      throw new ApiError(res.status, parseError(res.status, res.statusText, text));
    }
    if (res.status === 204 || !text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }

  async logout(): Promise<void> {
    const refreshToken = this.getSession()?.refreshToken;
    this.onSessionUpdate(null);
    if (!refreshToken) return;
    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        referrerPolicy: 'no-referrer',
      });
    } catch {
      // Best-effort revocation
    }
  }

  private tryRefresh(session: Session): Promise<Session | null> {
    if (!this.refreshPromise) {
      this.refreshPromise = (async () => {
        try {
          const res = await fetch(`${API_BASE}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ refreshToken: session.refreshToken }),
            referrerPolicy: 'no-referrer',
            cache: 'no-store',
          });
          if (!res.ok) {
            this.onSessionUpdate(null);
            return null;
          }
          const data = (await res.json()) as {
            accessToken: string;
            refreshToken: string;
            user: AuthUser;
          };
          const next: Session = {
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            user: data.user,
          };
          this.onSessionUpdate(next);
          return next;
        } catch {
          this.onSessionUpdate(null);
          return null;
        } finally {
          this.refreshPromise = null;
        }
      })();
    }
    return this.refreshPromise;
  }
}
