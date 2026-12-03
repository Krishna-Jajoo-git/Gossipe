import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import * as invitationsService from './invitations.service';

export async function create(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const invitation = await invitationsService.createInvitation(
      req.params.id as string,
      req.user!.id,
      req.body
    );
    res.status(201).json({ success: true, data: { invitation } });
  } catch (err) {
    next(err);
  }
}

export async function list(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const invitations = await invitationsService.listInvitations(req.params.id as string);
    res.json({ success: true, data: { invitations } });
  } catch (err) {
    next(err);
  }
}

export async function regenerate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const invitation = await invitationsService.regenerateInvitation(
      req.params.id as string,
      req.user!.id
    );
    res.status(201).json({ success: true, data: { invitation } });
  } catch (err) {
    next(err);
  }
}

export async function remove(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await invitationsService.disableInvitation(
      req.params.id as string,
      req.user!.id
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

