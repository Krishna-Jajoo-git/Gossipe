import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Send,
  Settings,
  ShieldAlert,
  Users,
  X,
  ArrowUpCircle,
  Radio,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AppShell } from '../components/AppShell';
import { MediaComposer, UploadedMediaRef } from '../components/MediaComposer';
import { MessageBubble } from '../components/MessageBubble';
import { Badge, Button, Card, IdentityAvatar, Input } from '../components/ui';
import { getSocket } from '../sockets/socket';
import { CommunityMemberDTO, CommunitySummary, MessageDTO } from '../types';

export function CommunityChatPage() {
  const { id: communityId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [pendingMedia, setPendingMedia] = useState<UploadedMediaRef | null>(null);
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [typingNames, setTypingNames] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<MessageDTO | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or abuse');
  const [reportDesc, setReportDesc] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const communityQuery = useQuery({
    queryKey: ['community', communityId],
    queryFn: async () => {
      const res = await apiClient.get(`/communities/${communityId}`);
      return res.data.data.community as CommunitySummary;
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

  useEffect(() => {
    if (!communityId) return;
    let active = true;
    apiClient
      .get(`/communities/${communityId}/messages`)
      .then((res) => {
        if (!active) return;
        setMessages(res.data.data.messages);
        setNextCursor(res.data.data.nextCursor);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'auto' }), 50);
      })
      .catch((err) => setError(getApiErrorMessage(err)));

    return () => {
      active = false;
    };
  }, [communityId]);

  // Fallback polling when Socket.IO WebSockets are unavailable (e.g. Vercel Serverless)
  useEffect(() => {
    if (!communityId) return;
    const interval = window.setInterval(() => {
      const socket = getSocket();
      if (socket?.connected) return;
      apiClient
        .get(`/communities/${communityId}/messages`)
        .then((res) => {
          const incoming = res.data.data.messages as MessageDTO[];
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const added = incoming.filter((m) => !existingIds.has(m.id));
            return added.length > 0 ? [...prev, ...added] : prev;
          });
        })
        .catch(() => {});
    }, 3000);
    return () => window.clearInterval(interval);
  }, [communityId]);

  useEffect(() => {
    if (!communityId) return;
    const socket = getSocket();
    if (!socket) return;

    const myIdentityId = communityQuery.data?.myIdentity?.id;

    socket.emit('community:join', communityId, (ack: any) => {
      if (ack?.ok && Array.isArray(ack.onlineIdentityIds)) {
        setOnlineIds(ack.onlineIdentityIds);
      }
    });

    const onNewMessage = (msg: MessageDTO) => {
      if (msg.communityId !== communityId) return;
      const normalized: MessageDTO = {
        ...msg,
        isOwn: myIdentityId ? msg.identity.id === myIdentityId : msg.isOwn,
      };
      setMessages((prev) =>
        prev.some((m) => m.id === normalized.id) ? prev : [...prev, normalized]
      );
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    };

    const onUpdatedMessage = (msg: MessageDTO) => {
      if (msg.communityId !== communityId) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...msg, isOwn: m.isOwn } : m))
      );
    };

    const onDeletedMessage = (payload: { id: string; communityId: string | null }) => {
      if (payload.communityId !== communityId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.id
            ? { ...m, isDeleted: true, content: 'This message was deleted', media: null }
            : m
        )
      );
    };

    const onReaction = (payload: {
      messageId: string;
      reactions: MessageDTO['reactions'];
    }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId
            ? {
                ...m,
                reactions: payload.reactions.map((r) => ({
                  ...r,
                  reactedByMe:
                    m.reactions.find((old) => old.emoji === r.emoji)?.reactedByMe ?? false,
                })),
              }
            : m
        )
      );
    };

    const onPresence = (payload: {
      communityId: string;
      onlineIdentityIds: string[];
    }) => {
      if (payload.communityId === communityId) {
        setOnlineIds(payload.onlineIdentityIds);
      }
    };

    const onTyping = (payload: {
      communityId?: string;
      identity: { id: string; displayName?: string };
      isTyping: boolean;
    }) => {
      if (payload.communityId !== communityId) return;
      setTypingNames((prev) => {
        const next = { ...prev };
        if (payload.isTyping && payload.identity.displayName) {
          next[payload.identity.id] = payload.identity.displayName;
        } else {
          delete next[payload.identity.id];
        }
        return next;
      });
    };

    socket.on('message:new', onNewMessage);
    socket.on('message:updated', onUpdatedMessage);
    socket.on('message:deleted', onDeletedMessage);
    socket.on('message:reaction', onReaction);
    socket.on('presence:update', onPresence);
    socket.on('typing:update', onTyping);

    return () => {
      socket.emit('community:leave', communityId);
      socket.off('message:new', onNewMessage);
      socket.off('message:updated', onUpdatedMessage);
      socket.off('message:deleted', onDeletedMessage);
      socket.off('message:reaction', onReaction);
      socket.off('presence:update', onPresence);
      socket.off('typing:update', onTyping);
    };
  }, [communityId, communityQuery.data?.myIdentity?.id]);

  const loadOlder = async () => {
    if (!communityId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await apiClient.get(
        `/communities/${communityId}/messages?cursor=${nextCursor}`
      );
      setMessages((prev) => [...res.data.data.messages, ...prev]);
      setNextCursor(res.data.data.nextCursor);
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleTyping = (val: string) => {
    setText(val);
    const socket = getSocket();
    if (!socket || !communityId) return;
    socket.emit('typing:start', { communityId });
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      socket.emit('typing:stop', { communityId });
    }, 1500);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!communityId || (!text.trim() && !pendingMedia)) return;

    setSending(true);
    setError(null);
    const clientMessageId = crypto.randomUUID();
    try {
      const res = await apiClient.post(`/communities/${communityId}/messages`, {
        content: text.trim(),
        replyToId: replyTo?.id ?? null,
        clientMessageId,
        mediaId: pendingMedia?.mediaId,
      });
      const created = res.data.data.message as MessageDTO;
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setText('');
      setReplyTo(null);
      setPendingMedia(null);
      getSocket()?.emit('typing:stop', { communityId });
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleReact = async (messageId: string, emoji: string) => {
    const res = await apiClient.post(`/messages/${messageId}/reactions`, { emoji });
    const updated = res.data.data.message as MessageDTO;
    setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
  };

  const handleEdit = async (messageId: string, content: string) => {
    try {
      const res = await apiClient.patch(`/messages/${messageId}`, { content });
      const updated = res.data.data.message as MessageDTO;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      const res = await apiClient.delete(`/messages/${messageId}`);
      const updated = res.data.data.message as MessageDTO;
      setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleStartDM = async (targetIdentityId: string) => {
    if (!communityId) return;
    try {
      const res = await apiClient.post('/conversations', {
        communityId,
        targetIdentityId,
      });
      navigate(`/dm?id=${res.data.data.conversation.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleBlock = async (targetIdentityId: string) => {
    try {
      await apiClient.post('/blocks', { communityId, targetIdentityId });
      setMessages((prev) => prev.filter((m) => m.identity.id !== targetIdentityId));
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !communityId) return;
    try {
      await apiClient.post('/reports', {
        communityId,
        reportedIdentityId: reportTarget.identity.id,
        messageId: reportTarget.id,
        reason: reportReason,
        description: reportDesc,
      });
      setReportTarget(null);
      setReportDesc('');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const community = communityQuery.data;
  const canModerate =
    community?.myRole === 'ADMIN' || community?.myRole === 'MODERATOR';
  const activeTypers = Object.values(typingNames);

  return (
    <AppShell>
      <div className="flex-1 flex min-h-0 h-[calc(100vh-3.5rem)] md:h-screen">
        {/* Chat Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Room Header */}
          <header className="h-16 px-4 border-b border-subtle bg-surface flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-base truncate">
                  {community?.name || 'Loading room...'}
                </h1>
                {community?.myIdentity && (
                  <Badge variant="accent" className="hidden sm:inline-flex">
                    You: {community.myIdentity.displayName}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Radio className="w-3 h-3" /> {onlineIds.length} online
                </span>
                <span>•</span>
                <span>{community?.memberCount ?? 0} members</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {canModerate && (
                <Link to={`/communities/${communityId}/admin`}>
                  <Button variant="outline" size="sm">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    <span className="hidden sm:inline">Moderation</span>
                  </Button>
                </Link>
              )}
              <Link to={`/communities/${communityId}/settings`}>
                <Button variant="ghost" size="icon" title="Community Settings">
                  <Settings className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </header>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-1">
            {nextCursor && (
              <div className="text-center pb-3">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={loadOlder}
                  disabled={loadingOlder}
                >
                  <ArrowUpCircle className="w-4 h-4" />
                  {loadingOlder ? 'Loading...' : 'Load older messages'}
                </Button>
              </div>
            )}

            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-muted">
                No messages yet. Say hi anonymously!
              </div>
            ) : (
              messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  canModerate={canModerate}
                  onReply={setReplyTo}
                  onReact={handleReact}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onStartDM={handleStartDM}
                  onReport={setReportTarget}
                  onBlock={handleBlock}
                />
              ))
            )}
            <div ref={bottomRef} />
          </div>

          {/* Typing indicator */}
          {activeTypers.length > 0 && (
            <div className="px-4 py-1 text-xs text-violet-400 animate-pulse">
              {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is' : 'are'} typing...
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex justify-between items-center">
              <span>{error}</span>
              <button onClick={() => setError(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Composer */}
          <div className="p-3 sm:p-4 border-t border-subtle bg-surface space-y-2 shrink-0">
            {replyTo && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-surface-alt border border-subtle text-xs">
                <span className="truncate">
                  Replying to{' '}
                  <strong className="text-violet-400">
                    {replyTo.identity.displayName}
                  </strong>
                  : {replyTo.content || '[Media]'}
                </span>
                <button onClick={() => setReplyTo(null)} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <MediaComposer
              communityId={communityId}
              pendingMedia={pendingMedia}
              onMediaReady={setPendingMedia}
            />

            <form onSubmit={handleSend} className="flex items-center gap-2">
              <Input
                placeholder={
                  community?.myStatus === 'MUTED'
                    ? 'You are muted in this community'
                    : `Message ${community?.name || 'class'} anonymously...`
                }
                disabled={sending || community?.myStatus === 'MUTED'}
                value={text}
                onChange={(e) => handleTyping(e.target.value)}
              />
              <Button
                type="submit"
                disabled={sending || (!text.trim() && !pendingMedia)}
              >
                <Send className="w-4 h-4" />
              </Button>
            </form>
          </div>
        </div>

        {/* Right Sidebar: Info & Members */}
        <aside className="hidden lg:flex w-72 shrink-0 border-l border-subtle bg-surface flex-col p-4 space-y-5 overflow-y-auto">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted">
              Class Info
            </div>
            <div className="font-semibold text-sm">{community?.name}</div>
            <div className="text-xs text-muted">
              {community?.collegeName} • {community?.department}
            </div>
            {community?.description && (
              <p className="text-xs text-muted pt-1">{community.description}</p>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Members ({membersQuery.data?.length ?? 0})
            </div>
            <div className="space-y-1.5">
              {membersQuery.data?.map((m) => {
                if (!m.identity) return null;
                const isOnline = onlineIds.includes(m.identity.id);
                const isMe = m.identity.id === community?.myIdentity?.id;
                return (
                  <div
                    key={m.memberId}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-surface-alt transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="relative">
                        <IdentityAvatar
                          displayName={m.identity.displayName}
                          color={m.identity.avatarColor}
                          size="sm"
                        />
                        {isOnline && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[var(--bg-secondary)]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          {m.identity.displayName} {isMe && '(You)'}
                        </div>
                        <div className="text-[10px] text-muted">{m.role}</div>
                      </div>
                    </div>
                    {!isMe && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleStartDM(m.identity!.id)}
                        title="Send anonymous DM"
                      >
                        DM
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                Report {reportTarget.identity.displayName}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setReportTarget(null)}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            <form onSubmit={submitReport} className="space-y-3">
              <Input
                required
                placeholder="Reason (e.g. Harassment, Spam)"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
              />
              <Input
                placeholder="Additional details (optional)"
                value={reportDesc}
                onChange={(e) => setReportDesc(e.target.value)}
              />
              <Button type="submit" variant="danger" className="w-full">
                Submit Report to Moderators
              </Button>
            </form>
          </Card>
        </div>
      )}
    </AppShell>
  );
}

