import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  Download,
  Eye,
  EyeOff,
  FileText,
  Clock,
  AlertTriangle,
  X,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { MessageMediaDTO } from '../types';
import { Badge, Button } from './ui';

function resolveMediaUrl(url: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const base = import.meta.env.VITE_API_URL || '/api';
  if (url.startsWith('/api') && base.startsWith('/api')) return url;
  return `${base.replace(/\/api$/, '')}${url}`;
}

export function MediaBubble({
  media,
  isOwn,
}: {
  media: MessageMediaDTO;
  isOwn: boolean;
}) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewedLocal, setViewedLocal] = useState(media.hasViewed);
  const [viewOnceModalUrl, setViewOnceModalUrl] = useState<string | null>(null);

  const isExpired =
    media.status === 'EXPIRED' ||
    media.status === 'DELETED' ||
    new Date(media.expiresAt) <= new Date();

  if (isExpired) {
    return (
      <div className="mt-2 px-3 py-2.5 rounded-xl bg-surface-alt/70 border border-subtle text-xs text-muted flex items-center gap-2">
        <Clock className="w-4 h-4 shrink-0" />
        <span>
          Media expired ({media.mediaType.toLowerCase()} removed after retention window)
        </span>
      </div>
    );
  }

  if (media.retentionMode === 'VIEW_ONCE') {
    if (viewedLocal) {
      return (
        <div className="mt-2 px-3 py-2.5 rounded-xl bg-surface-alt/70 border border-subtle text-xs text-muted flex items-center gap-2">
          <EyeOff className="w-4 h-4 shrink-0 text-violet-400" />
          <span>View Once {media.mediaType.toLowerCase()} • Opened</span>
        </div>
      );
    }

    const openViewOnce = async () => {
      if (isOwn) {
        setError('Senders cannot consume their own View Once media');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.post(`/media/${media.id}/view`);
        const url = resolveMediaUrl(res.data.data.url);
        setViewedLocal(true);
        setViewOnceModalUrl(url);
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="mt-2 space-y-1.5">
        <button
          type="button"
          onClick={openViewOnce}
          disabled={loading || isOwn}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-violet-600/15 hover:bg-violet-600/25 border border-violet-500/30 text-xs font-medium text-violet-300 transition-all cursor-pointer disabled:opacity-60"
        >
          <Eye className="w-4 h-4" />
          <span>
            {loading
              ? 'Opening...'
              : isOwn
              ? `View Once ${media.mediaType.toLowerCase()} sent`
              : `Tap to view ${media.mediaType.toLowerCase()} once`}
          </span>
        </button>
        {error && <div className="text-[11px] text-rose-400">{error}</div>}

        {viewOnceModalUrl && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-2xl w-full bg-surface border border-subtle rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <Badge variant="accent">
                  <EyeOff className="w-3 h-3" /> View Once
                </Badge>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setViewOnceModalUrl(null)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-[70vh]">
                {media.mediaType === 'IMAGE' && (
                  <img
                    src={viewOnceModalUrl}
                    alt="View Once"
                    className="max-h-[68vh] object-contain select-none"
                    onContextMenu={(e) => e.preventDefault()}
                  />
                )}
                {media.mediaType === 'VIDEO' && (
                  <video
                    src={viewOnceModalUrl}
                    controls
                    controlsList="nodownload"
                    autoPlay
                    className="max-h-[68vh] w-full"
                  />
                )}
                {media.mediaType === 'AUDIO' && (
                  <audio
                    src={viewOnceModalUrl}
                    controls
                    controlsList="nodownload"
                    autoPlay
                    className="w-full p-4"
                  />
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Once closed, you cannot reopen this media. Note: View Once does not prevent screenshots or external cameras.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Normal media
  const loadPreview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/media/${media.id}/access?disposition=inline`);
      setSignedUrl(resolveMediaUrl(res.data.data.url));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    try {
      const res = await apiClient.get(`/media/${media.id}/access?disposition=attachment`);
      const url = resolveMediaUrl(res.data.data.url);
      const a = document.createElement('a');
      a.href = url;
      a.download = media.originalFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="mt-2 space-y-1.5">
      {!signedUrl ? (
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={loadPreview}
            disabled={loading}
          >
            {media.mediaType === 'DOCUMENT' ? (
              <FileText className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            {loading ? 'Loading...' : `Load ${media.mediaType.toLowerCase()} (${media.originalFilename})`}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleDownload}
            title="Download local copy"
          >
            <Download className="w-3.5 h-3.5" />
          </Button>
        </div>
      ) : (
        <div className="space-y-1.5">
          {media.mediaType === 'IMAGE' && (
            <img
              src={signedUrl}
              alt={media.originalFilename}
              className="max-w-xs sm:max-w-sm max-h-72 rounded-xl border border-subtle object-cover"
            />
          )}
          {media.mediaType === 'VIDEO' && (
            <video
              src={signedUrl}
              controls
              className="max-w-xs sm:max-w-sm max-h-72 rounded-xl border border-subtle bg-black"
            />
          )}
          {media.mediaType === 'AUDIO' && (
            <audio src={signedUrl} controls className="w-64 sm:w-80" />
          )}
          {media.mediaType === 'DOCUMENT' && (
            <a
              href={signedUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-alt border border-subtle text-xs font-medium hover:border-violet-500/40"
            >
              <FileText className="w-4 h-4 text-amber-400" />
              <span>{media.originalFilename}</span>
            </a>
          )}
          <div className="flex items-center gap-3 text-[11px] text-muted">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1 hover:text-violet-400 cursor-pointer"
            >
              <Download className="w-3 h-3" /> Save copy
            </button>
            <span>
              Expires {formatDistanceToNow(new Date(media.expiresAt), { addSuffix: true })}
            </span>
          </div>
        </div>
      )}
      {error && <div className="text-[11px] text-rose-400">{error}</div>}
    </div>
  );
}

