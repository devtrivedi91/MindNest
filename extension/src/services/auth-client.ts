import type { ExtensionAuthState } from '../types/conversation';

const AUTH_STORAGE_KEY = 'alc_extension_auth';
export const DEFAULT_API_BASE = 'http://localhost:5000/api';

export async function getAuthState(): Promise<ExtensionAuthState | null> {
  const data = await chrome.storage.local.get(AUTH_STORAGE_KEY);
  const state = data[AUTH_STORAGE_KEY] as ExtensionAuthState | undefined;
  if (!state?.accessToken || !state?.refreshToken) return null;
  return state;
}

export async function saveAuthState(state: ExtensionAuthState): Promise<void> {
  await chrome.storage.local.set({ [AUTH_STORAGE_KEY]: state });
}

export async function clearAuthState(): Promise<void> {
  await chrome.storage.local.remove(AUTH_STORAGE_KEY);
}

export async function signInExtension(params: {
  apiBaseUrl?: string;
  email: string;
  password: string;
}): Promise<ExtensionAuthState> {
  const apiBaseUrl = (params.apiBaseUrl || DEFAULT_API_BASE).replace(/\/+$/, '');
  const res = await fetch(`${apiBaseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      clientType: 'extension',
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Sign in failed (${res.status})`);
  }

  const state: ExtensionAuthState = {
    apiBaseUrl,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    userEmail: data.user?.email || params.email,
  };
  await saveAuthState(state);
  return state;
}

export async function refreshExtensionSession(
  current: ExtensionAuthState,
): Promise<ExtensionAuthState> {
  const res = await fetch(`${current.apiBaseUrl}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      refreshToken: current.refreshToken,
      clientType: 'extension',
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    await clearAuthState();
    throw new Error(data.error || 'Session expired. Please sign in again.');
  }

  const next: ExtensionAuthState = {
    apiBaseUrl: current.apiBaseUrl,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    userEmail: data.user?.email || current.userEmail,
  };
  await saveAuthState(next);
  return next;
}

export async function signOutExtension(): Promise<void> {
  const current = await getAuthState();
  if (current) {
    await fetch(`${current.apiBaseUrl}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    }).catch(() => {});
  }
  await clearAuthState();
}
