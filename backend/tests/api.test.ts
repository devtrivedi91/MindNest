import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';

process.env.NODE_ENV = 'test';

import { createApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';
import { generateStructuredNote } from '../src/services/ai.service.js';

let server: http.Server;
let baseUrl: string;

const createdEmails: string[] = [];

async function apiFetch(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<{ status: number; body: any; headers: Headers }> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body, headers: res.headers };
}

describe('AI Learning Companion API', () => {
  before(async () => {
    await runMigrations();
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (createdEmails.length > 0) {
      await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [
        createdEmails,
      ]);
    }
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
    await pool.end();
  });

  it('responds ok on /api/health and rejects unauthenticated requests', async () => {
    const health = await apiFetch('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');
    assert.equal(health.body.database, 'connected');

    const unauth = await apiFetch('/api/subjects');
    assert.equal(unauth.status, 401);
  });

  it('enforces auth, user isolation, deduplication, AI generation, and search', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const emailA = `usera-${suffix}@example.com`;
    const emailB = `userb-${suffix}@example.com`;
    createdEmails.push(emailA, emailB);

    // 1. Register User A and User B
    const regA = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: emailA,
        password: 'StrongPassword123!',
        displayName: 'User A',
      }),
    });
    assert.equal(regA.status, 201);
    const tokenA: string = regA.body.accessToken;

    const regB = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: emailB,
        password: 'StrongPassword123!',
        displayName: 'User B',
      }),
    });
    assert.equal(regB.status, 201);
    const tokenB: string = regB.body.accessToken;

    // 2. Extension login + refresh rotation
    const extLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: emailA,
        password: 'StrongPassword123!',
        clientType: 'extension',
      }),
    });
    assert.equal(extLogin.status, 200);
    assert.ok(extLogin.body.refreshToken);

    const refreshed = await apiFetch('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({
        refreshToken: extLogin.body.refreshToken,
        clientType: 'extension',
      }),
    });
    assert.equal(refreshed.status, 200);
    assert.notEqual(refreshed.body.refreshToken, extLogin.body.refreshToken);

    // Old rotated refresh token must be rejected
    const replay = await apiFetch('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({
        refreshToken: extLogin.body.refreshToken,
        clientType: 'extension',
      }),
    });
    assert.equal(replay.status, 401);

    // 3. Create Subject and Topic as User A
    const subjRes = await apiFetch('/api/subjects', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ name: 'Python', description: 'Python study library' }),
    });
    assert.equal(subjRes.status, 201);
    const subjectId: string = subjRes.body.subject.id;

    const topicRes = await apiFetch(`/api/subjects/${subjectId}/topics`, {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({ name: 'Loops', description: 'for and while loops' }),
    });
    assert.equal(topicRes.status, 201);
    const topicId: string = topicRes.body.topic.id;

    // User B cannot create a topic under User A's subject
    const crossTopic = await apiFetch(`/api/subjects/${subjectId}/topics`, {
      method: 'POST',
      token: tokenB,
      body: JSON.stringify({ name: 'Hijack' }),
    });
    assert.equal(crossTopic.status, 404);

    // 4. Capture conversation & verify deduplication
    const capture1 = await apiFetch('/api/conversations', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({
        title: 'Python Loops Chat',
        source: 'chatgpt',
        externalConversationId: `chatgpt-${suffix}`,
        originalUrl: `https://chatgpt.com/c/${suffix}`,
        messages: [
          {
            externalId: 'm1',
            role: 'user',
            content: 'Explain Python for loops.',
            sequence: 1,
          },
          {
            externalId: 'm2',
            role: 'assistant',
            content: '```python\nfor i in range(3):\n    print(i)\n```',
            sequence: 2,
          },
        ],
      }),
    });
    assert.equal(capture1.status, 201);
    const conversationId: string = capture1.body.conversation.id;
    const msgIds: string[] = capture1.body.messages.map((m: any) => m.id);
    assert.equal(msgIds.length, 2);

    // Re-capture with one extra message -> preserves existing IDs and deduplicates
    const capture2 = await apiFetch('/api/conversations', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({
        title: 'Python Loops Chat',
        source: 'chatgpt',
        externalConversationId: `chatgpt-${suffix}`,
        messages: [
          {
            externalId: 'm1',
            role: 'user',
            content: 'Explain Python for loops.',
            sequence: 1,
          },
          {
            externalId: 'm2',
            role: 'assistant',
            content: '```python\nfor i in range(3):\n    print(i)\n```',
            sequence: 2,
          },
          {
            externalId: 'm3',
            role: 'user',
            content: 'What about while loops?',
            sequence: 3,
          },
        ],
      }),
    });
    assert.equal(capture2.status, 200);
    assert.equal(capture2.body.deduplicated, true);
    assert.equal(capture2.body.conversation.id, conversationId);
    assert.equal(capture2.body.messages.length, 3);
    assert.equal(capture2.body.messages[0].id, msgIds[0]);

    // 5. AI generation pipeline with injected mock completion function
    const generated = await generateStructuredNote(
      regA.body.user.id,
      {
        conversationId,
        selectedMessageIds: msgIds,
        noteType: 'detailed',
        customInstructions: 'Keep it concise.',
      },
      async () =>
        JSON.stringify({
          schemaVersion: 1,
          title: 'Python For Loops',
          content: {
            schemaVersion: 1,
            overview: 'Iterating over sequences using range().',
            definitions: [{ term: 'Iterable', definition: 'An object capable of returning members one at a time.' }],
            sections: [
              {
                heading: 'Basic Loop',
                content: 'Use `for item in sequence:` to iterate.',
                sourceMessageIds: msgIds,
              },
            ],
            codeExamples: [
              {
                language: 'python',
                code: 'for i in range(3):\n    print(i)',
                explanation: 'Prints 0, 1, and 2.',
                expectedOutput: '0\n1\n2',
                sourceMessageIds: [msgIds[1]],
              },
            ],
            commonMistakes: ['Forgetting the trailing colon'],
            troubleshooting: [],
            revisionPoints: ['range(3) stops before 3'],
            uncertainties: [],
          },
        }),
    );
    assert.equal(generated.draft.title, 'Python For Loops');
    assert.equal(generated.sourceMessageIds.length, 2);

    // 6. Save note and verify User B isolation
    const saveRes = await apiFetch('/api/notes', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({
        title: generated.draft.title,
        subjectId,
        topicId,
        sourceConversationId: conversationId,
        sourceMessageIds: generated.sourceMessageIds,
        noteType: 'detailed',
        content: generated.draft.content,
        isBookmarked: true,
      }),
    });
    assert.equal(saveRes.status, 201);
    const noteId: string = saveRes.body.note.id;

    // User B cannot read or delete User A's note or conversation
    const readB = await apiFetch(`/api/notes/${noteId}`, { token: tokenB });
    assert.equal(readB.status, 404);

    const convB = await apiFetch(`/api/conversations/${conversationId}`, {
      token: tokenB,
    });
    assert.equal(convB.status, 404);

    // User B cannot link a new note to User A's subject
    const hijackNote = await apiFetch('/api/notes', {
      method: 'POST',
      token: tokenB,
      body: JSON.stringify({
        title: 'Bad link',
        subjectId,
        noteType: 'detailed',
        content: generated.draft.content,
      }),
    });
    assert.equal(hijackNote.status, 400);

    // 7. Search works for User A and returns empty for User B
    const searchA = await apiFetch('/api/search?q=range', { token: tokenA });
    assert.equal(searchA.status, 200);
    assert.equal(searchA.body.notes.length, 1);
    assert.equal(searchA.body.notes[0].id, noteId);

    const searchB = await apiFetch('/api/search?q=range', { token: tokenB });
    assert.equal(searchB.status, 200);
    assert.equal(searchB.body.notes.length, 0);

    // 8. Manual import test
    const manualRes = await apiFetch('/api/conversations/manual', {
      method: 'POST',
      token: tokenA,
      body: JSON.stringify({
        title: 'Manual SQL Notes',
        rawText: 'You:\nWhat is a GIN index?\n\nChatGPT:\nA Generalized Inverted Index speeds up full-text search.',
      }),
    });
    assert.equal(manualRes.status, 201);
    assert.equal(manualRes.body.messages.length, 2);
    assert.equal(manualRes.body.messages[0].role, 'user');
    assert.equal(manualRes.body.messages[1].role, 'assistant');
  });
});
