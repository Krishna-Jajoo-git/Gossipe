import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as usersController from './users.controller';
import { changePasswordSchema, updateProfileSchema } from './users.schema';

const router = Router();

router.use(requireAuth);
router.patch('/me', validate({ body: updateProfileSchema }), usersController.updateMe);
router.post('/me/password', validate({ body: changePasswordSchema }), usersController.updatePassword);
router.get('/me/identities', usersController.myIdentities);

export default router;

