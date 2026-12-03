import { z } from 'zod';

export const presignMediaSchema = z.object({
  mediaType: z.enum(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT']),
  mimeType: z.string().trim().min(3).max(120),
  fileSize: z.number().int().positive(),
  originalFilename: z.string().trim().min(1).max(255),
  retentionMode: z.enum(['NORMAL', 'VIEW_ONCE']).default('NORMAL'),
  communityId: z.string().uuid().optional(),
  conversationId: z.string().uuid().optional(),
  contentHash: z.string().trim().max(128).optional(),
});

export const accessMediaQuerySchema = z.object({
  disposition: z.enum(['inline', 'attachment']).default('inline'),
});

