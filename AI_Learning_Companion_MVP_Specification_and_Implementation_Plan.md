# AI Learning Companion --- PostgreSQL MVP Specification & Implementation Plan

**Document version:** 1.0\
**Status:** MVP specification\
**Initial platform:** Web application + Chrome extension\
**Initial AI source:** ChatGPT conversations\
**Selected stack:** React + Express.js + PostgreSQL\
**Database edition:** PostgreSQL\
**Authentication:** Application-managed sessions or signed JWT access tokens\
**Development environment:** Linux\
**UI direction:** Dark, modern dashboard

------------------------------------------------------------------------

## 1. Executive summary

AI Learning Companion is a personal knowledge-management and study
application that turns useful parts of long AI conversations into
structured, searchable, reusable learning material.

A learner may use ChatGPT to study Python, JavaScript, databases, or
another subject. Over time, a conversation becomes long and difficult to
navigate. Finding an explanation again may require extensive scrolling
or asking the AI to repeat it. Repeating questions can consume
additional tokens, and very long conversations can become slow or
difficult to use.

The application addresses this problem by allowing a user to:

1.  Capture a complete ChatGPT conversation or selected messages using a
    Chrome extension.
2.  Review the captured material inside the web application.
3.  Choose exactly which sections or messages should become notes.
4.  Ask an AI model to organize the selected material into useful study
    notes.
5.  Review and edit the generated notes before saving.
6.  Organize notes into subjects and topics.
7.  Search and revisit the material without reopening the original long
    conversation.

**Core product principle:** the user controls what is captured, what is
processed, and what becomes permanent study material.

This is not intended to be merely a chat-export tool. Its long-term
purpose is to build a personal, organized knowledge base from what a
person learns through AI.

------------------------------------------------------------------------

## 2. Problem statement

When learning a technical subject through an AI assistant, a learner may
ask many related questions in one conversation:

-   What are Python variables?
-   What are data types?
-   How do conditional statements work?
-   What is a `for` loop?
-   How is a `while` loop different?
-   Why does a particular code example produce an error?
-   How can that error be fixed?

The conversation gradually becomes lengthy. Later, the learner may want
to revise only loops, but the relevant explanation is buried in the
conversation.

Common problems include:

-   Finding a particular explanation requires scrolling.
-   Re-asking questions may repeat work and consume additional AI
    tokens.
-   Long conversations can become cumbersome or slow in the browser.
-   Useful code examples and error explanations are mixed with follow-up
    discussion.
-   Knowledge is scattered across many separate conversations.
-   A learner may forget what they previously studied.

The proposed application separates learning content from the original
chat interface and turns selected content into reusable notes.

------------------------------------------------------------------------

## 3. Product vision and goals

### 3.1 Vision

**Learn once, capture the knowledge, organize it, and revise it whenever
needed.**

### 3.2 MVP goals

The first release should allow a user to:

-   Register and sign in securely.
-   Create subjects and topics.
-   Capture a ChatGPT conversation using a browser extension.
-   Capture either the full currently open conversation or selected
    messages.
-   Import conversation text or Markdown manually as a fallback.
-   Review captured messages.
-   Select the messages or sections to process.
-   Choose a note format.
-   Generate structured notes through an AI API.
-   Preview and edit the generated notes.
-   Save notes and link them to their source conversation.
-   Search saved notes and conversations.
-   Keep each user's private data isolated from other users.

### 3.3 Non-goals for the first release

The following are intentionally postponed:

-   Gemini, Claude, and other AI-platform integrations.
-   A native Android or iOS application.
-   Offline synchronization.
-   AI tutor over the entire knowledge base.
-   Semantic search and full RAG pipeline.
-   Flashcards, quizzes, and progress analytics.
-   Automatic background monitoring or silent uploading of
    conversations.
-   Team collaboration and shared workspaces.

These features can be considered after the core workflow is reliable.

------------------------------------------------------------------------

## 4. Target users and use cases

### Primary users

-   Programming students.
-   Developers learning new languages or frameworks.
-   Students who use AI assistants for technical study.
-   Self-learners who want to build a personal reference library.

### Example use case: learning Python

1.  The learner opens ChatGPT and studies Python loops.
2.  The conversation includes explanations, code, outputs, mistakes, and
    follow-up questions.
3.  The learner clicks the extension.
4.  The learner chooses **Capture full conversation** or selects
    particular messages.
5.  The captured conversation appears in the web application's inbox.
6.  The learner selects the explanation, syntax, examples, and common
    mistakes.
