import { useState } from 'react';
import { format } from 'date-fns';
import {
  Reply,
  Pencil,
  Trash2,
  Flag,
  Ban,
  MessageSquareLock,
  SmilePlus,
  Check,
  X,
} from 'lucide-react';
import { MessageDTO } from '../types';
import { MediaBubble } from './MediaBubble';
import { Button, IdentityAvatar, Input, cn } from './ui';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '🔥'];

interface MessageBubbleProps {
  message: MessageDTO;
  canModerate?: boolean;
  onReply: (msg: MessageDTO) => void;
  onReact: (messageId: string, emoji: string) => void;
  onEdit: (messageId: string, content: string) => void;
  onDelete: (messageId: string) => void;
  onStartDM?: (identityId: string) => void;
  onReport?: (msg: MessageDTO) => void;
  onBlock?: (identityId: string) => void;
}

export function MessageBubble({
  message,
  canModerate,
  onReply,
  onReact,
  onEdit,
  onDelete,
  onStartDM,
  onReport,
  onBlock,
}: MessageBubbleProps) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(message.content);
  const [showEmojis, setShowEmojis] = useState(false);

  const handleSaveEdit = () => {
    if (editText.trim()) {
      onEdit(message.id, editText.trim());
    }
    setEditing(false);
  };

  return (
    <div
      className={cn(
        'group flex gap-3 px-3 py-2 rounded-2xl transition-colors hover:bg-surface-alt/40',
        message.isOwn && 'bg-violet-600/[0.04]'
      )}
    >
      <IdentityAvatar
        displayName={message.identity.displayName}
        color={message.identity.avatarColor}
        size="md"
      />

      <div className="flex-1 min-w-0">
        {/* Header */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-sm text-violet-400">
            {message.identity.displayName}
          </span>
          {message.isOwn && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">
              You
            </span>
          )}
          <span className="text-[11px] text-muted">
            {format(new Date(message.createdAt), 'MMM d, h:mm a')}
          </span>
          {message.isEdited && !message.isDeleted && (
            <span className="text-[10px] text-muted italic">(edited)</span>
          )}
        </div>

        {/* Reply reference */}
        {message.replyTo && (
          <div className="mt-1 mb-1 pl-2.5 border-l-2 border-violet-500/50 text-xs text-muted truncate">
            <span className="font-medium text-violet-400">
              {message.replyTo.identity.displayName}:{' '}
            </span>
            {message.replyTo.content || '[Media]'}
          </div>
        )}

        {/* Content or Edit input */}
        {editing ? (
          <div className="mt-1 flex items-center gap-2">
            <Input
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="h-8 text-sm"
              autoFocus
            />
            <Button size="icon" variant="primary" onClick={handleSaveEdit}>
              <Check className="w-3.5 h-3.5" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => setEditing(false)}>
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        ) : (
          message.content && (
            <p
              className={cn(
                'mt-0.5 text-sm whitespace-pre-wrap break-words',
                message.isDeleted && 'italic text-muted'
              )}
            >
              {message.content}
            </p>
          )
        )}

        {/* Media attachment */}
        {!message.isDeleted && message.media && (
          <MediaBubble media={message.media} isOwn={message.isOwn} />
        )}

        {/* Reactions */}
        {message.reactions.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
            {message.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => onReact(message.id, r.emoji)}
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-all cursor-pointer',
                  r.reactedByMe
                    ? 'bg-violet-600/20 border-violet-500/40 text-violet-300'
                    : 'bg-surface-alt border-subtle text-muted hover:border-violet-500/30'
                )}
              >
                <span>{r.emoji}</span>
                <span>{r.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Hover actions */}
      {!message.isDeleted && (
        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-start gap-0.5 relative">
          <button
            type="button"
            onClick={() => setShowEmojis(!showEmojis)}
            className="p-1.5 rounded-lg hover:bg-surface-alt text-muted hover:text-inherit cursor-pointer"
            title="React"
          >
            <SmilePlus className="w-3.5 h-3.5" />
          </button>

          {showEmojis && (
            <div className="absolute right-0 top-7 z-20 flex items-center gap-1 bg-surface border border-subtle rounded-xl p-1 shadow-lg">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    onReact(message.id, em);
                    setShowEmojis(false);
                  }}
                  className="p-1 hover:bg-surface-alt rounded-lg text-sm cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onReply(message)}
            className="p-1.5 rounded-lg hover:bg-surface-alt text-muted hover:text-inherit cursor-pointer"
            title="Reply"
          >
            <Reply className="w-3.5 h-3.5" />
          </button>

          {message.isOwn && (
            <button
              type="button"
              onClick={() => {
                setEditText(message.content);
                setEditing(true);
              }}
              className="p-1.5 rounded-lg hover:bg-surface-alt text-muted hover:text-inherit cursor-pointer"
              title="Edit"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}

          {(message.isOwn || canModerate) && (
            <button
              type="button"
              onClick={() => onDelete(message.id)}
              className="p-1.5 rounded-lg hover:bg-surface-alt text-rose-400 cursor-pointer"
              title="Delete"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          {!message.isOwn && onStartDM && (
            <button
              type="button"
              onClick={() => onStartDM(message.identity.id)}
              className="p-1.5 rounded-lg hover:bg-surface-alt text-violet-400 cursor-pointer"
              title="Anonymous DM"
            >
              <MessageSquareLock className="w-3.5 h-3.5" />
            </button>
          )}

          {!message.isOwn && onReport && (
            <button
              type="button"
              onClick={() => onReport(message)}
              className="p-1.5 rounded-lg hover:bg-surface-alt text-amber-400 cursor-pointer"
              title="Report"
            >
              <Flag className="w-3.5 h-3.5" />
            </button>
          )}

          {!message.isOwn && onBlock && (
            <button
              type="button"
              onClick={() => onBlock(message.identity.id)}
              className="p-1.5 rounded-lg hover:bg-surface-alt text-rose-400 cursor-pointer"
              title="Block user"
            >
              <Ban className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

