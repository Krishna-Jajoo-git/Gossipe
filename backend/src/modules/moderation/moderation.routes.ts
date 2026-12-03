import { CommunityRole } from '@prisma/client';
import { Router } from 'express';
import { requireAuth, requireCommunityMember } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as moderationController from './moderation.controller';
import {
  blockUserSchema,
  createReportSchema,
  moderationActionSchema,
} from './moderation.schema';

const router = Router();

router.use(requireAuth);

router.post('/reports', validate({ body: createReportSchema }), moderationController.fileReport);
router.get(
  '/communities/:id/reports',
  requireCommunityMember([CommunityRole.ADMIN, CommunityRole.MODERATOR]),
  moderationController.listReports
);
router.get(
  '/communities/:id/moderation-logs',
  requireCommunityMember([CommunityRole.ADMIN, CommunityRole.MODERATOR]),
  moderationController.listLogs
);
router.post(
  '/moderation/actions',
  validate({ body: moderationActionSchema }),
  moderationController.takeAction
);
router.post('/blocks', validate({ body: blockUserSchema }), moderationController.blockUser);
router.delete('/blocks', validate({ body: blockUserSchema }), moderationController.unblockUser);

export default router;

