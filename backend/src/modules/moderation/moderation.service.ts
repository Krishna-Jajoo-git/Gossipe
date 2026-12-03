import {
  CommunityRole,
  MemberStatus,
  ModerationActionType,
  ReportStatus,
} from '@prisma/client';
import { prisma } from '../../config/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';

export async function createReport(
  reporterId: string,
  input: {
    communityId: string;
    reportedIdentityId: string;
    messageId?: string | null;
    reason: string;
    description?: string;
  }
) {
  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId: reporterId, communityId: input.communityId } },
  });
  if (!membership || membership.status === MemberStatus.BANNED) {
    throw new ForbiddenError('Not a member of this community');
  }

  const targetIdentity = await prisma.anonymousIdentity.findUnique({
    where: { id: input.reportedIdentityId },
  });
  if (!targetIdentity || targetIdentity.communityId !== input.communityId) {
    throw new NotFoundError('Reported user identity not found in this community');
  }

  if (targetIdentity.userId === reporterId) {
    throw new BadRequestError('You cannot report yourself');
  }

  const report = await prisma.report.create({
    data: {
      reporterId,
      reportedUserId: targetIdentity.userId,
      messageId: input.messageId || null,
      communityId: input.communityId,
      reason: input.reason,
      description: input.description || null,
      status: ReportStatus.OPEN,
    },
    select: {
      id: true,
      communityId: true,
      reason: true,
      status: true,
      createdAt: true,
    },
  });

  return report;
}

