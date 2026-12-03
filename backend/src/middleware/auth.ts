import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { CommunityRole, MemberStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  type: 'access';
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    role: string;
  };
  membership?: {
    id: string;
    communityId: string;
    role: CommunityRole;
    status: MemberStatus;
    mutedUntil: Date | null;
  };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (!decoded || decoded.type !== 'access' || !decoded.sub) {
    throw new UnauthorizedError('Invalid access token');
  }
  return decoded;
}

export function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  try {
    const authHeader = req.headers.authorization;
    const cookieToken = req.cookies?.accessToken as string | undefined;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : cookieToken;

    if (!token) {
      throw new UnauthorizedError('Authentication token missing');
    }

    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      next(err);
      return;
    }
    next(new UnauthorizedError('Invalid or expired access token'));
  }
}

export function requireCommunityMember(allowedRoles?: CommunityRole[]) {
  return async (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.user?.id;
      const communityId = (req.params.communityId || req.params.id) as string | undefined;

      if (!userId || !communityId) {
        throw new UnauthorizedError('Authentication and community context required');
      }

      const membership = await prisma.communityMember.findUnique({
        where: {
          userId_communityId: {
            userId,
            communityId,
          },
        },
      });

      if (!membership) {
        throw new ForbiddenError('You are not a member of this community');
      }

      if (membership.status === MemberStatus.BANNED) {
        throw new ForbiddenError('You are banned from this community');
      }

      if (allowedRoles && !allowedRoles.includes(membership.role)) {
        throw new ForbiddenError('Insufficient community permissions');
      }

      req.membership = {
        id: membership.id,
        communityId: membership.communityId,
        role: membership.role,
        status: membership.status,
        mutedUntil: membership.mutedUntil,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