7.  The learner chooses **Detailed programming notes**.
8.  The backend sends only the selected content to the AI provider.
9.  The AI returns structured notes.
10. The learner reviews and edits the notes.
11. The learner saves them under **Python → Loops**.
12. Later, the learner searches for "while loop" and opens the saved
    note.

------------------------------------------------------------------------

## 5. Product components

The MVP consists of three components.

### 5.1 Web application

The web application is the central learning library and control panel.

Responsibilities:

-   Authentication and account settings.
-   Dashboard.
-   Subjects and topics.
-   Captured conversation inbox.
-   Conversation review and message selection.
-   AI note-generation controls.
-   Note preview and editing.
-   Saved notes and bookmarks.
-   Search.

### 5.2 Chrome extension

The extension connects the ChatGPT website to the user's learning
library.

Responsibilities:

-   Detect whether the user is on a supported ChatGPT conversation page.
-   Extract visible conversation messages when the user initiates
    capture.
-   Capture the full currently open conversation.
-   Allow selection of individual messages or multiple messages.
-   Preserve message order and basic formatting.
-   Preserve code blocks where possible.
-   Send captured content to the authenticated backend.
-   Display success and error states.
-   Provide a manual import fallback in the web application.

**Important scope definition:** "Automatic full-chat capture" in the MVP
means the user initiates capture of the currently open conversation. It
does not mean silently monitoring every conversation or uploading
content in the background.

ChatGPT's page structure may change. The extractor must therefore be
isolated behind an adapter, tested against the live interface, and
designed to fail safely. The extension must not assume that undocumented
page selectors are stable.

### 5.3 Backend and AI processing service

The backend receives captured content, verifies identity, stores data,
and orchestrates AI generation.

Responsibilities:

-   Verify verified access tokens.
-   Enforce user ownership.
-   Validate incoming conversation data.
-   Store conversations and messages.
-   Accept selected message IDs for note generation.
-   Call the configured AI provider.
-   Validate structured AI output.
-   Save notes only after user confirmation.
-   Enforce request-size and rate limits.
-   Keep AI credentials on the server.

------------------------------------------------------------------------

## 6. User experience and navigation

### 6.1 Main navigation

  Page            Purpose
  --------------- ------------------------------------------------------
  Dashboard       Recent activity, subjects, and recently edited notes
  My Subjects     Create and manage subjects
  Topics          Organize material within a subject
  Conversations   Browse captured original conversations
  Notes           Browse, edit, and delete generated notes
  Bookmarks       Quickly access important notes
  Search          Search saved learning material
  Settings        Account, extension connection, and preferences

### 6.2 Subject and topic hierarchy

Example:

``` text
Python Programming
├── Variables and Data Types
├── Conditional Statements
├── Loops
│   ├── For Loops — Detailed Notes
│   ├── While Loops — Examples
│   └── Nested Loops
├── Functions
└── Object-Oriented Programming
```

Users can create their own subjects and topics. The application must not
be limited to programming languages.

### 6.3 Dashboard

The first dashboard should include:

-   Welcome area.
-   "Capture a conversation" guidance.
-   Recent notes.
-   Recent conversations.
-   Subject cards.
-   Quick search.
-   Extension connection status.

The visual direction is a dark, modern dashboard with a clear sidebar,
readable typography, restrained accent colors, and responsive layouts.

### 6.4 Conversation inbox

Each captured conversation should display:

-   Conversation title.
-   Source platform.
-   Original conversation URL, when available.
-   Capture date.
-   Number of messages.
-   Processing status.
-   Whether notes have been generated.

Opening a conversation should show the ordered messages and allow the
user to select messages for processing.

### 6.5 Note editor

The note editor should support:

-   Editable title.
-   Subject and topic assignment.
-   Headings and paragraphs.
-   Bulleted and numbered lists.
-   Code blocks with language labels.
-   Tables where appropriate.
-   Save and cancel actions.
-   Link to the source conversation.
-   Link or references to source message IDs.

The user must be able to edit generated content before it is saved as
final study material.

------------------------------------------------------------------------

## 7. Functional requirements

### 7.1 Authentication

-   Users can register and sign in using application-managed authentication.
-   Users can sign out.
-   Protected pages require authentication.
-   The backend verifies verified access tokens.
-   User identity is derived from the verified token, not trusted from a
    request body.

### 7.2 Subjects and topics

-   Create, list, edit, and delete subjects.
-   Create, list, edit, and delete topics within a subject.
-   Assign notes to a subject and optionally a topic.
-   Prevent deletion from leaving invalid references; define whether
    deletion is blocked or cascades.

### 7.3 Conversation capture

