import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { generateOpaqueToken, sha256 } from '../../utils/crypto';
import { ConflictError, UnauthorizedError } from '../../utils/errors';
import { LoginInput, RegisterInput } from './auth.schema';

const BCRYPT_ROUNDS = 12;

function signAccessToken(userId: string, role: string): string {
  return jwt.sign(
    { sub: userId, role, type: 'access' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

function getRefreshExpiryDate(): Date {
  const date = new Date();
  date.setDate(date.getDate() + env.JWT_REFRESH_EXPIRES_DAYS);
  return date;
}

export async function registerUser(
  input: RegisterInput,
  meta: { userAgent?: string; ipAddress?: string }
) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const isVerifiedCollege = input.email.endsWith('.edu') || input.email.includes('.edu.');

  const user = await prisma.user.create({
    data: {
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      collegeName: input.collegeName,
      isVerifiedCollege,
    },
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

  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = generateOpaqueToken(48);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: getRefreshExpiryDate(),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    },
  });

  return { user, accessToken, refreshToken };
}

export async function loginUser(
  input: LoginInput,
  meta: { userAgent?: string; ipAddress?: string }
) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = generateOpaqueToken(48);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: getRefreshExpiryDate(),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    },
  });

  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      collegeName: user.collegeName,
      isVerifiedCollege: user.isVerifiedCollege,
      role: user.role,
      createdAt: user.createdAt,
    },
    accessToken,
    refreshToken,
  };
}

export async function refreshSession(
  rawRefreshToken: string,
  meta: { userAgent?: string; ipAddress?: string }
) {
  if (!rawRefreshToken) {
    throw new UnauthorizedError('Refresh token missing');
  }

  const tokenHash = sha256(rawRefreshToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          collegeName: true,
          isVerifiedCollege: true,
          role: true,
          createdAt: true,
        },
      },
    },
  });

  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    if (existing && existing.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    throw new UnauthorizedError('Refresh token invalid or expired');
  }

  const newRefreshToken = generateOpaqueToken(48);
  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: existing.userId,
        tokenHash: sha256(newRefreshToken),
        expiresAt: getRefreshExpiryDate(),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      },
    }),
  ]);

  const accessToken = signAccessToken(existing.user.id, existing.user.role);
  return {
    user: existing.user,
    accessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutSession(rawRefreshToken?: string) {
  if (!rawRefreshToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(rawRefreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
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
  if (!user) {
    throw new UnauthorizedError('User not found');
  }
  return user;
}

