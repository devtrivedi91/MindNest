export interface ExtractedMessage {
  externalId: string;
  role: 'user' | 'assistant';
  content: string;
  sequence: number;
  contentType: 'markdown';
}

export interface ExtractedConversation {
  title: string;
  source: 'chatgpt';
  externalConversationId?: string;
  originalUrl: string;
  messages: ExtractedMessage[];
  debug?: {
    strategy: string;
    candidateCount: number;
    details?: string;
    scrollInfo?: string;
    strategySummary?: string;
  };
}

export interface ExtensionAuthState {
  apiBaseUrl: string;
  accessToken: string;
  refreshToken: string;
  userEmail: string;
}

export type ExtensionMessage =
  | { type: 'EXTRACT_CONVERSATION'; fullScroll?: boolean }
  | {
      type: 'CAPTURE_CONVERSATION';
      payload: ExtractedConversation & { captureMode: 'full' | 'selected' };
    };