export async function listCommunityReports(communityId: string) {
  const reports = await prisma.report.findMany({
    where: { communityId },
    include: {
      message: {
        select: { id: true, content: true, isDeleted: true, createdAt: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const userIds = Array.from(
    new Set(reports.flatMap((r) => [r.reporterId, r.reportedUserId]))
  );
  const identities = await prisma.anonymousIdentity.findMany({
    where: { communityId, userId: { in: userIds } },
    select: { id: true, userId: true, displayName: true, avatarColor: true },
  });
  const identityMap = new Map(identities.map((i) => [i.userId, i]));

  return reports.map((r) => {
    const reporterIdn = identityMap.get(r.reporterId);
    const reportedIdn = identityMap.get(r.reportedUserId);
    return {
      id: r.id,
      communityId: r.communityId,
      reason: r.reason,
      description: r.description,
      status: r.status,
      createdAt: r.createdAt,
      message: r.message,
      reporterIdentity: reporterIdn
        ? { id: reporterIdn.id, displayName: reporterIdn.displayName, avatarColor: reporterIdn.avatarColor }
        : null,
      reportedIdentity: reportedIdn
        ? { id: reportedIdn.id, displayName: reportedIdn.displayName, avatarColor: reportedIdn.avatarColor }
        : null,
    };
  });
}

export async function blockByIdentity(
  blockerId: string,
  targetIdentityId: string,
  communityId?: string
) {
  const target = await prisma.anonymousIdentity.findUnique({
    where: { id: targetIdentityId },
  });
  if (!target) throw new NotFoundError('User identity not found');
  if (target.userId === blockerId) {
    throw new BadRequestError('Cannot block yourself');
  }

  await prisma.block.upsert({
    where: {
      blockerId_blockedUserId: {
        blockerId,
        blockedUserId: target.userId,
      },
    },
    update: {},
    create: {
      blockerId,
      blockedUserId: target.userId,
      communityId: communityId ?? target.communityId,
    },
  });

  return { blockedIdentityId: target.id };
}

export async function unblockByIdentity(blockerId: string, targetIdentityId: string) {
  const target = await prisma.anonymousIdentity.findUnique({
    where: { id: targetIdentityId },
  });
  if (!target) throw new NotFoundError('User identity not found');

  await prisma.block.deleteMany({
    where: { blockerId, blockedUserId: target.userId },
  });
  return { unblockedIdentityId: target.id };
}

export async function executeModerationAction(
  actorId: string,
  input: {
    communityId: string;
    targetIdentityId?: string;
    messageId?: string;
    reportId?: string;
    actionType: ModerationActionType;
    reason?: string;
    muteHours?: number;
  }
) {
  const actorMembership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId: actorId, communityId: input.communityId } },
  });

  if (
    !actorMembership ||
    (actorMembership.role !== CommunityRole.ADMIN &&
      actorMembership.role !== CommunityRole.MODERATOR)
  ) {
    throw new ForbiddenError('Moderator or Admin permissions required');
  }

  const adminOnlyActions: ModerationActionType[] = [
    ModerationActionType.PROMOTE_MOD,
    ModerationActionType.DEMOTE_MOD,
    ModerationActionType.REMOVE_MEMBER,
    ModerationActionType.BAN,
    ModerationActionType.UNBAN,
  ];
  if (
    adminOnlyActions.includes(input.actionType) &&
    actorMembership.role !== CommunityRole.ADMIN
  ) {
    throw new ForbiddenError('Admin permissions required for this action');
  }

  let targetUserId: string | null = null;
  if (input.targetIdentityId) {
    const idn = await prisma.anonymousIdentity.findUnique({
      where: { id: input.targetIdentityId },
    });
    if (!idn || idn.communityId !== input.communityId) {
      throw new NotFoundError('Target identity not found in community');
    }
    targetUserId = idn.userId;
  }

  if (targetUserId === actorId) {
    throw new BadRequestError('Cannot perform moderation action on yourself');
  }

  return prisma.$transaction(async (tx) => {
    let expiresAt: Date | null = null;

    if (input.actionType === ModerationActionType.DELETE_MESSAGE) {
      if (!input.messageId) throw new BadRequestError('messageId is required');
      const msg = await tx.message.findUnique({ where: { id: input.messageId } });
      if (!msg || msg.communityId !== input.communityId) {
        throw new NotFoundError('Message not found in this community');
      }
      targetUserId = targetUserId ?? msg.senderId;
      await tx.message.update({
        where: { id: msg.id },
        data: { isDeleted: true, deletedAt: new Date(), content: '' },
      });
    } else if (input.actionType === ModerationActionType.MUTE) {
      if (!targetUserId) throw new BadRequestError('targetIdentityId is required');
      expiresAt = new Date(Date.now() + (input.muteHours ?? 24) * 60 * 60 * 1000);
      await tx.communityMember.update({
        where: { userId_communityId: { userId: targetUserId, communityId: input.communityId } },
        data: { status: MemberStatus.MUTED, mutedUntil: expiresAt },
      });
    } else if (input.actionType === ModerationActionType.UNMUTE) {
      if (!targetUserId) throw new BadRequestError('targetIdentityId is required');
      await tx.communityMember.update({
        where: { userId_communityId: { userId: targetUserId, communityId: input.communityId } },
        data: { status: MemberStatus.ACTIVE, mutedUntil: null },
      });
    } else if (input.actionType === ModerationActionType.BAN) {
      if (!targetUserId) throw new BadRequestError('targetIdentityId is required');
      await tx.communityMember.update({
        where: { userId_communityId: { userId: targetUserId, communityId: input.communityId } },
        data: { status: MemberStatus.BANNED },
      });
    } else if (input.actionType === ModerationActionType.UNBAN) {
      if (!targetUserId) throw new BadRequestError('targetIdentityId is required');
      await tx.communityMember.update({
        where: { userId_communityId: { userId: targetUserId, communityId: input.communityId } },
        data: { status: MemberStatus.ACTIVE },
      });
    } else if (input.actionType === ModerationActionType.PROMOTE_MOD) {
      if (!targetUserId) throw new BadRequestError('targetIdentityId is required');
      await tx.communityMember.update({
        where: { userId_communityId: { userId: targetUserId, communityId: input.communityId } },
        data: { role: CommunityRole.MODERATOR },
      });
    } else if (input.actionType === ModerationActionType.DEMOTE_MOD) {
      if (!targetUserId) throw new BadRequestError('targetIdentityId is required');
      await tx.communityMember.update({
        where: { userId_communityId: { userId: targetUserId, communityId: input.communityId } },
        data: { role: CommunityRole.MEMBER },
      });
    } else if (input.actionType === ModerationActionType.REMOVE_MEMBER) {
      if (!targetUserId) throw new BadRequestError('targetIdentityId is required');
      await tx.communityMember.delete({
        where: { userId_communityId: { userId: targetUserId, communityId: input.communityId } },
      });
    }

    if (input.reportId) {
      await tx.report.update({
        where: { id: input.reportId },
        data: { status: ReportStatus.RESOLVED },
      });
    }

    return tx.moderationAction.create({
      data: {
        communityId: input.communityId,
        actorId,
        targetUserId,
        messageId: input.messageId || null,
        reportId: input.reportId || null,
        actionType: input.actionType,
        reason: input.reason || null,
        expiresAt,
      },
      select: {
        id: true,
        actionType: true,
        reason: true,
        expiresAt: true,
        createdAt: true,
      },
    });
  });
}

export async function getModerationLogs(communityId: string) {
  const logs = await prisma.moderationAction.findMany({
    where: { communityId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  const userIds = Array.from(
    new Set(logs.flatMap((l) => [l.actorId, ...(l.targetUserId ? [l.targetUserId] : [])]))
  );
  const identities = await prisma.anonymousIdentity.findMany({
    where: { communityId, userId: { in: userIds } },
    select: { userId: true, displayName: true },
  });
  const idMap = new Map(identities.map((i) => [i.userId, i.displayName]));

  return logs.map((l) => ({
    id: l.id,
    actionType: l.actionType,
    reason: l.reason,
    expiresAt: l.expiresAt,
    createdAt: l.createdAt,
    actorName: idMap.get(l.actorId) ?? 'Moderator',
    targetName: l.targetUserId ? idMap.get(l.targetUserId) ?? 'Member' : null,
  }));
}

