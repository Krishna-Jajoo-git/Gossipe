import { CommunityRole, MemberStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { objectStorage } from '../../config/r2';
import { generateInvitationCode, normalizeInvitationCode, sha256 } from '../../utils/crypto';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors';
import {
  createUniqueIdentityForMember,
  getAvailableAliasOptions,
} from '../identities/identities.service';

export async function createCommunity(
  creatorId: string,
  input: {
    name: string;
    collegeName: string;
    department: string;
    course: string;
    section?: string;
    description?: string;
  }
) {
  const initialInvite = generateInvitationCode();

  const result = await prisma.$transaction(async (tx) => {
    const community = await tx.community.create({
      data: {
        name: input.name,
        collegeName: input.collegeName,
        department: input.department,
        course: input.course,
        section: input.section || null,
        description: input.description || null,
        creatorId,
      },
    });

    await tx.communityMember.create({
      data: {
        userId: creatorId,
        communityId: community.id,
        role: CommunityRole.ADMIN,
        status: MemberStatus.ACTIVE,
      },
    });

    const identity = await createUniqueIdentityForMember(tx, creatorId, community.id);

    const invitation = await tx.invitationCode.create({
      data: {
        communityId: community.id,
        createdById: creatorId,
        codeHash: initialInvite.hash,
        codeHint: initialInvite.hint,
      },
    });

    return {
      community,
      identity: {
        id: identity.id,
        displayName: identity.displayName,
        avatarColor: identity.avatarColor,
      },
      initialInvitation: {
        id: invitation.id,
        code: initialInvite.raw,
        codeHint: invitation.codeHint,
      },
    };
  });

  return result;
}

export async function getUserCommunities(userId: string) {
  const memberships = await prisma.communityMember.findMany({
    where: {
      userId,
      status: { not: MemberStatus.BANNED },
    },
    include: {
      community: {
        include: {
          _count: {
            select: {
              members: { where: { status: { not: MemberStatus.BANNED } } },
              messages: { where: { isDeleted: false } },
            },
          },
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
  });

  const identities = await prisma.anonymousIdentity.findMany({
    where: {
      userId,
      communityId: { in: memberships.map((m) => m.communityId) },
    },
  });
  const identityByCommunity = new Map(identities.map((i) => [i.communityId, i]));

  return memberships.map((m) => {
    const identity = identityByCommunity.get(m.communityId);
    return {
      id: m.community.id,
      name: m.community.name,
      collegeName: m.community.collegeName,
      department: m.community.department,
      course: m.community.course,
      section: m.community.section,
      description: m.community.description,
      createdAt: m.community.createdAt,
      memberCount: m.community._count.members,
      messageCount: m.community._count.messages,
      myRole: m.role,
      myStatus: m.status,
      mutedUntil: m.mutedUntil,
      myIdentity: identity
        ? {
            id: identity.id,
            displayName: identity.displayName,
            avatarColor: identity.avatarColor,
          }
        : null,
    };
  });
}

export async function getCommunityDetails(userId: string, communityId: string) {
  const community = await prisma.community.findUnique({
    where: { id: communityId },
    include: {
      _count: {
        select: {
          members: { where: { status: { not: MemberStatus.BANNED } } },
        },
      },
    },
  });
  if (!community) {
    throw new NotFoundError('Community not found');
  }

  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!membership || membership.status === MemberStatus.BANNED) {
    throw new ForbiddenError('Not an active member of this community');
  }

  const identity = await prisma.anonymousIdentity.findUnique({
    where: { userId_communityId: { userId, communityId } },
    select: { id: true, displayName: true, avatarColor: true },
  });

  return {
    id: community.id,
    name: community.name,
    collegeName: community.collegeName,
    department: community.department,
    course: community.course,
    section: community.section,
    description: community.description,
    createdAt: community.createdAt,
    memberCount: community._count.members,
    myRole: membership.role,
    myStatus: membership.status,
    mutedUntil: membership.mutedUntil,
    myIdentity: identity,
  };
}

export async function updateCommunity(
  communityId: string,
  input: {
    name?: string;
    department?: string;
    course?: string;
    section?: string | null;
    description?: string | null;
  }
) {
  const updated = await prisma.community.update({
    where: { id: communityId },
    data: input,
    select: {
      id: true,
      name: true,
      collegeName: true,
      department: true,
      course: true,
      section: true,
      description: true,
      updatedAt: true,
    },
  });
  return updated;
}

export async function previewInvitation(rawCode: string) {
  const codeHash = sha256(normalizeInvitationCode(rawCode));
  const invitation = await prisma.invitationCode.findUnique({
    where: { codeHash },
    include: {
      community: {
        select: {
          id: true,
          name: true,
          collegeName: true,
          department: true,
          course: true,
          section: true,
          description: true,
          _count: {
            select: { members: { where: { status: { not: MemberStatus.BANNED } } } },
          },
        },
      },
    },
  });

  if (!invitation || !invitation.isActive) {
    throw new BadRequestError('Invalid or disabled invitation code', 'INVALID_INVITE');
  }
  if (invitation.expiresAt && invitation.expiresAt < new Date()) {
    throw new BadRequestError('This invitation code has expired', 'INVITE_EXPIRED');
  }
  if (invitation.maxUses !== null && invitation.usedCount >= invitation.maxUses) {
    throw new BadRequestError('This invitation code has reached its usage limit', 'INVITE_LIMIT');
  }

  const aliasOptions = await getAvailableAliasOptions(invitation.communityId, 3);

  return {
    community: {
      id: invitation.community.id,
      name: invitation.community.name,
      collegeName: invitation.community.collegeName,
      department: invitation.community.department,
      course: invitation.community.course,
      section: invitation.community.section,
      description: invitation.community.description,
      memberCount: invitation.community._count.members,
    },
    aliasOptions,
  };
}

export async function joinCommunityByCode(
  userId: string,
  rawCode: string,
  preferredAlias?: string
) {
  const codeHash = sha256(normalizeInvitationCode(rawCode));

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitationCode.findUnique({
      where: { codeHash },
      include: { community: true },
    });

    if (!invitation || !invitation.isActive) {
      throw new BadRequestError('Invalid or disabled invitation code', 'INVALID_INVITE');
    }
    if (invitation.expiresAt && invitation.expiresAt < new Date()) {
      throw new BadRequestError('This invitation code has expired', 'INVITE_EXPIRED');
    }
    if (invitation.maxUses !== null && invitation.usedCount >= invitation.maxUses) {
      throw new BadRequestError('This invitation code has reached its usage limit', 'INVITE_LIMIT');
    }

    const existingMembership = await tx.communityMember.findUnique({
      where: { userId_communityId: { userId, communityId: invitation.communityId } },
    });

    if (existingMembership) {
      if (existingMembership.status === MemberStatus.BANNED) {
        throw new ForbiddenError('You are banned from this community');
      }
      const identity = await createUniqueIdentityForMember(
        tx,
        userId,
        invitation.communityId,
        preferredAlias
      );
      return {
        alreadyMember: true,
        communityId: invitation.communityId,
        identity: {
          id: identity.id,
          displayName: identity.displayName,
          avatarColor: identity.avatarColor,
        },
      };
    }

    await tx.invitationCode.update({
      where: { id: invitation.id },
      data: { usedCount: { increment: 1 } },
    });

    await tx.communityMember.create({
      data: {
        userId,
        communityId: invitation.communityId,
        role: CommunityRole.MEMBER,
        status: MemberStatus.ACTIVE,
      },
    });

    const identity = await createUniqueIdentityForMember(
      tx,
      userId,
      invitation.communityId,
      preferredAlias
    );

    return {
      alreadyMember: false,
      communityId: invitation.communityId,
      identity: {
        id: identity.id,
        displayName: identity.displayName,
        avatarColor: identity.avatarColor,
      },
    };
  });
}

export async function leaveCommunity(userId: string, communityId: string) {
  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!membership) {
    throw new NotFoundError('You are not a member of this community');
  }

  if (membership.role === CommunityRole.ADMIN) {
    const otherAdmins = await prisma.communityMember.count({
      where: {
        communityId,
        role: CommunityRole.ADMIN,
        userId: { not: userId },
      },
    });
    if (otherAdmins === 0) {
      throw new BadRequestError(
        'Cannot leave community as the sole admin. Promote another member first.',
        'SOLE_ADMIN'
      );
    }
  }

  await prisma.communityMember.delete({
    where: { id: membership.id },
  });
}

