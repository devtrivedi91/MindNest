import { isSupportedChatGptUrl } from '../content/chatgpt-adapter';
import {
  DEFAULT_API_BASE,
  getAuthState,
  saveAuthState,
  signInExtension,
  signOutExtension,
} from '../services/auth-client';
import type { ExtractedConversation } from '../types/conversation';

const statusEl = document.getElementById('connection-status') as HTMLElement;
const signOutBtn = document.getElementById('sign-out-btn') as HTMLButtonElement;
const alertBox = document.getElementById('alert-box') as HTMLElement;
const authSection = document.getElementById('auth-section') as HTMLElement;
const captureSection = document.getElementById('capture-section') as HTMLElement;
const unsupportedPageEl = document.getElementById('unsupported-page') as HTMLElement;
const supportedPageEl = document.getElementById('supported-page') as HTMLElement;

const tabLoginBtn = document.getElementById('tab-login') as HTMLButtonElement;
const tabTokenBtn = document.getElementById('tab-token') as HTMLButtonElement;
const loginForm = document.getElementById('login-form') as HTMLFormElement;
const tokenForm = document.getElementById('token-form') as HTMLFormElement;

const convTitleEl = document.getElementById('conv-title') as HTMLElement;
const msgCountEl = document.getElementById('msg-count') as HTMLElement;
const refreshExtractBtn = document.getElementById('refresh-extract-btn') as HTMLButtonElement;
const fullScrollScanBtn = document.getElementById('full-scroll-scan-btn') as HTMLButtonElement;
const modeFullBtn = document.getElementById('mode-full-btn') as HTMLButtonElement;
const modeSelectBtn = document.getElementById('mode-select-btn') as HTMLButtonElement;
const messagesListEl = document.getElementById('messages-list') as HTMLElement;
const confirmCaptureBtn = document.getElementById('confirm-capture-btn') as HTMLButtonElement;
const openWebLink = document.getElementById('open-web-link') as HTMLAnchorElement;

let extracted: ExtractedConversation | null = null;
let captureMode: 'full' | 'selected' = 'full';
let selectedIndexes = new Set<number>();

function showAlert(kind: 'error' | 'success' | 'info', text: string) {
  alertBox.className = `alert alert-${kind}`;
  alertBox.textContent = text;
  alertBox.hidden = false;
}

function clearAlert() {
  alertBox.hidden = true;
  alertBox.textContent = '';
}

function renderExtracted() {
  if (!extracted) {
    convTitleEl.textContent = 'No messages extracted';
    msgCountEl.textContent = '0 messages';
    confirmCaptureBtn.disabled = true;
    messagesListEl.hidden = true;
    return;
  }

  convTitleEl.textContent = extracted.title;
  const userCount = extracted.messages.filter((m) => m.role === 'user').length;
  const assistantCount = extracted.messages.filter((m) => m.role === 'assistant').length;
  const strat = extracted.debug?.strategy ? ` • ${extracted.debug.strategy}` : '';
  msgCountEl.textContent = `${extracted.messages.length} msgs (${userCount}U/${assistantCount}A${strat})`;
  confirmCaptureBtn.disabled =
    extracted.messages.length === 0 ||
    (captureMode === 'selected' && selectedIndexes.size === 0);

  modeFullBtn.className = `btn btn-sm ${captureMode === 'full' ? 'btn-primary' : ''}`;
  modeSelectBtn.className = `btn btn-sm ${captureMode === 'selected' ? 'btn-primary' : ''}`;

  if (captureMode === 'full') {
    messagesListEl.hidden = true;
    confirmCaptureBtn.textContent = `Confirm & Send Full Chat (${extracted.messages.length})`;
  } else {
    messagesListEl.hidden = false;
    messagesListEl.replaceChildren();
    extracted.messages.forEach((msg, index) => {
      const label = document.createElement('label');
      label.className = 'msg-row';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = selectedIndexes.has(index);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) selectedIndexes.add(index);
        else selectedIndexes.delete(index);
        renderExtracted();
      });

      const contentWrap = document.createElement('div');
      const roleSpan = document.createElement('strong');
      roleSpan.textContent = `#${msg.sequence} ${msg.role}`;
      const preview = document.createElement('div');
      preview.className = 'msg-preview';
      preview.textContent = msg.content.slice(0, 140);

      contentWrap.append(roleSpan, preview);
      label.append(checkbox, contentWrap);
      messagesListEl.append(label);
    });
    confirmCaptureBtn.textContent = `Confirm & Send Selected (${selectedIndexes.size})`;
  }
}

