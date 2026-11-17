export const TOKEN_KEY = 'trading_desk_token';
export const USER_KEY = 'alertdesk_username';
export const EXPIRES_KEY = 'alertdesk_expires_at';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export function readStoredToken(): string {
  if (typeof window === 'undefined') return '';
  if (isSessionExpired()) {
    clearSession();
    return '';
  }
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
}

export function readStoredUsername(): string {
  if (typeof window === 'undefined') return '';
  return sessionStorage.getItem(USER_KEY) || localStorage.getItem(USER_KEY) || '';
}

export function isSessionExpired(): boolean {
  if (typeof window === 'undefined') return false;
  const raw = sessionStorage.getItem(EXPIRES_KEY) || localStorage.getItem(EXPIRES_KEY);
  if (!raw) return false;
  const expires = Number(raw);
  return Number.isFinite(expires) && Date.now() > expires;
}

export function persistSession(username: string, token: string, remember: boolean) {
  const primary = remember ? localStorage : sessionStorage;
  const secondary = remember ? sessionStorage : localStorage;
  const expires = String(Date.now() + SESSION_TTL_MS);
  primary.setItem(TOKEN_KEY, token);
  primary.setItem(USER_KEY, username);
  primary.setItem(EXPIRES_KEY, expires);
  secondary.removeItem(TOKEN_KEY);
  secondary.removeItem(USER_KEY);
  secondary.removeItem(EXPIRES_KEY);
}

export function clearSession() {
  for (const store of [localStorage, sessionStorage]) {
    store.removeItem(TOKEN_KEY);
    store.removeItem(USER_KEY);
    store.removeItem(EXPIRES_KEY);
    store.removeItem('alertdesk_session');
  }
}

export function displayNameFor(username: string): string {
  const cleaned = username.trim() || 'deshann';
  if (cleaned.toLowerCase() === 'deshann') return 'Deshann Jackson';
  return cleaned;
}

export function authHeaders(token?: string | null): HeadersInit {
  const value = token ?? readStoredToken();
  return value ? { Authorization: `Bearer ${value}` } : {};
}

export async function verifyApiToken(token: string): Promise<boolean> {
  const response = await fetch('/api/auth/verify', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  return response.ok;
}
