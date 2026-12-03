import { z } from 'zod';

export const createInvitationSchema = z.object({
  maxUses: z.number().int().positive().max(5000).optional().nullable(),
  expiresInHours: z.number().positive().max(24 * 365).optional().nullable(),
});

