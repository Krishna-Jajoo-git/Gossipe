import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { generateAliasCandidate, generateAliasOptions } from '../../utils/alias';
import { ConflictError, NotFoundError } from '../../utils/errors';

export async function createUniqueIdentityForMember(
  tx: Prisma.TransactionClient,
  userId: string,
  communityId: string,
  preferredDisplayName?: string
) {
  const existing = await tx.anonymousIdentity.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (existing) return existing;

  if (preferredDisplayName) {
    const taken = await tx.anonymousIdentity.findUnique({
      where: {
        communityId_displayName: { communityId, displayName: preferredDisplayName },
      },
    });
    if (!taken) {
      const { avatarColor } = generateAliasCandidate();
      return tx.anonymousIdentity.create({
        data: { userId, communityId, displayName: preferredDisplayName, avatarColor },
      });
    }
  }

  for (let attempt = 0; attempt < 15; attempt++) {
    const candidate = generateAliasCandidate();
    const taken = await tx.anonymousIdentity.findUnique({
      where: {
        communityId_displayName: { communityId, displayName: candidate.displayName },
      },
    });
    if (!taken) {
      return tx.anonymousIdentity.create({
        data: {
          userId,
          communityId,
          displayName: candidate.displayName,
          avatarColor: candidate.avatarColor,
        },
      });
    }
  }

  throw new ConflictError('Could not allocate a unique anonymous identity; please try again');
}

export async function getAvailableAliasOptions(communityId: string, count = 3) {
  const options: Array<{ displayName: string; avatarColor: string }> = [];
  for (let i = 0; i < 5 && options.length < count; i++) {
    const batch = generateAliasOptions(count);
    const existing = await prisma.anonymousIdentity.findMany({
      where: {
        communityId,
        displayName: { in: batch.map((b) => b.displayName) },
      },
      select: { displayName: true },
    });
    const takenSet = new Set(existing.map((e) => e.displayName));
    for (const item of batch) {
      if (!takenSet.has(item.displayName) && !options.some((o) => o.displayName === item.displayName)) {
        options.push(item);
        if (options.length >= count) break;
      }
    }
  }
  return options;
}

export async function getIdentityForUserInCommunity(userId: string, communityId: string) {
  const identity = await prisma.anonymousIdentity.findUnique({
    where: { userId_communityId: { userId, communityId } },
    select: {
      id: true,
      displayName: true,
      avatarColor: true,
      communityId: true,
      createdAt: true,
    },
  });
  if (!identity) {
    throw new NotFoundError('Anonymous identity not found for this community');
  }
  return identity;
}

