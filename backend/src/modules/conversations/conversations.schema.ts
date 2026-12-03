import { z } from 'zod';

export const startConversationSchema = z.object({
  communityId: z.string().uuid(),
  targetIdentityId: z.string().uuid(),
});