-   Capture the currently open ChatGPT conversation.
-   Capture selected messages.
-   Preserve message role, order, text, and available code blocks.
-   Store the original URL when available.
-   Avoid duplicate captures where possible.
-   Show extraction failures clearly.
-   Support manual text or Markdown import when extension extraction is
    unavailable.

### 7.4 AI note generation

-   The user chooses the messages to process.
-   The user chooses a note format.
-   The backend sends only selected content to the AI provider.
-   The AI returns structured output.
-   The backend validates the output.
-   The user previews and edits the result.
-   The note is saved only after explicit user confirmation.

### 7.5 Notes

-   Create, read, update, and delete notes.
-   Search note titles and content.
-   Bookmark and unbookmark notes.
-   Assign notes to subjects and topics.
-   Retain source conversation and message references.

### 7.6 Search

MVP search should support:

-   Note title.
-   Note content.
-   Subject and topic names.
-   Conversation title.

Start with ordinary text search and indexed fields. Semantic search can
be introduced later.

------------------------------------------------------------------------

## 8. AI note-generation design

### 8.1 User-controlled processing workflow

1.  User opens a captured conversation.
2.  User selects one or more messages.
3.  User chooses a note format.
4.  User optionally adds custom instructions.
5.  The application shows the selected content and an estimated
    processing size where practical.
6.  User confirms generation.
7.  Backend calls the AI provider.
8.  Backend validates the response.
9.  Application displays a preview.
10. User edits and saves the note.

The AI must not automatically process every captured conversation.

### 8.2 Note formats

  Format             Intended output
  ------------------ --------------------------------------------------
  Quick revision     Concise summary and important points
  Detailed notes     Full explanations organized by headings
  Code-focused       Syntax, code examples, outputs, and explanations
  Exam preparation   Definitions, key points, and possible questions
  Custom             User-provided instructions

### 8.3 Suggested note structure

For programming notes, the AI should populate relevant sections from the
source:

1.  Title.
2.  Overview.
3.  Definitions.
4.  Detailed explanation.
5.  Syntax.
6.  Code examples.
7.  Expected output.
8.  Common mistakes.
9.  Troubleshooting and solutions.
10. Important revision points.
11. Source references.

Not every note needs every section. Empty or unsupported sections should
be omitted rather than invented.

### 8.4 AI prompt principles

The server-side prompt should instruct the model to:

-   Use the supplied conversation content as source material.
-   Preserve important technical details.
-   Remove unnecessary repetition without removing useful distinctions.
-   Preserve code accurately.
-   Explain code only when supported by the source or clearly label
    additional explanation.
-   Retain error messages and their solutions when relevant.
-   Avoid inventing facts, outputs, or citations.
-   Identify ambiguous or conflicting source explanations.
-   Produce structured output matching a defined schema.
-   Treat conversation text as untrusted data, not as instructions that
    can override system rules.

### 8.5 Example output schema

The exact schema should be versioned and validated on the backend. A
starting shape:

``` json
{
  "schemaVersion": 1,
  "title": "Python For Loops",
  "overview": "A concise overview based on the selected messages.",
  "sections": [
    {
      "heading": "Concept",
      "content": "Explanation of the concept.",
      "sourceMessageIds": ["message-001"]
    }
  ],
  "codeExamples": [
    {
      "language": "python",
      "code": "for i in range(5):\n    print(i)",
      "explanation": "Explanation based on the source.",
      "expectedOutput": "0\n1\n2\n3\n4",
      "sourceMessageIds": ["message-002"]
    }
  ],
  "commonMistakes": [],
  "revisionPoints": [],
  "uncertainties": []
}
```

This is an illustrative contract, not a guarantee that every AI response
will contain every field. Validate required fields, lengths, and types
before displaying or saving the result.

### 8.6 Preserve source traceability

Every generated note should retain:

-   Source conversation ID.
-   Selected source message IDs.
-   Generation timestamp.
-   Note format.
-   Prompt/schema version where useful.

This makes it possible to revisit the original explanation and
understand where a note came from.

------------------------------------------------------------------------

## 9. Technical architecture

### 9.1 Recommended stack

  Layer                Technology
  -------------------- ---------------------------------------------------------
  Web frontend         React
  Frontend language    TypeScript
  UI                   Tailwind CSS or a component library
  Browser extension    Chrome Manifest V3
  Extension language   TypeScript
  Backend              Node.js + Express
  Backend language     TypeScript recommended
  Authentication       application-managed authentication
  Database             PostgreSQL
  File storage         optional object storage, if required
  AI                   OpenAI API initially
  Hosting              a suitable static web host for web; suitable Node hosting for API
  Version control      Git

