import { captureConversationToBackend } from '../services/api-client';
import type { ExtensionMessage } from '../types/conversation';

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  if (message?.type !== 'CAPTURE_CONVERSATION') {
    return false;
  }

  (async () => {
    try {
      const result = await captureConversationToBackend(message.payload);
      await chrome.action.setBadgeBackgroundColor({ color: '#22c55e' });
      await chrome.action.setBadgeText({ text: 'OK' });
      setTimeout(() => {
        chrome.action.setBadgeText({ text: '' }).catch(() => {});
      }, 3000);
      sendResponse({ ok: true, result });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to capture conversation.',
      });
    }
  })();

  return true;
});
