export interface User {
  id: string;
  fullName: string;
  email: string;
  collegeName: string;
  isVerifiedCollege: boolean;
  role: 'USER' | 'SYSTEM_ADMIN';
  createdAt: string;
}

export interface AnonymousIdentity {
  id: string;
  displayName: string;
  avatarColor: string;
  communityId?: string;
  createdAt?: string;
}

export type CommunityRole = 'ADMIN' | 'MODERATOR' | 'MEMBER';
export type MemberStatus = 'ACTIVE' | 'MUTED' | 'BANNED';

export interface CommunitySummary {
  id: string;
  name: string;
  collegeName: string;
  department: string;
  course: string;
  section: string | null;
  description: string | null;
  createdAt: string;
  memberCount: number;
  messageCount?: number;
  myRole: CommunityRole;
  myStatus: MemberStatus;
  mutedUntil: string | null;
  myIdentity: AnonymousIdentity | null;
}

export interface CommunityMemberDTO {
  memberId: string;
  role: CommunityRole;
  status: MemberStatus;
  mutedUntil: string | null;
  joinedAt: string;
  identity: AnonymousIdentity | null;
}

export interface InvitationDTO {
  id: string;
  code?: string;
  codeHint: string;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export type MediaType = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
export type RetentionMode = 'NORMAL' | 'VIEW_ONCE';
export type MediaStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'DELETED';

export interface MessageMediaDTO {
  id: string;
  mediaType: MediaType;
  mimeType: string;
  fileSize: number;
  originalFilename: string;
  retentionMode: RetentionMode;
  status: MediaStatus;
  expiresAt: string;
  hasViewed: boolean;
}

export interface MessageDTO {
  id: string;
  clientMessageId: string | null;
  communityId: string | null;
  conversationId: string | null;
  content: string;
  isEdited: boolean;
  editedAt: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  createdAt: string;
  isOwn: boolean;
  identity: AnonymousIdentity;
  replyTo: {
    id: string;
    content: string;
    isDeleted: boolean;
    identity: AnonymousIdentity;
  } | null;
  reactions: Array<{
    emoji: string;
    count: number;
    reactedByMe: boolean;
  }>;
  media: MessageMediaDTO | null;
}

export interface ConversationDTO {
  id: string;
  community: { id: string; name: string };
  myIdentity: AnonymousIdentity | null;
  peerIdentity: AnonymousIdentity | null;
  isBlocked: boolean;
  lastMessage: {
    id: string;
    content: string;
    createdAt: string;
  } | null;
  updatedAt: string;
}

export interface ReportDTO {
  id: string;
  communityId: string;
  reason: string;
  description: string | null;
  status: 'OPEN' | 'REVIEWED' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
  message: {
    id: string;
    content: string;
    isDeleted: boolean;
    createdAt: string;
  } | null;
  reporterIdentity: AnonymousIdentity | null;
  reportedIdentity: AnonymousIdentity | null;
}

export interface MediaStatsDTO {
  totalObjects: number;
  totalStorageBytes: number;
  uploadedLast24h: number;
  expiredCount: number;
  pendingDeletionCount: number;
  failedDeletionCount: number;
}