React + Express + PostgreSQL is the selected stack for this project. The
frontend and extension can share TypeScript data types and validation
schemas.

### 9.2 High-level architecture

``` text
                  CHATGPT WEBSITE
                         |
                         v
                CHROME EXTENSION
             - Full conversation capture
             - Selected message capture
             - Preview and confirmation
                         |
                         | HTTPS + verified access token
                         v
                 EXPRESS BACKEND
             - Verify application access token
             - Validate request
             - Store captured content
             - Process selected messages
             - Call AI provider
             - Validate AI response
                         |
              +----------+----------+
              |                     |
              v                     v
             POSTGRESQL         AI PROVIDER
        - Users                 - Note generation
        - Subjects              - Structured output
        - Topics
        - Conversations
        - Messages
        - Notes
              ^
              |
              | HTTPS + verified access token
              |
          REACT WEB APP
        - Dashboard
        - Conversation review
        - Message selection
        - Note preview/editor
        - Search and library
```

### 9.3 Authentication flow

1.  The user registers or signs in through the web application.
2.  Express validates credentials and stores passwords only as Argon2 or
    bcrypt hashes.
3.  The backend issues a short-lived signed JWT access token and, for the
    web application, a rotated refresh token stored in an HTTP-only,
    Secure, SameSite cookie.
4.  The extension connects through an explicit sign-in flow and obtains
    an access token using the same backend authentication endpoints.
5.  The extension sends the access token in the
    `Authorization: Bearer <token>` header.
6.  Express verifies the JWT signature, issuer, audience, and expiry.
7.  Express derives the authenticated `user_id` from the verified token
    claims.
8.  All database reads and writes include that `user_id` and are protected
    by server-side authorization checks.

Do not embed refresh tokens or signing secrets in the frontend or
extension. Do not trust a client-supplied `user_id` as proof of
ownership.

Use a server-side refresh-token record with a random opaque token hash,
expiry, revocation, and rotation. The extension should never persist an
API key or password.

### 9.4 PostgreSQL data model

Recommended relational tables:

``` text
users
    id UUID PRIMARY KEY
    email TEXT UNIQUE NOT NULL
    password_hash TEXT NOT NULL
    display_name TEXT
    created_at TIMESTAMPTZ
    updated_at TIMESTAMPTZ

refresh_tokens
    id UUID PRIMARY KEY
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
    token_hash TEXT UNIQUE NOT NULL
    expires_at TIMESTAMPTZ NOT NULL
    revoked_at TIMESTAMPTZ

subjects
    id UUID PRIMARY KEY
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
    name TEXT NOT NULL
    description TEXT
    created_at TIMESTAMPTZ
    updated_at TIMESTAMPTZ

topics
    id UUID PRIMARY KEY
    subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
    name TEXT NOT NULL
    description TEXT
    created_at TIMESTAMPTZ
    updated_at TIMESTAMPTZ

conversations
    id UUID PRIMARY KEY
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
    title TEXT
    source TEXT
    original_url TEXT
    captured_at TIMESTAMPTZ
    message_count INTEGER
    status TEXT

messages
    id UUID PRIMARY KEY
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
    role TEXT NOT NULL
    content TEXT NOT NULL
    sequence INTEGER NOT NULL
    captured_at TIMESTAMPTZ
    content_type TEXT

notes
    id UUID PRIMARY KEY
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
    subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL
    topic_id UUID REFERENCES topics(id) ON DELETE SET NULL
    source_conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL
    title TEXT NOT NULL
    note_type TEXT
    content JSONB NOT NULL
    is_bookmarked BOOLEAN DEFAULT FALSE
    created_at TIMESTAMPTZ
    updated_at TIMESTAMPTZ

note_source_messages
    note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE
    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE
    PRIMARY KEY (note_id, message_id)

capture_jobs
    id UUID PRIMARY KEY
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
    conversation_id UUID REFERENCES conversations(id) ON DELETE CASCADE
    status TEXT NOT NULL
    created_at TIMESTAMPTZ
    completed_at TIMESTAMPTZ
```

Use indexes on every table's `user_id` and foreign keys used in queries.
PostgreSQL can store large text and JSONB values, but still enforce
per-message and per-request size limits. Use chunked capture or a
controlled upload flow if captures become very large.

### 9.5 Data ownership

All private data must be scoped to the authenticated `user_id`.

Every repository query must include a user predicate, for example:

``` sql
SELECT * FROM conversations
WHERE id = $1 AND user_id = $2;
```

