import { z } from 'zod';

export const createCommunitySchema = z.object({
  name: z.string().trim().min(3, 'Community name must be at least 3 characters').max(100),
  collegeName: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(100),
  course: z.string().trim().min(2).max(100),
  section: z.string().trim().max(40).optional(),
  description: z.string().trim().max(500).optional(),
});

export const updateCommunitySchema = z.object({
  name: z.string().trim().min(3).max(100).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  course: z.string().trim().min(2).max(100).optional(),
  section: z.string().trim().max(40).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
});

export const joinCommunitySchema = z.object({
  code: z.string().trim().min(4, 'Invitation code is required').max(64),
  preferredAlias: z
    .string()
    .trim()
    .regex(/^[A-Za-z]+_[0-9]{2,4}$/, 'Invalid alias format')
    .optional(),
});

export const previewInviteSchema = z.object({
  code: z.string().trim().min(4).max(64),
});

