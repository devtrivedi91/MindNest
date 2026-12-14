import {
  extractChatGptConversation,
  extractFullChatGptConversationWithScroll,
} from './chatgpt-adapter';
import type { ExtensionMessage } from '../types/conversation';

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  if (message?.type !== 'EXTRACT_CONVERSATION') {
    return false;
  }

  (async () => {
    try {
      const conversation = message.fullScroll
        ? await extractFullChatGptConversationWithScroll(document, window.location.href)
        : extractChatGptConversation(document, window.location.href);
      sendResponse({ ok: true, conversation });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to extract conversation from page.',
      });
    }
  })();

  return true;
});