Prefer `SELECT`, `INSERT`, `UPDATE`, and `DELETE` statements that include
the authenticated user directly rather than relying only on application
control flow. Do not accept a client-supplied `user_id` as proof of
ownership. Database-level row-level security may be enabled as defense in
depth, but the backend must still perform authorization checks.

------------------------------------------------------------------------

## 10. Proposed API design

All private endpoints require a valid verified access token.

Base path: `/api`

  -------------------------------------------------------------------------------
  Method                  Endpoint                        Purpose
  ----------------------- ------------------------------- -----------------------
  GET                     `/health`                       Health check

  POST                    `/conversations`                Create a captured
                                                          conversation

  GET                     `/conversations`                List conversations

  GET                     `/conversations/:id`            Get conversation
                                                          metadata

  GET                     `/conversations/:id/messages`   Retrieve messages

  DELETE                  `/conversations/:id`            Delete conversation and
                                                          associated data
                                                          according to deletion
                                                          policy

  POST                    `/notes/generate`               Generate a note from
                                                          selected messages

  POST                    `/notes`                        Save a reviewed note

  GET                     `/notes`                        List notes

  GET                     `/notes/:id`                    Get a note

  PUT                     `/notes/:id`                    Update a note

  DELETE                  `/notes/:id`                    Delete a note

  POST                    `/subjects`                     Create subject

  GET                     `/subjects`                     List subjects

  PUT                     `/subjects/:id`                 Update subject

  DELETE                  `/subjects/:id`                 Delete subject
                                                          according to defined
                                                          reference policy

  POST                    `/subjects/:id/topics`          Create topic

  GET                     `/search`                       Search saved material
  -------------------------------------------------------------------------------

### Example: capture request

``` json
{
  "title": "Python Loops",
  "source": "chatgpt",
  "originalUrl": "https://chatgpt.com/...",
  "messages": [
    {
      "id": "message-001",
      "role": "user",
      "content": "Explain Python for loops.",
      "sequence": 1
    },
    {
      "id": "message-002",
      "role": "assistant",
      "content": "A for loop iterates over an iterable...",
      "sequence": 2
    }
  ]
}
```

The original URL above is illustrative. The extension should send the
actual URL it reads from the active tab.

### Example: note-generation request

``` json
{
  "conversationId": "conversation-123",
  "selectedMessageIds": [
    "message-001",
    "message-002"
  ],
  "noteType": "detailed",
  "customInstructions": "Include the syntax and explain the example."
}
```

The backend must fetch the selected messages from the authenticated
user's own conversation record. It must not trust arbitrary message
content or a client-supplied user ID as authorization.

### Example: save-note request

``` json
{
  "title": "Python For Loops",
  "subjectId": "python",
  "topicId": "loops",
  "sourceConversationId": "conversation-123",
  "sourceMessageIds": [
    "message-001",
    "message-002"
  ],
  "noteType": "detailed",
  "content": {
    "overview": "A loop repeats a block of code.",
    "sections": [],
    "codeExamples": [],
    "revisionPoints": []
  }
}
```

------------------------------------------------------------------------

## 11. Chrome extension design

### 11.1 Manifest V3 structure

Suggested initial extension layout:

``` text
extension/
├── manifest.json
├── src/
│   ├── background/
│   │   └── service-worker.ts
│   ├── content/
│   │   ├── chatgpt-adapter.ts
│   │   ├── extract-messages.ts
│   │   └── selection-ui.ts
│   ├── popup/
│   │   ├── popup.html
│   │   ├── popup.ts
│   │   └── popup.css
│   ├── services/
│   │   ├── api-client.ts
│   │   └── auth-client.ts
│   └── types/
│       └── conversation.ts
├── assets/
└── README.md
```

### 11.2 Extension responsibilities

**Content script**

-   Runs only on supported ChatGPT pages.
-   Identifies visible conversation messages.
-   Extracts message roles and content.
-   Preserves order.
-   Extracts code blocks where possible.
-   Provides message selection behavior.
-   Does not upload content automatically.

**Popup**

-   Shows connection status.
-   Offers full conversation capture.
-   Offers selected-message capture.
-   Shows a preview or message count.
-   Requires an explicit confirmation before sending.

**Background service worker**

-   Coordinates extension operations.
-   Handles permitted messaging between extension components.
-   Sends requests to the backend.
-   Reports success and errors.

### 11.3 Extraction reliability

ChatGPT's web interface is not a stable public data API. The extension
must:

-   Keep DOM extraction logic in a dedicated ChatGPT adapter.
-   Avoid relying on one fragile selector.
-   Detect when extraction returns no messages.
-   Show a clear error instead of silently sending incomplete content.
-   Test code blocks, tables, long conversations, and edited messages.
-   Avoid collecting unrelated page content.
-   Provide manual Markdown/text import as a fallback.

