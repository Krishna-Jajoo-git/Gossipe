import express, { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { mediaPresignRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import * as mediaController from './media.controller';
import { accessMediaQuerySchema, presignMediaSchema } from './media.schema';

const router = Router();

router.use(requireAuth);

router.post(
  '/presign',
  mediaPresignRateLimiter,
  validate({ body: presignMediaSchema }),
  mediaController.presign
);
router.post('/:id/confirm', mediaController.confirm);
router.get(
  '/:id/access',
  validate({ query: accessMediaQuerySchema }),
  mediaController.access
);
router.post('/:id/view', mediaController.viewOnce);
router.get('/stats/overview', mediaController.stats);

router.put(
  '/local-upload/:key',
  express.raw({ type: '*/*', limit: '55mb' }),
  mediaController.localUpload
);
router.get('/local-download/:key', mediaController.localDownload);

export default router;

