import type {
  CaptureConversationInput,
  ConversationDTO,
  GeneratedNoteDraft,
  GenerateNoteRequest,
  ManualImportInput,
  MessageDTO,
  NoteDTO,
  SaveNoteInput,
  SearchResultDTO,
  SessionDTO,
  SubjectDTO,
  SubjectInput,
  TopicDTO,
  TopicInput,
  UpdateNoteInput,
  UserDTO,
} from '@alc/shared';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

let accessToken: string | null = null;
let refreshInFlight: Promise<{ user: UserDTO; accessToken: string } | null> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function refreshSession(): Promise<{ user: UserDTO; accessToken: string } | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientType: 'web' }),
      });
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      const data = (await res.json()) as { user: UserDTO; accessToken: string };
      accessToken = data.accessToken;
      return data;
    } catch {
      accessToken = null;
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function refreshAccessToken(): Promise<string | null> {
  const session = await refreshSession();
  return session?.accessToken ?? null;
}

async function request<T>(
  path: string,
  options: RequestInit & { skipAuthRetry?: boolean } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !options.skipAuthRetry) {
    const renewed = await refreshAccessToken();
    if (renewed) {
      headers.set('Authorization', `Bearer ${renewed}`);
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        credentials: 'include',
      });
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : {};

  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.error || `Request failed (${res.status})`,
      data.details,
    );
  }

  return data as T;
}

export const api = {
  health: () =>
    request<{
      status: string;
      database: string;
      aiConfigured: boolean;
      aiProvider: 'ollama' | 'openai' | 'gemini';
      aiModel: string;
    }>('/health', {
      skipAuthRetry: true,
    }),

  register: (body: { email: string; password: string; displayName?: string }) =>
    request<{ user: UserDTO; accessToken: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
      skipAuthRetry: true,
    }),

  login: (body: { email: string; password: string }) =>
    request<{ user: UserDTO; accessToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...body, clientType: 'web' }),
      skipAuthRetry: true,
    }),

  refresh: async () => {
    const session = await refreshSession();
    if (!session) {
      throw new ApiError(401, 'Session expired or unavailable. Please sign in again.');
    }
    return session;
  },

  logout: () =>
    request<void>('/auth/logout', {
      method: 'POST',
      skipAuthRetry: true,
    }),

  me: () => request<{ user: UserDTO }>('/auth/me'),

  issueExtensionToken: () =>
    request<{ user: UserDTO; accessToken: string; refreshToken: string }>(
      '/auth/extension-token',
      { method: 'POST' },
    ),

  listSessions: () => request<{ sessions: SessionDTO[] }>('/auth/sessions'),
  revokeSession: (id: string) =>
    request<void>(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  revokeAllSessions: () => request<void>('/auth/sessions', { method: 'DELETE' }),

  listSubjects: () => request<{ subjects: SubjectDTO[] }>('/subjects'),
  createSubject: (body: SubjectInput) =>
    request<{ subject: SubjectDTO }>('/subjects', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSubject: (id: string, body: SubjectInput) =>
    request<{ subject: SubjectDTO }>(`/subjects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteSubject: (id: string) =>
    request<void>(`/subjects/${id}`, { method: 'DELETE' }),

  listTopics: (subjectId?: string) =>
    request<{ topics: TopicDTO[] }>(
      subjectId ? `/topics?subjectId=${encodeURIComponent(subjectId)}` : '/topics',
    ),
  createTopic: (subjectId: string, body: TopicInput) =>
    request<{ topic: TopicDTO }>(`/subjects/${subjectId}/topics`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateTopic: (id: string, body: TopicInput) =>
    request<{ topic: TopicDTO }>(`/topics/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteTopic: (id: string) => request<void>(`/topics/${id}`, { method: 'DELETE' }),

  listConversations: () => request<{ conversations: ConversationDTO[] }>('/conversations'),
  getConversation: (id: string) =>
    request<{ conversation: ConversationDTO }>(`/conversations/${id}`),
  getConversationMessages: (id: string) =>
    request<{ messages: MessageDTO[] }>(`/conversations/${id}/messages`),
  captureConversation: (body: CaptureConversationInput) =>
    request<{ conversation: ConversationDTO; messages: MessageDTO[]; deduplicated: boolean }>(
      '/conversations',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  importManualConversation: (body: ManualImportInput) =>
    request<{ conversation: ConversationDTO; messages: MessageDTO[] }>(
      '/conversations/manual',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  deleteConversation: (id: string) =>
    request<void>(`/conversations/${id}`, { method: 'DELETE' }),

  generateNote: (body: GenerateNoteRequest) =>
    request<{
      drafts: Array<{ draft: GeneratedNoteDraft; sourceMessageIds: string[] }>;
      /** Backward-compatible first-draft alias. */
      draft: GeneratedNoteDraft;
      promptVersion: string;
      sourceConversationId: string;
      sourceMessageIds: string[];
    }>('/notes/generate', {
      method: 'POST',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(610_000),
    }),

  listNotes: (filters?: { subjectId?: string; topicId?: string; bookmarked?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.subjectId) params.set('subjectId', filters.subjectId);
    if (filters?.topicId) params.set('topicId', filters.topicId);
    if (filters?.bookmarked !== undefined) {
      params.set('bookmarked', String(filters.bookmarked));
    }
    const qs = params.toString();
    return request<{ notes: NoteDTO[] }>(`/notes${qs ? `?${qs}` : ''}`);
  },
  getNote: (id: string) => request<{ note: NoteDTO }>(`/notes/${id}`),
  saveNote: (body: SaveNoteInput) =>
    request<{ note: NoteDTO }>('/notes', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateNote: (id: string, body: UpdateNoteInput) =>
    request<{ note: NoteDTO }>(`/notes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteNote: (id: string) => request<void>(`/notes/${id}`, { method: 'DELETE' }),

  search: (q: string) =>
    request<SearchResultDTO>(`/search?q=${encodeURIComponent(q)}`),
};
