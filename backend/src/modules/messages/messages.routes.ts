import { Router } from 'express';
import { requireAuth, requireCommunityMember } from '../../middleware/auth';
import { messageRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import * as messagesController from './messages.controller';
import {
  createMessageSchema,
  editMessageSchema,
  paginationQuerySchema,
  toggleReactionSchema,
} from './messages.schema';

const router = Router();

router.use(requireAuth);

router.get(
  '/communities/:id/messages',
  requireCommunityMember(),
  validate({ query: paginationQuerySchema }),
  messagesController.listCommunityMessages
);

router.post(
  '/communities/:id/messages',
  requireCommunityMember(),
  messageRateLimiter,
  validate({ body: createMessageSchema }),
  messagesController.sendCommunityMessage
);

router.patch(
  '/messages/:id',
  validate({ body: editMessageSchema }),
  messagesController.edit
);

router.delete('/messages/:id', messagesController.remove);

router.post(
  '/messages/:id/reactions',
  validate({ body: toggleReactionSchema }),
  messagesController.react
);

export default router;

