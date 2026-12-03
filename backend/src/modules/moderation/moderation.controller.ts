import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import * as moderationService from './moderation.service';

export async function fileReport(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const report = await moderationService.createReport(req.user!.id, req.body);
    res.status(201).json({ success: true, data: { report } });
  } catch (err) {
    next(err);
  }
}

export async function listReports(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reports = await moderationService.listCommunityReports(req.params.id as string);
    res.json({ success: true, data: { reports } });
  } catch (err) {
    next(err);
  }
}

export async function takeAction(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const action = await moderationService.executeModerationAction(req.user!.id, req.body);
    res.status(201).json({ success: true, data: { action } });
  } catch (err) {
    next(err);
  }
}

export async function listLogs(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const logs = await moderationService.getModerationLogs(req.params.id as string);
    res.json({ success: true, data: { logs } });
  } catch (err) {
    next(err);
  }
}

export async function blockUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await moderationService.blockByIdentity(
      req.user!.id,
      req.body.targetIdentityId,
      req.body.communityId
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function unblockUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await moderationService.unblockByIdentity(
      req.user!.id,
      req.body.targetIdentityId
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

