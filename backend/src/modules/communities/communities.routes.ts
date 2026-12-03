import { CommunityRole } from '@prisma/client';
import { Router } from 'express';
import { requireAuth, requireCommunityMember } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as communitiesController from './communities.controller';
import {
  createCommunitySchema,
  joinCommunitySchema,
  previewInviteSchema,
  updateCommunitySchema,
} from './communities.schema';

const router = Router();

router.use(requireAuth);

router.post('/', validate({ body: createCommunitySchema }), communitiesController.create);
router.get('/', communitiesController.listMine);
router.post('/preview-invite', validate({ body: previewInviteSchema }), communitiesController.previewInvite);
router.post('/join', validate({ body: joinCommunitySchema }), communitiesController.join);

router.get('/:id', requireCommunityMember(), communitiesController.getOne);
router.patch(
  '/:id',
  requireCommunityMember([CommunityRole.ADMIN]),
  validate({ body: updateCommunitySchema }),
  communitiesController.update
);
router.delete(
  '/:id',
  requireCommunityMember([CommunityRole.ADMIN]),
  communitiesController.remove
);
router.post('/:id/leave', requireCommunityMember(), communitiesController.leave);
router.get('/:id/members', requireCommunityMember(), communitiesController.listMembers);

export default router;

