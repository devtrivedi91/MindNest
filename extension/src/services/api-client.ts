import { getAuthState, refreshExtensionSession } from './auth-client';
import type { ExtractedConversation } from '../types/conversation';

export async function captureConversationToBackend(
  payload: ExtractedConversation & { captureMode: 'full' | 'selected' },
): Promise<{ conversation: { id: string; title: string }; deduplicated: boolean }> {
  let auth = await getAuthState();
  if (!auth) {
    throw new Error('Not connected. Sign in from the extension popup first.');
  }

  const sendRequest = async (accessToken: string, apiBaseUrl: string) => {
    return fetch(`${apiBaseUrl}/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
  };

  let res = await sendRequest(auth.accessToken, auth.apiBaseUrl);
  if (res.status === 401) {
    auth = await refreshExtensionSession(auth);
    res = await sendRequest(auth.accessToken, auth.apiBaseUrl);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Capture failed (${res.status})`);
  }

  return data;
}
