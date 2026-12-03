import { NextFunction, Response } from 'express';
import { env } from '../../config/env';
import { AuthenticatedRequest } from '../../middleware/auth';
import { ForbiddenError } from '../../utils/errors';
import * as communitiesService from './communities.service';

export async function create(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (env.LOCK_COMMUNITY_CREATION) {
      throw new ForbiddenError(
        'Community creation is locked for this instance',
        'COMMUNITY_CREATION_LOCKED'
      );
    }
    const result = await communitiesService.createCommunity(req.user!.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listMine(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const communities = await communitiesService.getUserCommunities(req.user!.id);
    res.json({ success: true, data: { communities } });
  } catch (err) {
    next(err);
  }
}

export async function getOne(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const community = await communitiesService.getCommunityDetails(
      req.user!.id,
      req.params.id as string
    );
    res.json({ success: true, data: { community } });
  } catch (err) {
    next(err);
  }
}

export async function update(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const community = await communitiesService.updateCommunity(
      req.params.id as string,
      req.body
    );
    res.json({ success: true, data: { community } });
  } catch (err) {
    next(err);
  }
}

export async function previewInvite(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const preview = await communitiesService.previewInvitation(req.body.code);
    res.json({ success: true, data: preview });
  } catch (err) {
    next(err);
  }
}

export async function join(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await communitiesService.joinCommunityByCode(
      req.user!.id,
      req.body.code,
      req.body.preferredAlias
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function leave(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await communitiesService.leaveCommunity(req.user!.id, req.params.id as string);
    res.json({ success: true, data: { message: 'Left community' } });
  } catch (err) {
    next(err);
  }
}

export async function listMembers(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const members = await communitiesService.listCommunityMembers(req.params.id as string);
    res.json({ success: true, data: { members } });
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
    await communitiesService.deleteCommunity(req.params.id as string);
    res.json({ success: true, data: { message: 'Community deleted' } });
  } catch (err) {
    next(err);
  }
}