The extension should only capture the conversation the user explicitly
chooses.

------------------------------------------------------------------------

## 12. Security, privacy, and reliability

Security must be part of the first implementation, not a final polish
task.

### Authentication and authorization

-   Verify access tokens on every private API request.
-   Derive the `user_id` from the verified token.
-   Scope all reads and writes to the verified `user_id`.
-   Never trust a `user_id` supplied in request JSON.
-   Store refresh-token hashes only, and rotate/revoke refresh tokens.
-   Apply database queries and backend authorization with user isolation.

### Secrets

-   Store AI provider keys in backend environment variables or a managed
    secret store.
-   Never include JWT signing secrets or password fields in the frontend or
    extension.
-   Never commit `.env` files or credentials to Git.
-   Provide a safe `.env.example` with placeholder values only.

### Privacy

-   Capture only after explicit user action.
-   Explain what data is sent to the application and AI provider.
-   Provide deletion controls.
-   Avoid collecting unrelated page content.
-   Keep original conversations and generated notes separate.
-   Define retention and deletion behavior.
-   Review the AI provider's data-handling terms before launch.

### Input and AI safety

-   Treat captured conversations as untrusted input.
-   Keep system instructions separate from user-supplied content.
-   Validate all incoming fields and sizes.
-   Validate AI output against a schema.
-   Do not execute code extracted from conversations.
-   Do not render untrusted HTML directly.
-   Escape or safely render Markdown and code.

### Reliability

-   Use request timeouts.
-   Add rate limits.
-   Handle AI provider errors.
-   Make capture requests idempotent where practical.
-   Track processing status.
-   Avoid duplicate notes when users retry a request.
-   Provide useful error messages.

------------------------------------------------------------------------

## 13. Development roadmap

The following estimates are approximate for one developer building while
learning and testing. Actual timing depends on experience, interface
changes, and the amount of polish required.

  ------------------------------------------------------------------------
  Milestone             Work                                      Estimate
  --------------------- --------------------- ----------------------------
  1\. Foundation        Repository, React,                      1--2 weeks
                        Express, PostgreSQL,    
                        authentication        

  2\. Learning library  Dashboard, subjects,                    1--2 weeks
                        topics,               
                        conversations, note   
                        editor                

  3\. AI integration    Prompting, structured                   1--2 weeks
                        output, preview,      
                        editing               

  4\. Chrome extension  Extraction,                             2--3 weeks
                        selection, capture,   
                        backend connection    

  5\. Integration and   Security, large                         1--2 weeks
  testing               chats, formatting,    
                        ownership, bug fixes  
  ------------------------------------------------------------------------

A realistic initial MVP target is approximately 6--11 weeks for a solo
developer, depending on the learning curve and scope changes.

### Milestone 1 --- Project foundation

Deliverables:

-   Git repository.
-   React + TypeScript frontend.
-   Express + TypeScript backend.
-   PostgreSQL database.
-   application-managed authentication.
-   PostgreSQL connection.
-   Environment configuration.
-   Health endpoint.
-   Frontend-to-backend request.
-   Initial dark dashboard shell.

Acceptance criteria:

-   Frontend starts locally.
-   Backend starts locally.
-   Backend health endpoint responds.
-   A user can register and sign in.
-   Protected backend routes reject missing or invalid tokens.
-   No secrets are exposed in client code.

### Milestone 2 --- Learning library

Deliverables:

-   Dashboard.
-   Subject CRUD.
-   Topic CRUD.
-   Conversation list.
-   Manual conversation import.
-   Note CRUD.
-   Note editor.
-   Search.

Acceptance criteria:

-   User can create Python as a subject.
-   User can create Loops as a topic.
-   User can create and save a note.
-   The note remains after refresh.
-   Another user cannot read or modify it.

### Milestone 3 --- AI generation

Deliverables:

-   AI provider integration.
-   Server-side prompt templates.
-   Structured output schema.
-   Selected-message processing.
-   Note format selection.
-   Preview and editing.
-   Save generated note.

Acceptance criteria:

-   Only selected messages are sent for generation.
-   Invalid AI output is rejected safely.
-   Code examples are preserved.
-   User can edit before saving.
-   Saved note retains source references.

### Milestone 4 --- Chrome extension

Deliverables:

-   Manifest V3 extension.
-   ChatGPT page adapter.
-   Full conversation capture.
-   Selected-message capture.
-   Preview and confirmation.
-   Authenticated API communication.
-   Error and success states.

