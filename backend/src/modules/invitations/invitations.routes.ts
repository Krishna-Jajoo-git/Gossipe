import { CommunityRole } from '@prisma/client';
import { Router } from 'express';
import { requireAuth, requireCommunityMember } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as invitationsController from './invitations.controller';
import { createInvitationSchema } from './invitations.schema';

const router = Router();

router.use(requireAuth);

router.post(
  '/communities/:id/invitations',
  requireCommunityMember([CommunityRole.ADMIN]),
  validate({ body: createInvitationSchema }),
  invitationsController.create
);

router.post(
  '/communities/:id/invitations/regenerate',
  requireCommunityMember([CommunityRole.ADMIN]),
  invitationsController.regenerate
);

router.get(
  '/communities/:id/invitations',
  requireCommunityMember([CommunityRole.ADMIN]),
  invitationsController.list
);

router.delete('/invitations/:id', invitationsController.remove);

export default router;

