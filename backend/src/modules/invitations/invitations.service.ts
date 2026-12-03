import { prisma } from '../../config/prisma';
import { generateInvitationCode } from '../../utils/crypto';
import { ForbiddenError, NotFoundError } from '../../utils/errors';

export async function createInvitation(
  communityId: string,
  createdById: string,
  input: { maxUses?: number | null; expiresInHours?: number | null }
) {
  const generated = generateInvitationCode();
  const expiresAt = input.expiresInHours
    ? new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000)
    : null;

  const invitation = await prisma.invitationCode.create({
    data: {
      communityId,
      createdById,
      codeHash: generated.hash,
      codeHint: generated.hint,
      maxUses: input.maxUses ?? null,
      expiresAt,
      isActive: true,
    },
  });

  return {
    id: invitation.id,
    code: generated.raw,
    codeHint: invitation.codeHint,
    maxUses: invitation.maxUses,
    usedCount: invitation.usedCount,
    expiresAt: invitation.expiresAt,
    isActive: invitation.isActive,
    createdAt: invitation.createdAt,
  };
}

export async function listInvitations(communityId: string) {
  return prisma.invitationCode.findMany({
    where: { communityId },
    select: {
      id: true,
      codeHint: true,
      maxUses: true,
      usedCount: true,
      expiresAt: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function disableInvitation(invitationId: string, userId: string) {
  const invitation = await prisma.invitationCode.findUnique({
    where: { id: invitationId },
  });
  if (!invitation) throw new NotFoundError('Invitation not found');

  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId, communityId: invitation.communityId } },
  });
  if (!membership || membership.role !== 'ADMIN') {
    throw new ForbiddenError('Only community admins can disable invitations');
  }

  return prisma.invitationCode.update({
    where: { id: invitationId },
    data: { isActive: false },
    select: { id: true, isActive: true },
  });
}

export async function regenerateInvitation(communityId: string, createdById: string) {
  await prisma.invitationCode.updateMany({
    where: { communityId, isActive: true },
    data: { isActive: false },
  });
  return createInvitation(communityId, createdById, {});
}

