import { z } from 'zod';

export const createReportSchema = z.object({
  communityId: z.string().uuid(),
  reportedIdentityId: z.string().uuid(),
  messageId: z.string().uuid().optional().nullable(),
  reason: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).optional(),
});

export const blockUserSchema = z.object({
  communityId: z.string().uuid().optional(),
  targetIdentityId: z.string().uuid(),
});

export const moderationActionSchema = z.object({
  communityId: z.string().uuid(),
  targetIdentityId: z.string().uuid().optional(),
  messageId: z.string().uuid().optional(),
  reportId: z.string().uuid().optional(),
  actionType: z.enum([
    'DELETE_MESSAGE',
    'MUTE',
    'UNMUTE',
    'BAN',
    'UNBAN',
    'PROMOTE_MOD',
    'DEMOTE_MOD',
    'REMOVE_MEMBER',
  ]),
  reason: z.string().trim().max(500).optional(),
  muteHours: z.number().int().min(1).max(720).optional(),
});

