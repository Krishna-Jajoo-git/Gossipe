import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  KeyRound,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  LogOut,
  Shield,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AppShell } from '../components/AppShell';
import { Badge, Button, Card, IdentityAvatar, Input } from '../components/ui';
import { CommunityMemberDTO, CommunitySummary, InvitationDTO } from '../types';

export function CommunitySettingsPage() {
  const { id: communityId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [newInviteCode, setNewInviteCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [desc, setDesc] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const communityQuery = useQuery({
    queryKey: ['community', communityId],
    queryFn: async () => {
      const res = await apiClient.get(`/communities/${communityId}`);
      const c = res.data.data.community as CommunitySummary;
      setDesc(c.description || '');
      return c;
    },
    enabled: Boolean(communityId),
  });

  const membersQuery = useQuery({
    queryKey: ['community-members', communityId],
    queryFn: async () => {
      const res = await apiClient.get(`/communities/${communityId}/members`);
      return res.data.data.members as CommunityMemberDTO[];
    },
    enabled: Boolean(communityId),
  });

  const isAdmin = communityQuery.data?.myRole === 'ADMIN';

  const invitesQuery = useQuery({
    queryKey: ['community-invitations', communityId],
    queryFn: async () => {
      const res = await apiClient.get(`/communities/${communityId}/invitations`);
      return res.data.data.invitations as InvitationDTO[];
    },
    enabled: Boolean(communityId && isAdmin),
  });

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiClient.patch(`/communities/${communityId}`, { description: desc });
      queryClient.invalidateQueries({ queryKey: ['community', communityId] });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateInvite = async () => {
    setError(null);
    try {
      const res = await apiClient.post(`/communities/${communityId}/invitations`, {});
      setNewInviteCode(res.data.data.invitation.code);
      queryClient.invalidateQueries({ queryKey: ['community-invitations', communityId] });
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleRegenerateInvite = async () => {
    setError(null);
    try {
      const res = await apiClient.post(
        `/communities/${communityId}/invitations/regenerate`
      );
      setNewInviteCode(res.data.data.invitation.code);
      queryClient.invalidateQueries({ queryKey: ['community-invitations', communityId] });
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDisableInvite = async (invId: string) => {
    await apiClient.delete(`/invitations/${invId}`);
    queryClient.invalidateQueries({ queryKey: ['community-invitations', communityId] });
  };

  const handleLeave = async () => {
    setError(null);
    try {
      await apiClient.post(`/communities/${communityId}/leave`);
      queryClient.invalidateQueries({ queryKey: ['communities'] });
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDeleteCommunity = async () => {
    setError(null);
    setDeleting(true);
    try {
      await apiClient.delete(`/communities/${communityId}`);
      queryClient.invalidateQueries({ queryKey: ['communities'] });
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err));
      setDeleting(false);
    }
  };

  const copyInvite = async () => {
    if (!newInviteCode) return;
    await navigator.clipboard.writeText(newInviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AppShell>
      <div className="max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to={`/communities/${communityId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-xl font-bold">Community Settings</h1>
              <p className="text-xs text-muted">{communityQuery.data?.name}</p>
            </div>
          </div>
          {(isAdmin || communityQuery.data?.myRole === 'MODERATOR') && (
            <Link to={`/communities/${communityId}/admin`}>
              <Button variant="outline" size="sm">
                <Shield className="w-4 h-4 text-violet-400" /> Admin & Moderation
              </Button>
            </Link>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
            {error}
          </div>
        )}

        {/* Community Info */}
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">Community Information</h2>
          <div className="text-xs text-muted space-y-1">
            <div>College: {communityQuery.data?.collegeName}</div>
            <div>
              Course: {communityQuery.data?.department} • {communityQuery.data?.course}
              {communityQuery.data?.section ? ` (Sec ${communityQuery.data.section})` : ''}
            </div>
          </div>
          {isAdmin && (
            <form onSubmit={handleSaveInfo} className="flex gap-2 pt-2">
              <Input
                placeholder="Update community description"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </form>
          )}
        </Card>

        {/* Invitation Management */}
        {isAdmin && (
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-semibold text-base flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-violet-400" /> Invitation Codes
              </h2>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={handleRegenerateInvite}>
                  <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                </Button>
                <Button size="sm" onClick={handleCreateInvite}>
                  Generate New Code
                </Button>
              </div>
            </div>

            {newInviteCode && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-emerald-400 font-medium">
                    New code generated (copy now, stored hashed):
                  </div>
                  <code className="font-mono font-bold text-sm">{newInviteCode}</code>
                </div>
                <Button size="sm" variant="secondary" onClick={copyInvite}>
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </Button>
              </div>
            )}

            <div className="space-y-2">
              {invitesQuery.data?.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-alt border border-subtle text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold">{inv.codeHint}</span>
                    <span className="text-muted ml-3">Used {inv.usedCount} times</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={inv.isActive ? 'success' : 'default'}>
                      {inv.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                    {inv.isActive && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDisableInvite(inv.id)}
                        title="Disable invite"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Members */}
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">
            Anonymous Members ({membersQuery.data?.length ?? 0})
          </h2>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {membersQuery.data?.map((m) =>
              m.identity ? (
                <div
                  key={m.memberId}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-surface-alt border border-subtle"
                >
                  <div className="flex items-center gap-2.5">
                    <IdentityAvatar
                      displayName={m.identity.displayName}
                      color={m.identity.avatarColor}
                      size="sm"
                    />
                    <span className="text-xs font-medium">{m.identity.displayName}</span>
                  </div>
                  <Badge variant={m.role === 'ADMIN' ? 'accent' : 'default'}>
                    {m.role}
                  </Badge>
                </div>
              ) : null
            )}
          </div>
        </Card>

        {/* Leave */}
        <Card className="p-5 flex items-center justify-between">
          <div>
            <div className="font-semibold text-sm text-rose-400">Leave Community</div>
            <div className="text-xs text-muted">
              You will need a new invite code to rejoin later.
            </div>
          </div>
          <Button variant="danger" size="sm" onClick={handleLeave}>
            <LogOut className="w-4 h-4" /> Leave
          </Button>
        </Card>

        {/* Delete Class Group (Admin Only) */}
        {isAdmin && (
          <Card className="p-5 border-rose-500/30 flex items-center justify-between gap-4 flex-wrap">
            <div>
              <div className="font-semibold text-sm text-rose-400">
                Delete Class Group
              </div>
              <div className="text-xs text-muted">
                Permanently deletes this community, all messages, media, and invite codes.
              </div>
            </div>
            {!confirmDelete ? (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="w-4 h-4" /> Delete Group
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleDeleteCommunity}
                  disabled={deleting}
                >
                  <Trash2 className="w-4 h-4" />
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </Button>
              </div>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}

