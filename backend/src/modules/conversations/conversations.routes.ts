import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { messageRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createMessageSchema, paginationQuerySchema } from '../messages/messages.schema';
import * as conversationsController from './conversations.controller';
import { startConversationSchema } from './conversations.schema';

const router = Router();

router.use(requireAuth);

router.post(
  '/',
  validate({ body: startConversationSchema }),
  conversationsController.start
);
router.get('/', conversationsController.list);
router.get(
  '/:id/messages',
  validate({ query: paginationQuerySchema }),
  conversationsController.listMessages
);
router.post(
  '/:id/messages',
  messageRateLimiter,
  validate({ body: createMessageSchema }),
  conversationsController.sendMessage
);

export default router;