async function scanActiveTab(fullScroll = false) {
  clearAlert();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !isSupportedChatGptUrl(tab.url)) {
    unsupportedPageEl.hidden = false;
    supportedPageEl.hidden = true;
    return;
  }

  unsupportedPageEl.hidden = true;
  supportedPageEl.hidden = false;
  if (fullScroll) {
    fullScrollScanBtn.disabled = true;
    fullScrollScanBtn.textContent = 'Scrolling & collecting...';
  }

  try {
    let response: { ok: boolean; conversation?: ExtractedConversation; error?: string };
    try {
      response = await chrome.tabs.sendMessage(tab.id, {
        type: 'EXTRACT_CONVERSATION',
        fullScroll,
      });
    } catch {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content/content.js'],
      });
      response = await chrome.tabs.sendMessage(tab.id, {
        type: 'EXTRACT_CONVERSATION',
        fullScroll,
      });
    }

    if (!response?.ok || !response.conversation) {
      throw new Error(response?.error || 'Could not extract messages from this page.');
    }

    extracted = response.conversation;
    selectedIndexes = new Set(extracted.messages.map((_, idx) => idx));
    if (extracted.messages.length === 0) {
      const dbg = extracted.debug
        ? ` (strategy: ${extracted.debug.strategy}, nodes: ${extracted.debug.candidateCount}, ${extracted.debug.details ?? ''})`
        : '';
      showAlert(
        'info',
        `No messages found on this ChatGPT page yet${dbg}. Scroll the chat once, make sure you are inside an open conversation, and click Re-scan Visible.`,
      );
    } else if (extracted.messages.every((m) => m.role === 'user')) {
      const dbg = extracted.debug
        ? ` [${extracted.debug.strategySummary || extracted.debug.strategy} | ${extracted.debug.details ?? ''}]`
        : '';
      showAlert(
        'info',
        `Captured only user questions (0 assistant responses). Debug: ${dbg}`,
      );
    } else if (fullScroll) {
      const info = extracted.debug?.scrollInfo
        ? ` [${extracted.debug.strategy}; ${extracted.debug.scrollInfo}]`
        : '';
      showAlert(
        'success',
        `Collected ${extracted.messages.length} messages across the full conversation.${info}`,
      );
    }
    renderExtracted();
  } catch (err) {
    extracted = null;
    renderExtracted();
    showAlert(
      'error',
      err instanceof Error ? err.message : 'Unable to read ChatGPT conversation.',
    );
  } finally {
    fullScrollScanBtn.disabled = false;
    fullScrollScanBtn.textContent = 'Scan Full Chat (Auto-scroll)';
  }
}

async function refreshUI() {
  clearAlert();
  const auth = await getAuthState();
  if (!auth) {
    statusEl.textContent = 'Not connected';
    signOutBtn.hidden = true;
    authSection.hidden = false;
    captureSection.hidden = true;
    return;
  }

  statusEl.textContent = `Connected as ${auth.userEmail}`;
  signOutBtn.hidden = false;
  authSection.hidden = true;
  captureSection.hidden = false;
  await scanActiveTab();
}

tabLoginBtn.addEventListener('click', () => {
  tabLoginBtn.className = 'btn btn-sm btn-primary';
  tabTokenBtn.className = 'btn btn-sm';
  loginForm.hidden = false;
  tokenForm.hidden = true;
});

tabTokenBtn.addEventListener('click', () => {
  tabTokenBtn.className = 'btn btn-sm btn-primary';
  tabLoginBtn.className = 'btn btn-sm';
  loginForm.hidden = true;
  tokenForm.hidden = false;
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  const apiBaseUrl = (document.getElementById('api-base') as HTMLInputElement).value.trim();
  const email = (document.getElementById('login-email') as HTMLInputElement).value.trim();
  const password = (document.getElementById('login-password') as HTMLInputElement).value;

  try {
    await signInExtension({ apiBaseUrl, email, password });
    await refreshUI();
  } catch (err) {
    showAlert('error', err instanceof Error ? err.message : 'Sign in failed.');
  }
});

tokenForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  const raw = (document.getElementById('token-json') as HTMLTextAreaElement).value.trim();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.accessToken || !parsed.refreshToken) {
      throw new Error('JSON must include accessToken and refreshToken.');
    }
    await saveAuthState({
      apiBaseUrl: (parsed.apiBaseUrl || DEFAULT_API_BASE).replace(/\/+$/, ''),
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
      userEmail: parsed.userEmail || 'Connected user',
    });
    await refreshUI();
  } catch (err) {
    showAlert('error', err instanceof Error ? err.message : 'Invalid connection JSON.');
  }
});

signOutBtn.addEventListener('click', async () => {
  await signOutExtension();
  await refreshUI();
});

refreshExtractBtn.addEventListener('click', () => {
  scanActiveTab(false);
});

fullScrollScanBtn.addEventListener('click', () => {
  scanActiveTab(true);
});

modeFullBtn.addEventListener('click', () => {
  captureMode = 'full';
  renderExtracted();
});

modeSelectBtn.addEventListener('click', () => {
  captureMode = 'selected';
  renderExtracted();
});

confirmCaptureBtn.addEventListener('click', async () => {
  if (!extracted) return;
  clearAlert();
  confirmCaptureBtn.disabled = true;
  confirmCaptureBtn.textContent = 'Sending...';

  const messagesToSend =
    captureMode === 'full'
      ? extracted.messages
      : extracted.messages.filter((_, idx) => selectedIndexes.has(idx));

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'CAPTURE_CONVERSATION',
      payload: {
        ...extracted,
        captureMode,
        messages: messagesToSend,
      },
    });

    if (!res?.ok) {
      throw new Error(res?.error || 'Capture failed.');
    }

    const convId = res.result?.conversation?.id;
    if (convId) {
      openWebLink.href = `http://localhost:5173/conversations/${convId}`;
    }
    showAlert(
      'success',
      res.result?.deduplicated
        ? 'Updated existing captured conversation in your library.'
        : 'Captured conversation saved to your library!',
    );
  } catch (err) {
    showAlert('error', err instanceof Error ? err.message : 'Capture failed.');
  } finally {
    renderExtracted();
  }
});

refreshUI();