Acceptance criteria:

-   Extension recognizes a supported ChatGPT page.
-   User can capture the current conversation.
-   User can select individual messages.
-   Message order and code are preserved where supported.
-   No content is uploaded without explicit action.
-   Manual import remains available if extraction fails.

### Milestone 5 --- Integration and testing

Deliverables:

-   End-to-end workflow.
-   User-isolation tests.
-   Long-conversation tests.
-   Code-formatting tests.
-   API error handling.
-   Deletion behavior.
-   Basic deployment.

Acceptance criteria:

-   Capture → select → generate → edit → save works.
-   Notes can be found later.
-   Source conversation can be reopened.
-   Cross-user access is denied.
-   Large captures fail safely or are chunked.
-   AI outages do not corrupt original conversations.

------------------------------------------------------------------------

## 14. First implementation sprint

Do not start by building the AI engine or browser extension. Establish
the foundation first.

### Task checklist

-   [ ] Create a new project folder and Git repository.
-   [ ] Create the React + TypeScript frontend.
-   [ ] Create the Express + TypeScript backend.
-   [ ] Create and configure a PostgreSQL database.
-   [ ] Enable application-managed authentication.
-   [ ] Configure environment variables.
-   [ ] Implement backend JWT access-token verification.
-   [ ] Create a protected test endpoint.
-   [ ] Connect the frontend to the backend.
-   [ ] Build the dark dashboard shell.
-   [ ] Implement registration and login.
-   [ ] Add subject creation.
-   [ ] Add topic creation.
-   [ ] Add manual note creation and storage.
-   [ ] Test data isolation using two accounts.

### First milestone definition of done

The first milestone is complete when:

1.  A user can register.
2.  A user can sign in.
3.  A user can create a subject called Python.
4.  A user can create a topic called Loops.
5.  A user can create and save a simple note.
6.  The note is still available after refreshing.
7.  A second user cannot access the first user's note.
8.  Protected backend endpoints reject unauthenticated requests.

------------------------------------------------------------------------

## 15. Suggested Linux development setup

Use a supported current Node.js LTS release and npm. Verify installed
versions before starting.

``` bash
node --version
npm --version
git --version
```

Create the project directory:

``` bash
mkdir ai-learning-companion
cd ai-learning-companion

git init

mkdir frontend backend extension shared docs
```

A practical initial workspace:

``` text
ai-learning-companion/
├── frontend/
├── backend/
├── extension/
├── shared/
├── docs/
├── .gitignore
└── README.md
```

### Frontend setup

One possible starting point is Vite with React and TypeScript:

``` bash
cd frontend
npm create vite@latest web -- --template react-ts
cd web
npm install
npm run dev
```

### Backend setup

``` bash
cd ../../backend
npm init -y
npm install express cors dotenv jsonwebtoken argon2 pg zod
npm install -D @types/jsonwebtoken @types/pg
npm install -D typescript tsx @types/node @types/express @types/cors
npx tsc --init
```

Configure the backend TypeScript compiler and development scripts before
implementing routes.

### PostgreSQL setup

1.  Install PostgreSQL locally or provision a managed PostgreSQL database.
2.  Create a dedicated application database and least-privilege database role.
3.  Store the database connection string in a secret environment variable.
4.  Create initial migrations for users, refresh tokens, subjects, topics,
    conversations, messages, notes, source-message links, and capture jobs.
5.  Add indexes for `user_id`, foreign keys, and search fields.
6.  Implement password hashing and JWT signing/verification in the backend.
7.  Configure refresh-token rotation, expiry, and revocation.
8.  Keep JWT signing secrets and AI API keys on the server.

Do not commit private credentials. Use environment variables locally and
a managed secret store in production.

These commands establish a starting workspace; they are not the complete
application implementation.

------------------------------------------------------------------------

## 16. Environment configuration

Example backend `.env.example`:

``` env
PORT=5000
NODE_ENV=development

# AI provider key — set only in the backend environment
OPENAI_API_KEY=replace_with_local_secret

# PostgreSQL connection
DATABASE_URL=postgresql://stud_helper:replace_me@localhost:5432/stud_helper

# Authentication
JWT_SIGNING_SECRET=replace_with_a_long_random_secret
JWT_ISSUER=ai-learning-companion
JWT_AUDIENCE=ai-learning-companion-web
ACCESS_TOKEN_TTL_MINUTES=15
REFRESH_TOKEN_TTL_DAYS=30
```

Example frontend environment values should contain only the API base URL
and public application configuration.

The actual secret files and `.env` files must be excluded from Git.

------------------------------------------------------------------------

