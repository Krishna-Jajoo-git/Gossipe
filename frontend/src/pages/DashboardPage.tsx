import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  KeyRound,
  Users,
  MessageSquare,
  MessageSquareLock,
  Copy,
  Check,
  X,
  Lock,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AppShell } from '../components/AppShell';
import { Badge, Button, Card, IdentityAvatar, Input } from '../components/ui';
import { useAuthStore } from '../stores/authStore';
import { CommunitySummary, ConversationDTO } from '../types';

export function DashboardPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isCreationLocked = import.meta.env.VITE_LOCK_COMMUNITY_CREATION === 'true';

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    collegeName: user?.collegeName || '',
    department: '',
    course: '',
    section: '',
    description: '',
  });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<{
    communityId: string;
    code: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const communitiesQuery = useQuery({
    queryKey: ['communities'],
    queryFn: async () => {
      const res = await apiClient.get('/communities');
      return res.data.data.communities as CommunitySummary[];
    },
  });

  const conversationsQuery = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const res = await apiClient.get('/conversations');
      return res.data.data.conversations as ConversationDTO[];
    },
  });

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await apiClient.post('/communities', createForm);
      const { community, initialInvitation } = res.data.data;
      setCreatedInvite({ communityId: community.id, code: initialInvitation.code });
      queryClient.invalidateQueries({ queryKey: ['communities'] });
    } catch (err) {
      setCreateError(getApiErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const copyCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AppShell>
      <div className="max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Your Classrooms</h1>
            <p className="text-sm text-muted">
              Switch between your anonymous class rooms or start a private DM.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <Link to="/join">
              <Button variant="outline">
                <KeyRound className="w-4 h-4" /> Join with Code
              </Button>
            </Link>
            <Button
              disabled={isCreationLocked}
              onClick={() => setShowCreate(true)}
              title={
                isCreationLocked
                  ? 'Community creation is locked for this instance'
                  : 'Create a new community'
              }
            >
              {isCreationLocked ? <Lock className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {isCreationLocked ? 'Create Locked' : 'Create Community'}
            </Button>
          </div>
        </div>

        {/* Joined Communities */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
            Joined Communities
          </h2>
          {communitiesQuery.isLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <Card key={n} className="p-5 h-44 animate-pulse bg-surface-alt/50" />
              ))}
            </div>
          ) : communitiesQuery.data?.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <p className="text-sm text-muted">
                You haven&apos;t joined any class communities yet.
              </p>
              <div className="flex justify-center gap-3">
                <Link to="/join">
                  <Button variant="outline">Join with Invite Code</Button>
                </Link>
                <Button
                  disabled={isCreationLocked}
                  onClick={() => setShowCreate(true)}
                  title={
                    isCreationLocked
                      ? 'Community creation is locked for this instance'
                      : 'Create a new class'
                  }
                >
                  {isCreationLocked ? (
                    <>
                      <Lock className="w-4 h-4" /> Create Locked
                    </>
                  ) : (
                    'Create a Class'
                  )}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {communitiesQuery.data?.map((c) => (
                <Card
                  key={c.id}
                  className="p-5 flex flex-col justify-between gap-4 hover:border-violet-500/40 transition-all"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-base line-clamp-1">{c.name}</h3>
                        <p className="text-xs text-muted">
                          {c.course} {c.section ? `• Sec ${c.section}` : ''} • {c.department}
                        </p>
                      </div>
                      <Badge variant={c.myRole === 'ADMIN' ? 'accent' : 'default'}>
                        {c.myRole}
                      </Badge>
                    </div>
                    {c.description && (
                      <p className="text-xs text-muted line-clamp-2">{c.description}</p>
                    )}
                  </div>

                  <div className="space-y-3 pt-2 border-t border-subtle">
                    {c.myIdentity && (
                      <div className="flex items-center gap-2 text-xs">
                        <IdentityAvatar
                          displayName={c.myIdentity.displayName}
                          color={c.myIdentity.avatarColor}
                          size="sm"
                        />
                        <span className="text-muted">You are</span>
                        <span className="font-semibold text-violet-400">
                          {c.myIdentity.displayName}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" /> {c.memberCount} members
                      </span>
                      <Button
                        size="sm"
                        onClick={() => navigate(`/communities/${c.id}`)}
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Open Chat
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Recent DMs */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              Recent Anonymous DMs
            </h2>
            <Link to="/dm" className="text-xs text-violet-400 hover:underline">
              View all
            </Link>
          </div>
          {conversationsQuery.data && conversationsQuery.data.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {conversationsQuery.data.slice(0, 3).map((conv) => (
                <Card
                  key={conv.id}
                  className="p-4 flex items-center justify-between gap-3 hover:border-violet-500/40 cursor-pointer"
                >
                  <Link
                    to={`/dm?id=${conv.id}`}
                    className="flex items-center gap-3 flex-1 min-w-0"
                  >
                    {conv.peerIdentity && (
                      <IdentityAvatar
                        displayName={conv.peerIdentity.displayName}
                        color={conv.peerIdentity.avatarColor}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">
                        {conv.peerIdentity?.displayName || 'Classmate'}
                      </div>
                      <div className="text-xs text-muted truncate">
                        {conv.lastMessage?.content || `In ${conv.community.name}`}
                      </div>
                    </div>
                  </Link>
                  <MessageSquareLock className="w-4 h-4 text-muted shrink-0" />
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-5 text-xs text-muted">
              No private conversations yet. Click any classmate&apos;s message in a room to start an anonymous DM.
            </Card>
          )}
        </section>
      </div>

      {/* Create Community Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Create a Class Community</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setShowCreate(false);
                  setCreatedInvite(null);
                }}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {createdInvite ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                  <div className="text-sm font-semibold text-emerald-400">
                    Community created! Share this invite code with your classmates:
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-surface p-3 rounded-lg border border-subtle">
                    <code className="font-mono text-base font-bold text-violet-400">
                      {createdInvite.code}
                    </code>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => copyCode(createdInvite.code)}
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                </div>
                <Button
                  className="w-full"
                  onClick={() => navigate(`/communities/${createdInvite.communityId}`)}
                >
                  Enter Community Chat
                </Button>
              </div>
            ) : (
              <form onSubmit={handleCreateCommunity} className="space-y-3">
                {createError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                    {createError}
                  </div>
                )}
                <Input
                  required
                  placeholder="Community Name (e.g. CS301 Operating Systems)"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                />
                <Input
                  required
                  placeholder="College Name"
                  value={createForm.collegeName}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, collegeName: e.target.value })
                  }
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    required
                    placeholder="Department (e.g. CSE)"
                    value={createForm.department}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, department: e.target.value })
                    }
                  />
                  <Input
                    required
                    placeholder="Course / Class (e.g. B.Tech)"
                    value={createForm.course}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, course: e.target.value })
                    }
                  />
                </div>
                <Input
                  placeholder="Section (optional, e.g. A)"
                  value={createForm.section}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, section: e.target.value })
                  }
                />
                <Input
                  placeholder="Description (optional)"
                  value={createForm.description}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, description: e.target.value })
                  }
                />
                <Button type="submit" className="w-full" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Community'}
                </Button>
              </form>
            )}
          </Card>
        </div>
      )}
    </AppShell>
  );
}

