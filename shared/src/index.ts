import { z } from 'zod';

// ---- Auth ----
export const RegisterSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(100).optional(),
});

export const LoginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
  clientType: z.enum(['web', 'extension']).default('web'),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;

export interface UserDTO {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: string;
}

export interface SessionDTO {
  id: string;
  clientType: 'web' | 'extension';
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

// ---- Subjects & Topics ----
export const SubjectInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).nullable().optional(),
});

export const TopicInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).nullable().optional(),
});

export type SubjectInput = z.infer<typeof SubjectInputSchema>;
export type TopicInput = z.infer<typeof TopicInputSchema>;

export interface SubjectDTO {
  id: string;
  name: string;
  description: string | null;
  topicCount?: number;
  noteCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TopicDTO {
  id: string;
  subjectId: string;
  name: string;
  description: string | null;
  noteCount?: number;
  createdAt: string;
  updatedAt: string;
}

// ---- Conversations & Messages ----
export const MessageRoleSchema = z.enum(['user', 'assistant', 'system']);

export const CapturedMessageInputSchema = z.object({
  externalId: z.string().trim().min(1).max(200).optional(),
  role: MessageRoleSchema,
  content: z.string().min(1).max(100_000),
  sequence: z.number().int().min(0),
  contentType: z.enum(['markdown', 'text']).default('markdown'),
});

export const CaptureConversationSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  source: z.enum(['chatgpt', 'manual_import']).default('chatgpt'),
  externalConversationId: z.string().trim().max(255).optional(),
  originalUrl: z.string().trim().url().max(1000).optional().or(z.literal('')),
  captureMode: z.enum(['full', 'selected', 'manual']).default('full'),
  messages: z.array(CapturedMessageInputSchema).min(1).max(2000),
});

export const ManualImportSchema = z.object({
  title: z.string().trim().min(1).max(300),
  rawText: z.string().trim().min(1).max(300_000),
});

export type CapturedMessageInput = z.infer<typeof CapturedMessageInputSchema>;
export type CaptureConversationInput = z.infer<typeof CaptureConversationSchema>;
export type ManualImportInput = z.infer<typeof ManualImportSchema>;

export interface ConversationDTO {
  id: string;
  title: string;
  source: string;
  externalConversationId: string | null;
  originalUrl: string | null;
  capturedAt: string;
  messageCount: number;
  noteCount?: number;
  status: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  externalId: string | null;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sequence: number;
  capturedAt: string;
  contentType: string;
}

// ---- AI Note Formats & Structured Content ----
export const NoteFormatSchema = z.enum([
  'quick_revision',
  'detailed',
  'code_focused',
  'exam_prep',
  'custom',
]);

export type NoteFormat = z.infer<typeof NoteFormatSchema>;

export const NoteSectionSchema = z.object({
  heading: z.string().min(1).max(200),
  content: z.string().min(1).max(200_000),
  sourceMessageIds: z.array(z.string()).nullish().transform((v) => v ?? []),
});

export const NoteCodeExampleSchema = z.object({
  language: z.string().max(60).nullish().transform((v) => v || 'text'),
  code: z.string().min(1).max(30_000),
  explanation: z.string().max(5_000).nullish().transform((v) => v ?? ''),
  expectedOutput: z.string().max(5_000).nullish().transform((v) => v ?? undefined),
  sourceMessageIds: z.array(z.string()).nullish().transform((v) => v ?? []),
});

export const StructuredNoteContentSchema = z.object({
  schemaVersion: z.number().int().nullish().transform((v) => v ?? 1),
  overview: z.string().max(5_000).nullish().transform((v) => v ?? ''),
  definitions: z
    .array(
      z.object({
        term: z.string().min(1).max(200),
        definition: z.string().min(1).max(2_000),
      }),
    )
    .nullish()
    .transform((v) => v ?? []),
  sections: z.array(NoteSectionSchema).nullish().transform((v) => v ?? []),
  codeExamples: z.array(NoteCodeExampleSchema).nullish().transform((v) => v ?? []),
  commonMistakes: z.array(z.string().max(2_000)).nullish().transform((v) => v ?? []),
  troubleshooting: z.array(z.string().max(2_000)).nullish().transform((v) => v ?? []),
  revisionPoints: z.array(z.string().max(2_000)).nullish().transform((v) => v ?? []),
  uncertainties: z.array(z.string().max(2_000)).nullish().transform((v) => v ?? []),
});

export const GeneratedNoteDraftSchema = z.object({
  schemaVersion: z.number().int().nullish().transform((v) => v ?? 1),
  title: z.string().trim().min(1).max(300),
  content: StructuredNoteContentSchema,
});

export type StructuredNoteContent = z.infer<typeof StructuredNoteContentSchema>;
export type GeneratedNoteDraft = z.infer<typeof GeneratedNoteDraftSchema>;

export const GenerateNoteRequestSchema = z.object({
  conversationId: z.string().uuid(),
  selectedMessageIds: z.array(z.string().uuid()).min(1).max(2_000),
  noteType: NoteFormatSchema.default('quick_revision'),
  customInstructions: z.string().trim().max(2_000).optional(),
  includeHelpfulContext: z.boolean().default(true),
});

export const SaveNoteSchema = z.object({
  title: z.string().trim().min(1).max(300),
  subjectId: z.string().uuid().nullable().optional(),
  topicId: z.string().uuid().nullable().optional(),
  sourceConversationId: z.string().uuid().nullable().optional(),
  sourceMessageIds: z.array(z.string().uuid()).default([]),
  noteType: NoteFormatSchema.default('detailed'),
  content: StructuredNoteContentSchema,
  isBookmarked: z.boolean().optional(),
});

export const UpdateNoteSchema = SaveNoteSchema.partial();

export type GenerateNoteRequest = z.infer<typeof GenerateNoteRequestSchema>;
export type SaveNoteInput = z.infer<typeof SaveNoteSchema>;
export type UpdateNoteInput = z.infer<typeof UpdateNoteSchema>;

export interface NoteDTO {
  id: string;
  subjectId: string | null;
  subjectName?: string | null;
  topicId: string | null;
  topicName?: string | null;
  sourceConversationId: string | null;
  sourceConversationTitle?: string | null;
  sourceMessageIds: string[];
  title: string;
  noteType: NoteFormat;
  content: StructuredNoteContent;
  isBookmarked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SearchResultDTO {
  notes: NoteDTO[];
  conversations: ConversationDTO[];
  subjects: SubjectDTO[];
  topics: TopicDTO[];
}
