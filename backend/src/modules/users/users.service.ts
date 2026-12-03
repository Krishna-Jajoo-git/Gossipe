import bcrypt from 'bcrypt';
import { prisma } from '../../config/prisma';
import { BadRequestError, NotFoundError } from '../../utils/errors';

export async function updateProfile(
  userId: string,
  data: { fullName?: string; collegeName?: string }
) {
  return prisma.user.update({
    where: { id: userId },
    data,
    select: {
      id: true,
      fullName: true,
      email: true,
      collegeName: true,
      isVerifiedCollege: true,
      role: true,
      createdAt: true,
    },
  });
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User not found');

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new BadRequestError('Current password is incorrect', 'INVALID_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
}

export async function getUserIdentities(userId: string) {
  const identities = await prisma.anonymousIdentity.findMany({
    where: { userId },
    include: {
      community: {
        select: {
          id: true,
          name: true,
          collegeName: true,
          course: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return identities.map((i) => ({
    id: i.id,
    displayName: i.displayName,
    avatarColor: i.avatarColor,
    community: i.community,
    createdAt: i.createdAt,
  }));
}

