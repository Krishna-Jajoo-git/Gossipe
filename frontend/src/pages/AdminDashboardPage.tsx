import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ShieldAlert,
  HardDrive,
  Users,
  CheckCircle2,
  Ban,
  VolumeX,
  UserPlus,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { AppShell } from '../components/AppShell';
import { Badge, Button, Card, IdentityAvatar } from '../components/ui';
import { CommunityMemberDTO, CommunitySummary, MediaStatsDTO, ReportDTO } from '../types';

export function AdminDashboardPage() {
  const { id: communityId } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const communityQuery = useQuery({
    queryKey: ['community', communityId],
    queryFn: async () => {
      const res = await apiClient.get(`/communities/${communityId}`);
      return res.data.data.community as CommunitySummary;
    },
    enabled: Boolean(communityId),
  });

  const reportsQuery = useQuery({
    queryKey: ['community-reports', communityId],
    queryFn: async () => {
      const res = await apiClient.get(`/communities/${communityId}/reports`);
      return res.data.data.reports as ReportDTO[];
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

  const mediaStatsQuery = useQuery({
    queryKey: ['media-stats'],
    queryFn: async () => {
      const res = await apiClient.get('/media/stats/overview');
      return res.data.data as MediaStatsDTO;
    },
  });

  const runAction = async (payload: Record<string, unknown>) => {
    await apiClient.post('/moderation/actions', {
      communityId,
      ...payload,
    });
    queryClient.invalidateQueries({ queryKey: ['community-reports', communityId] });
    queryClient.invalidateQueries({ queryKey: ['community-members', communityId] });
  };

  const isAdmin = communityQuery.data?.myRole === 'ADMIN';
  const stats = mediaStatsQuery.data;

  return (
    <AppShell>
      <div className="max-w-5xl w-full mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex items-center gap-3">
          <Link to={`/communities/${communityId}`}>
            <Button variant="ghost" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-violet-400" />
              Moderation & Admin Dashboard
            </h1>
            <p className="text-xs text-muted">{communityQuery.data?.name}</p>
          </div>
        </div>

        {/* Media Storage Stats */}
        {stats && (
          <Card className="p-5 space-y-3">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-violet-400" />
              Ephemeral Media Storage Monitor (48h Retention)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Total Objects', val: stats.totalObjects },
                {
                  label: 'Active Storage',
                  val: `${(stats.totalStorageBytes / (1024 * 1024)).toFixed(2)} MB`,
                },
                { label: 'Uploads (24h)', val: stats.uploadedLast24h },
                { label: 'Expired', val: stats.expiredCount },
                { label: 'Pending Delete', val: stats.pendingDeletionCount },
                { label: 'Failed Delete', val: stats.failedDeletionCount },
              ].map((s) => (
                <div
                  key={s.label}
                  className="p-3 rounded-xl bg-surface-alt border border-subtle"
                >
                  <div className="text-[11px] text-muted">{s.label}</div>
                  <div className="text-lg font-bold">{s.val}</div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Reports Queue */}
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">Community Reports</h2>
          {reportsQuery.data?.length === 0 ? (
            <div className="text-xs text-muted">No reports filed in this community.</div>
          ) : (
            <div className="space-y-2.5">
              {reportsQuery.data?.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-xl bg-surface-alt border border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={r.status === 'OPEN' ? 'warning' : 'success'}>
                        {r.status}
                      </Badge>
                      <span className="text-sm font-semibold">{r.reason}</span>
                    </div>
                    <div className="text-xs text-muted">
                      Reported: <strong>{r.reportedIdentity?.displayName}</strong> • By:{' '}
                      {r.reporterIdentity?.displayName}
                    </div>
                    {r.message && (
                      <div className="text-xs italic text-muted">
                        &ldquo;{r.message.content}&rdquo;
                      </div>
                    )}
                  </div>

                  {r.status === 'OPEN' && (
                    <div className="flex items-center gap-2 flex-wrap">
                      {r.message && !r.message.isDeleted && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            runAction({
                              actionType: 'DELETE_MESSAGE',
                              messageId: r.message!.id,
                              reportId: r.id,
                            })
                          }
                        >
                          Delete Msg
                        </Button>
                      )}
                      {r.reportedIdentity && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            runAction({
                              actionType: 'MUTE',
                              targetIdentityId: r.reportedIdentity!.id,
                              reportId: r.id,
                              muteHours: 24,
                            })
                          }
                        >
                          <VolumeX className="w-3.5 h-3.5" /> Mute 24h
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          runAction({
                            actionType: 'UNMUTE',
                            targetIdentityId: r.reportedIdentity?.id,
                            reportId: r.id,
                          })
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Member Management */}
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base flex items-center gap-2">
            <Users className="w-4 h-4 text-violet-400" /> Member Management
          </h2>
          <div className="space-y-2">
            {membersQuery.data?.map((m) =>
              m.identity ? (
                <div
                  key={m.memberId}
                  className="p-3 rounded-xl bg-surface-alt border border-subtle flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="flex items-center gap-2.5">
                    <IdentityAvatar
                      displayName={m.identity.displayName}
                      color={m.identity.avatarColor}
                      size="sm"
                    />
                    <div>
                      <div className="text-sm font-medium">{m.identity.displayName}</div>
                      <div className="text-[11px] text-muted">
                        {m.role} • {m.status}
                      </div>
                    </div>
                  </div>

                  {m.role !== 'ADMIN' && (
                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            runAction({
                              actionType:
                                m.role === 'MODERATOR' ? 'DEMOTE_MOD' : 'PROMOTE_MOD',
                              targetIdentityId: m.identity!.id,
                            })
                          }
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          {m.role === 'MODERATOR' ? 'Demote Mod' : 'Make Mod'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          runAction({
                            actionType: m.status === 'MUTED' ? 'UNMUTE' : 'MUTE',
                            targetIdentityId: m.identity!.id,
                            muteHours: 24,
                          })
                        }
                      >
                        {m.status === 'MUTED' ? 'Unmute' : 'Mute'}
                      </Button>
                      {isAdmin && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            runAction({
                              actionType: 'BAN',
                              targetIdentityId: m.identity!.id,
                            })
                          }
                        >
                          <Ban className="w-3.5 h-3.5" /> Ban
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ) : null
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}