export async function deleteCommunity(communityId: string) {
  const mediaObjects = await prisma.media.findMany({
    where: { communityId, deletionStatus: { not: 'DELETED' } },
    select: { storageKey: true, thumbnailKey: true },
  });

  await Promise.allSettled(
    mediaObjects.flatMap((m) => [
      objectStorage.deleteObject(m.storageKey),
      ...(m.thumbnailKey ? [objectStorage.deleteObject(m.thumbnailKey)] : []),
    ])
  );

  await prisma.community.delete({
    where: { id: communityId },
  });
}

export async function listCommunityMembers(communityId: string) {
  const members = await prisma.communityMember.findMany({
    where: {
      communityId,
      status: { not: MemberStatus.BANNED },
    },
    orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
  });

  const identities = await prisma.anonymousIdentity.findMany({
    where: {
      communityId,
      userId: { in: members.map((m) => m.userId) },
    },
  });
  const identityMap = new Map(identities.map((i) => [i.userId, i]));

  // NEVER expose userId, email, or fullName
  return members.map((m) => {
    const idn = identityMap.get(m.userId);
    return {
      memberId: m.id,
      role: m.role,
      status: m.status,
      mutedUntil: m.mutedUntil,
      joinedAt: m.joinedAt,
      identity: idn
        ? {
            id: idn.id,
            displayName: idn.displayName,
            avatarColor: idn.avatarColor,
          }
        : null,
    };
  });
}