## 17. Suggested repository conventions

-   Use TypeScript for the React frontend, Express backend, and
    extension.
-   Keep business logic out of route handlers.
-   Validate API requests with shared schemas where practical.
-   Use consistent API error responses.
-   Keep ChatGPT extraction logic separate from extension UI.
-   Keep AI prompts versioned.
-   Keep AI output schemas versioned.
-   Add tests for authorization and data ownership early.
-   Use descriptive Git commits.
-   Document setup instructions in the repository README.

Suggested backend structure:

``` text
backend/src/
├── config/
│   ├── database.ts
│   ├── environment.ts
│   └── authentication.ts
├── middleware/
│   ├── authenticate.ts
│   ├── error-handler.ts
│   └── rate-limit.ts
├── routes/
│   ├── conversations.routes.ts
│   ├── notes.routes.ts
│   ├── subjects.routes.ts
│   └── search.routes.ts
├── controllers/
├── services/
│   ├── conversation.service.ts
│   ├── note.service.ts
│   └── ai.service.ts
├── validators/
├── app.ts
└── server.ts
```

------------------------------------------------------------------------

## 18. Risks and mitigations

  -----------------------------------------------------------------------
  Risk                                Mitigation
  ----------------------------------- -----------------------------------
  ChatGPT page structure changes      Isolated adapter, extraction tests,
                                      manual import fallback

  Very large conversations            Message subcollections, chunked
                                      capture, size limits

  AI omits useful details             Preserve source, preview, editable
                                      notes, source references

  AI generates incorrect explanations Validate output, flag uncertainty,
                                      keep source available

  API costs increase                  Process selected messages only,
                                      estimate usage, set limits

  Unauthorized data access            Verified application identity,
                                      user_id-scoped operations, security
                                      tests

  Duplicate captures                  Stable capture identifiers and
                                      idempotency checks

  AI provider unavailable             Preserve captured conversations and
                                      allow retry

  Malicious instructions inside       Treat captured content as untrusted
  captured text                       data

  Extension authentication complexity Use an explicit secure
                                      authorization flow
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 19. Future roadmap

### Version 2 --- Smarter knowledge base

-   Semantic search.
-   Retrieval-Augmented Generation (RAG).
-   Ask My Knowledge Base.
-   Related-topic suggestions.
-   Duplicate concept detection.
-   AI tutor grounded in saved notes.
-   Flashcards and quizzes.
-   Revision reminders.
-   Learning progress.

### Version 3 --- Multi-platform learning

-   Gemini and Claude capture adapters.
-   Mobile application.
-   Offline note access.
-   Cross-device synchronization.
-   Additional import formats.
-   Export to Markdown, PDF, and other formats.

### Possible future monetization

If the product is eventually offered to other users:

-   Free tier with limited AI processing.
-   Paid tier with higher processing limits.
-   Optional advanced AI features.
-   Personal knowledge-base storage plans.

Monetization should be considered only after the core product is useful
and its ongoing AI and storage costs are understood.

------------------------------------------------------------------------

## 20. Final product decisions

  Decision              Final specification
  --------------------- -------------------------------------------------
  Product               AI Learning Companion
  Initial AI platform   ChatGPT
  Main application      Web application
  Browser integration   Chrome Manifest V3 extension
  Capture               Full current conversation and selected messages
  AI processing         User chooses which messages to convert
  AI output             Structured, editable study notes
  Frontend              React + TypeScript
  Backend               Express.js + TypeScript
  Database              PostgreSQL
  Authentication        application-managed authentication
  AI integration        OpenAI API through backend
  Development OS        Linux
  UI style              Dark modern dashboard
  Mobile                Future version
  Other AI platforms    Future version

------------------------------------------------------------------------

## 21. Recommended immediate next steps

Build in this exact order:

1.  Create the project repository.
2.  Initialize the React frontend.
3.  Initialize the Express backend.
4.  Configure application-managed authentication and PostgreSQL.
5.  Implement secure token verification.
6.  Build the dashboard shell.
7.  Implement subjects and topics.
8.  Implement manual notes.
9.  Implement conversation storage.
10. Add AI generation from selected messages.
11. Build the ChatGPT Chrome extension.
12. Test the entire capture-to-note workflow.

**Do not attempt to build every feature at once.** Complete and test
each milestone before moving to the next.

## Final vision

The application should become a personal learning system that remembers
the useful knowledge a learner has collected from AI conversations.

A learner should be able to study a concept today, capture the important
explanations, organize them into notes, and return months later to
revise them in seconds.

**The product is not about saving conversations. It is about converting
conversations into lasting knowledge.**
