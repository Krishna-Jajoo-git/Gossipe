import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Ban, ShieldAlert, MessageSquareLock } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { AppShell } from '../components/AppShell';
import { MediaComposer, UploadedMediaRef } from '../components/MediaComposer';
import { MessageBubble } from '../components/MessageBubble';
import { Badge, Button, IdentityAvatar, Input, cn } from '../components/ui';
import { getSocket } from '../sockets/socket';
import { ConversationDTO, MessageDTO } from '../types';

export function DirectMessagesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeId = searchParams.get('id');
  const queryClient = useQueryClient();

  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [pendingMedia, setPendingMedia] = useState<UploadedMediaRef | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const conversationsQuery = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const res = await apiClient.get('/conversations');
      return res.data.data.conversations as ConversationDTO[];
    },
  });

  const activeConv = conversationsQuery.data?.find((c) => c.id === activeId) ?? null;

  useEffect(() => {
    if (!activeId) return;
    apiClient
      .get(`/conversations/${activeId}/messages`)
      .then((res) => {
        setMessages(res.data.data.messages);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'auto' }), 50);
      })
      .catch((err) => setError(getApiErrorMessage(err)));

    const interval = window.setInterval(() => {
      const socket = getSocket();
      if (socket?.connected) return;
      apiClient
        .get(`/conversations/${activeId}/messages`)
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
  }, [activeId]);

  useEffect(() => {
    if (!activeId) return;
    const socket = getSocket();
    if (!socket) return;

    socket.emit('conversation:join', activeId);

    const onNew = (msg: MessageDTO) => {
      if (msg.conversationId !== activeId) return;
      const myId = activeConv?.myIdentity?.id;
      const normalized = {
        ...msg,
        isOwn: myId ? msg.identity.id === myId : msg.isOwn,
      };
      setMessages((prev) =>
        prev.some((m) => m.id === normalized.id) ? prev : [...prev, normalized]
      );
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    };

    socket.on('message:new', onNew);
    return () => {
      socket.off('message:new', onNew);
    };
  }, [activeId, activeConv?.myIdentity?.id]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || (!text.trim() && !pendingMedia)) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiClient.post(`/conversations/${activeId}/messages`, {
        content: text.trim(),
        replyToId: replyTo?.id ?? null,
        clientMessageId: crypto.randomUUID(),
        mediaId: pendingMedia?.mediaId,
      });
      const created = res.data.data.message as MessageDTO;
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setText('');
      setReplyTo(null);
      setPendingMedia(null);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleBlockToggle = async () => {
    if (!activeConv?.peerIdentity) return;
    try {
      if (activeConv.isBlocked) {
        await apiClient.delete('/blocks', {
          data: { targetIdentityId: activeConv.peerIdentity.id },
        });
      } else {
        await apiClient.post('/blocks', {
          communityId: activeConv.community.id,
          targetIdentityId: activeConv.peerIdentity.id,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <AppShell>
      <div className="flex-1 flex min-h-0 h-[calc(100vh-3.5rem)] md:h-screen">
        {/* Conversation list */}
        <div
          className={cn(
            'w-full md:w-80 border-r border-subtle bg-surface flex flex-col',
            activeId && 'hidden md:flex'
          )}
        >
          <div className="h-16 px-4 border-b border-subtle flex items-center justify-between">
            <h1 className="font-bold text-base flex items-center gap-2">
              <MessageSquareLock className="w-4 h-4 text-violet-400" />
              Anonymous DMs
            </h1>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversationsQuery.data?.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted">
                No direct messages yet. Start one from any class chat!
              </div>
            ) : (
              conversationsQuery.data?.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSearchParams({ id: conv.id })}
                  className={cn(
                    'w-full p-3 rounded-xl flex items-center gap-3 text-left transition-all cursor-pointer',
                    activeId === conv.id
                      ? 'bg-violet-600/15 border border-violet-500/30'
                      : 'hover:bg-surface-alt'
                  )}
                >
                  {conv.peerIdentity && (
                    <IdentityAvatar
                      displayName={conv.peerIdentity.displayName}
                      color={conv.peerIdentity.avatarColor}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm truncate">
                        {conv.peerIdentity?.displayName || 'Classmate'}
                      </span>
                      <span className="text-[10px] text-muted truncate">
                        {conv.community.name}
                      </span>
                    </div>
                    <p className="text-xs text-muted truncate">
                      {conv.lastMessage?.content || 'Start chatting...'}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Active DM panel */}
        <div
          className={cn(
            'flex-1 flex flex-col min-w-0',
            !activeId && 'hidden md:flex'
          )}
        >
          {activeConv ? (
            <>
              <header className="h-16 px-4 border-b border-subtle bg-surface flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="md:hidden"
                    onClick={() => setSearchParams({})}
                  >
                    Back
                  </Button>
                  {activeConv.peerIdentity && (
                    <IdentityAvatar
                      displayName={activeConv.peerIdentity.displayName}
                      color={activeConv.peerIdentity.avatarColor}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">
                      {activeConv.peerIdentity?.displayName}
                    </div>
                    <div className="text-xs text-muted truncate">
                      {activeConv.community.name} • You are{' '}
                      <span className="text-violet-400">
                        {activeConv.myIdentity?.displayName}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant="default" className="hidden sm:inline-flex">
                    <ShieldAlert className="w-3 h-3" /> Moderated
                  </Badge>
                  <Button
                    variant={activeConv.isBlocked ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={handleBlockToggle}
                  >
                    <Ban className="w-3.5 h-3.5 text-rose-400" />
                    {activeConv.isBlocked ? 'Unblock' : 'Block'}
                  </Button>
                </div>
              </header>

              <div className="flex-1 overflow-y-auto p-4 space-y-1">
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    onReply={setReplyTo}
                    onReact={async (id, emoji) => {
                      const res = await apiClient.post(`/messages/${id}/reactions`, {
                        emoji,
                      });
                      setMessages((prev) =>
                        prev.map((m) => (m.id === id ? res.data.data.message : m))
                      );
                    }}
                    onEdit={async (id, content) => {
                      const res = await apiClient.patch(`/messages/${id}`, { content });
                      setMessages((prev) =>
                        prev.map((m) => (m.id === id ? res.data.data.message : m))
                      );
                    }}
                    onDelete={async (id) => {
                      const res = await apiClient.delete(`/messages/${id}`);
                      setMessages((prev) =>
                        prev.map((m) => (m.id === id ? res.data.data.message : m))
                      );
                    }}
                  />
                ))}
                <div ref={bottomRef} />
              </div>

              {error && (
                <div className="mx-4 mb-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                  {error}
                </div>
              )}

              <div className="p-3 sm:p-4 border-t border-subtle bg-surface space-y-2">
                <MediaComposer
                  conversationId={activeConv.id}
                  pendingMedia={pendingMedia}
                  onMediaReady={setPendingMedia}
                />
                <form onSubmit={handleSend} className="flex items-center gap-2">
                  <Input
                    disabled={sending || activeConv.isBlocked}
                    placeholder={
                      activeConv.isBlocked
                        ? 'Conversation blocked'
                        : 'Send an anonymous DM...'
                    }
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <Button
                    type="submit"
                    disabled={sending || activeConv.isBlocked || (!text.trim() && !pendingMedia)}
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-muted p-6 text-center">
              Select a conversation to view anonymous direct messages.
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

