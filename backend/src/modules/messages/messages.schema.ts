import { z } from 'zod';

export const createMessageSchema = z.object({
  content: z.string().trim().max(4000).default(''),
  replyToId: z.string().uuid().optional().nullable(),
  clientMessageId: z.string().trim().min(1).max(120).optional(),
  mediaId: z.string().uuid().optional(),
});

export const editMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message content cannot be empty').max(4000),
});

export const toggleReactionSchema = z.object({
  emoji: z.string().trim().min(1).max(16),
});

export const paginationQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});

