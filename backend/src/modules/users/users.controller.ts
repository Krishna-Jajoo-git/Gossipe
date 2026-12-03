import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import * as usersService from './users.service';

export async function updateMe(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await usersService.updateProfile(req.user!.id, req.body);
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function updatePassword(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await usersService.changePassword(
      req.user!.id,
      req.body.currentPassword,
      req.body.newPassword
    );
    res.json({ success: true, data: { message: 'Password updated. Please log in again.' } });
  } catch (err) {
    next(err);
  }
}

export async function myIdentities(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identities = await usersService.getUserIdentities(req.user!.id);
    res.json({ success: true, data: { identities } });
  } catch (err) {
    next(err);
  }
}

